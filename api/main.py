from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Security
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
import os
import asyncio
import io
import logging
import math
import warnings
from datetime import datetime, timezone
from PIL import Image, UnidentifiedImageError
from typing import Optional
from urllib.parse import urlsplit
from api.schemas import AtmosphericReport
from core.pipeline import run_atmospheric_analysis
from api.security import AnalysisGuardMiddleware, MAX_IMAGE_BYTES


def parse_cors_origins(value: str) -> list[str]:
    origins = []
    for origin in (item.strip() for item in value.split(",")):
        if not origin:
            continue
        parts = urlsplit(origin)
        if (
            parts.scheme not in ("http", "https")
            or not parts.hostname
            or parts.username is not None
            or parts.password is not None
            or parts.path
            or parts.query
            or parts.fragment
            or "*" in origin
        ):
            raise ValueError(f"Invalid CORS origin: {origin!r}")
        try:
            parts.port
        except ValueError as exc:
            raise ValueError(f"Invalid CORS origin: {origin!r}") from exc
        origins.append(origin)
    return origins


app = FastAPI(
    title="AtmoAI API",
    description="Extracts atmospheric physics, cloud instability, radiation, and wind dynamics from outdoor images.",
    version="0.2.0",
)
app.add_middleware(AnalysisGuardMiddleware)
# Add CORS last so preflights and authentication errors receive CORS headers.
app.add_middleware(
    CORSMiddleware,
    allow_origins=parse_cors_origins(os.getenv("CORS_ORIGINS", "https://atmo-ai.web.app,https://atmo-ai.firebaseapp.com")),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization", "X-Firebase-AppCheck"],
)
Image.MAX_IMAGE_PIXELS = 20_000_000
analysis_slots = asyncio.Semaphore(2)
bearer = HTTPBearer(auto_error=False, description="Firebase Authentication ID token for project atmo-ai")


@app.get("/health")
async def health_check():
    return {"status": "ok"}


@app.post("/analyze", response_model=AtmosphericReport)
async def analyze_image(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(bearer),
    file: UploadFile = File(...),
    override_lat: Optional[float] = Form(None),
    override_lon: Optional[float] = Form(None),
    override_timestamp_iso: Optional[str] = Form(None),
):
    if file.content_type not in {"image/jpeg", "image/png"}:
        raise HTTPException(415, "Choose a JPEG or PNG image.")
    if (override_lat is None) != (override_lon is None):
        raise HTTPException(422, "Provide both coordinates or neither.")
    for value, maximum in [(override_lat, 90), (override_lon, 180)]:
        if value is not None and (not math.isfinite(value) or abs(value) > maximum):
            raise HTTPException(422, "Coordinates are outside their valid range.")
    if override_timestamp_iso:
        try:
            supplied = datetime.fromisoformat(override_timestamp_iso.replace("Z", "+00:00"))
            if supplied.tzinfo is None:
                raise ValueError("Timezone required")
            override_timestamp_iso = supplied.astimezone(timezone.utc).isoformat()
        except ValueError as exc:
            raise HTTPException(422, "Use an ISO capture timestamp with an explicit timezone.") from exc

    image_bytes = await file.read(MAX_IMAGE_BYTES + 1)
    await file.close()
    if not image_bytes or len(image_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Image must be nonempty and no larger than 8 MB.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(image_bytes)) as image:
                if image.format not in {"JPEG", "PNG"} or Image.MIME[image.format] != file.content_type:
                    raise ValueError("Image type mismatch")
                if min(image.size) < 32 or image.width * image.height > 20_000_000:
                    raise ValueError("Invalid dimensions")
                image.verify()
    except (OSError, ValueError, UnidentifiedImageError, Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise HTTPException(422, "Invalid JPEG/PNG. Use at least 32×32 pixels and at most 20 megapixels.") from exc
    try:
        async with analysis_slots:
            return await run_atmospheric_analysis(image_bytes, override_lat, override_lon, override_timestamp_iso)
    except ValueError as exc:
        raise HTTPException(422, "Image or capture metadata could not be processed.") from exc
    except Exception as exc:
        logging.getLogger(__name__).exception("Analysis failed")
        raise HTTPException(503, "Image analysis is temporarily unavailable. Try again later.") from exc
