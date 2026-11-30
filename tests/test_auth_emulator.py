"""Real Admin SDK verification against the local Auth emulator, no mocks."""
import io
import os
import uuid

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

pytestmark = pytest.mark.skipif(not os.getenv("FIREBASE_AUTH_EMULATOR_HOST"), reason="Requires local Auth emulator")


@pytest.mark.parametrize("anonymous", [False, True])
def test_real_firebase_id_token_authenticates_image_analysis(monkeypatch, anonymous):
    host = os.environ["FIREBASE_AUTH_EMULATOR_HOST"]
    assert host in {"127.0.0.1:9099", "localhost:9099"}, "Never target production"
    monkeypatch.setenv("ATMOAI_AUTH_EMULATOR", "true")
    monkeypatch.delenv("K_SERVICE", raising=False)
    from api.main import app
    credentials = httpx.post(f"http://{host}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-key",
        json=({"returnSecureToken": True} if anonymous else {"email": f"api-{uuid.uuid4().hex}@example.test", "password": "emulator-test-password", "returnSecureToken": True}), timeout=10)
    credentials.raise_for_status()
    token = credentials.json()["idToken"]
    image = io.BytesIO()
    Image.new("RGB", (128, 128), (60, 150, 230)).save(image, "JPEG")
    client = TestClient(app)
    response = client.post("/analyze", headers={"Authorization": f"Bearer {token}", "Origin": "https://atmo-ai.web.app"},
        files={"file": ("synthetic.jpg", image.getvalue(), "image/jpeg")})
    assert response.status_code == 200, response.text
    assert response.headers["access-control-allow-origin"] == "https://atmo-ai.web.app"
    assert response.json()["mode"] == "VISION_ONLY"
    assert client.post("/analyze", headers={"Authorization": "Bearer invalid"}).status_code == 401
    assert client.post("/analyze").status_code == 401
