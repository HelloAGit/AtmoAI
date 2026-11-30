"""Firebase authentication and bounded request handling for the analysis API."""
import asyncio
import os
import threading
import time
from collections import defaultdict, deque

import firebase_admin
from firebase_admin import auth
from starlette.concurrency import run_in_threadpool
from starlette.requests import Request
from starlette.responses import JSONResponse

PROJECT_ID = "atmo-ai"
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_REQUEST_BYTES = MAX_IMAGE_BYTES + 128 * 1024  # Multipart framing and fields.
_init_lock = threading.Lock()


class InvalidIdentity(Exception):
    pass


class IdentityUnavailable(Exception):
    pass


def verify_identity(token: str) -> dict:
    """The Admin SDK validates signature, issuer, audience, expiry and revocation."""
    emulator = bool(os.getenv("FIREBASE_AUTH_EMULATOR_HOST"))
    if emulator:
        # Never accept unsigned emulator tokens in a deployed Cloud Run service.
        if os.getenv("K_SERVICE") or os.getenv("ATMOAI_AUTH_EMULATOR") != "true":
            raise IdentityUnavailable("Authentication emulator is forbidden in production")
    with _init_lock:
        try:
            app = firebase_admin.get_app("atmoai-api")
        except ValueError:
            app = firebase_admin.initialize_app(options={"projectId": "demo-atmoai" if emulator else PROJECT_ID}, name="atmoai-api")
    try:
        claims = auth.verify_id_token(token, app=app, check_revoked=True)
        if not claims.get("uid"):
            raise InvalidIdentity()
        return claims
    except (auth.CertificateFetchError, auth.UnexpectedResponseError) as exc:
        raise IdentityUnavailable() from exc
    except (auth.InvalidIdTokenError, auth.ExpiredIdTokenError,
            auth.RevokedIdTokenError, auth.UserDisabledError, ValueError) as exc:
        raise InvalidIdentity() from exc
    except Exception as exc:
        # Includes unavailable ADC or missing permissions; never expose details.
        raise IdentityUnavailable() from exc


class AnalysisGuardMiddleware:
    """Authenticate before reading a photo; enforce body and per-user limits."""
    def __init__(self, app):
        self.app = app
        self.requests = defaultdict(deque)
        self.lock = asyncio.Lock()

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST" or scope["path"].rstrip("/") != "/analyze":
            return await self.app(scope, receive, send)
        headers = Request(scope).headers
        parts = headers.get("authorization", "").split()
        if len(parts) != 2 or parts[0].lower() != "bearer" or len(parts[1]) > 8192:
            return await JSONResponse({"detail": "Sign in to analyze an image."}, 401,
                headers={"WWW-Authenticate": "Bearer"})(scope, receive, send)
        try:
            identity = await run_in_threadpool(verify_identity, parts[1])
        except InvalidIdentity:
            return await JSONResponse({"detail": "Your sign-in expired or is invalid. Sign in again."}, 401,
                headers={"WWW-Authenticate": "Bearer"})(scope, receive, send)
        except Exception:
            return await JSONResponse({"detail": "Authentication verification is temporarily unavailable."}, 503)(scope, receive, send)
        now = time.monotonic()
        async with self.lock:
            for uid in list(self.requests):
                if now - self.requests[uid][-1] >= 60:
                    del self.requests[uid]
            recent = self.requests[identity["uid"]]
            while recent and now - recent[0] >= 60:
                recent.popleft()
            if len(recent) >= 10:
                return await JSONResponse({"detail": "Limit: 10 analyses per minute. Try again shortly."}, 429,
                    headers={"Retry-After": "60"})(scope, receive, send)
            recent.append(now)
        try:
            length = int(headers.get("content-length", "0"))
        except ValueError:
            return await JSONResponse({"detail": "Invalid request length."}, 400)(scope, receive, send)
        if length > MAX_REQUEST_BYTES:
            return await JSONResponse({"detail": "Upload exceeds the 8 MB image limit."}, 413)(scope, receive, send)
        # Bound chunked bodies as well; no unauthenticated request reaches parsing.
        messages, total = deque(), 0
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            total += len(message.get("body", b""))
            if total > MAX_REQUEST_BYTES:
                return await JSONResponse({"detail": "Upload exceeds the 8 MB image limit."}, 413)(scope, receive, send)
            messages.append(message)
            if not message.get("more_body", False):
                break
        scope.setdefault("state", {})["identity"] = identity

        async def replay():
            return messages.popleft() if messages else await receive()
        await self.app(scope, replay, send)
