import io
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from api.main import app
import api.security as security


def photo(size=(64, 64)):
    buffer = io.BytesIO()
    Image.new("RGB", size, (60, 150, 230)).save(buffer, "PNG")
    return {"file": ("sky.png", buffer.getvalue(), "image/png")}


def test_unauthenticated_rejected_before_parsing_photo():
    response = TestClient(app).post("/analyze", content=b"not even multipart", headers={"Origin": "https://atmo-ai.web.app"})
    assert response.status_code == 401
    assert response.headers["access-control-allow-origin"] == "https://atmo-ai.web.app"


@pytest.mark.parametrize("error,expected", [(security.InvalidIdentity(), 401), (security.IdentityUnavailable(), 503)])
def test_invalid_or_unavailable_identity(monkeypatch, error, expected):
    def verify(token):
        raise error
    monkeypatch.setattr(security, "verify_identity", verify)
    assert TestClient(app).post("/analyze", headers={"Authorization": "Bearer invalid"}, files=photo()).status_code == expected


def test_validates_firebase_project_and_revocation(monkeypatch):
    monkeypatch.delenv("FIREBASE_AUTH_EMULATOR_HOST", raising=False)
    admin_app = object()
    monkeypatch.setattr(security.firebase_admin, "get_app", lambda name: admin_app)
    verifier = Mock(return_value={"uid": "alice"})
    monkeypatch.setattr(security.auth, "verify_id_token", verifier)
    assert security.PROJECT_ID == "atmo-ai"
    assert security.verify_identity("signed-token")["uid"] == "alice"
    verifier.assert_called_once_with("signed-token", app=admin_app, check_revoked=True)


def test_wrong_project_or_expired_tokens_fail_closed(monkeypatch):
    monkeypatch.delenv("FIREBASE_AUTH_EMULATOR_HOST", raising=False)
    monkeypatch.setattr(security.firebase_admin, "get_app", lambda name: object())
    verifier = Mock(side_effect=security.auth.InvalidIdTokenError("Wrong audience or issuer"))
    monkeypatch.setattr(security.auth, "verify_id_token", verifier)
    with pytest.raises(security.InvalidIdentity):
        security.verify_identity("wrong-project")


def test_emulator_never_allowed_in_cloud_run(monkeypatch):
    monkeypatch.setenv("FIREBASE_AUTH_EMULATOR_HOST", "127.0.0.1:9099")
    monkeypatch.setenv("ATMOAI_AUTH_EMULATOR", "true")
    monkeypatch.setenv("K_SERVICE", "atmosai")
    with pytest.raises(security.IdentityUnavailable):
        security.verify_identity("unsigned")


@pytest.mark.parametrize("fields", [{"override_lat": "12"}, {"override_lat": "91", "override_lon": "1"}, {"override_timestamp_iso": "2026-11-30T12:00:00"}])
def test_invalid_metadata(signed_in, fields):
    assert TestClient(app).post("/analyze", headers=signed_in, files=photo(), data=fields).status_code == 422


def test_invalid_content_and_dimensions(signed_in):
    client = TestClient(app)
    assert client.post("/analyze", headers=signed_in, files={"file": ("bad.jpg", b"not an image", "image/jpeg")}).status_code == 422
    assert client.post("/analyze", headers=signed_in, files=photo((10, 10))).status_code == 422
    assert client.post("/analyze", headers=signed_in, files={"file": ("bad.txt", b"text", "text/plain")}).status_code == 415


def test_request_body_bound(signed_in):
    response = TestClient(app).post("/analyze", headers=signed_in, content=b"x" * (security.MAX_REQUEST_BYTES + 1))
    assert response.status_code == 413


def test_rate_limit_per_authenticated_user(monkeypatch):
    from api.security import AnalysisGuardMiddleware
    from starlette.responses import JSONResponse
    async def downstream(scope, receive, send):
        await JSONResponse({"ok": True})(scope, receive, send)
    monkeypatch.setattr(security, "verify_identity", lambda token: {"uid": token})
    client = TestClient(AnalysisGuardMiddleware(downstream))
    for _ in range(10):
        assert client.post("/analyze", headers={"Authorization": "Bearer alice"}).status_code == 200
    assert client.post("/analyze", headers={"Authorization": "Bearer alice"}).status_code == 429
    assert client.post("/analyze", headers={"Authorization": "Bearer bob"}).status_code == 200


def test_health_does_not_need_firebase_credentials(monkeypatch):
    monkeypatch.setattr(security, "verify_identity", Mock(side_effect=AssertionError("must not run")))
    assert TestClient(app).get("/health").status_code == 200
