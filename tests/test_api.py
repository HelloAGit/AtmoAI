import cv2
import numpy as np
import os
import subprocess
import sys
import pytest
from fastapi.testclient import TestClient

from api.main import app, parse_cors_origins


client = TestClient(app)


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_analyze_image(signed_in):
    image = np.zeros((100, 100, 3), dtype=np.uint8)
    _, encoded = cv2.imencode(".jpg", image)
    response = client.post(
        "/analyze",
        headers=signed_in,
        files={"file": ("sky.jpg", encoded.tobytes(), "image/jpeg")},
    )
    assert response.status_code == 200
    assert response.json()["mode"] == "VISION_ONLY"


@pytest.mark.parametrize("value", ["*", "https://*.example.com", "https://example.com/path", "https://example.com:bad"])
def test_invalid_cors_origins(value):
    with pytest.raises(ValueError):
        parse_cors_origins(value)


def test_cors_preflight_allows_only_configured_origins():
    script = """
from fastapi.testclient import TestClient
from api.main import app
client = TestClient(app)
for origin, expected in [('https://allowed.example', 200), ('https://other.example', 400)]:
    response = client.options('/analyze', headers={
        'Origin': origin, 'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,authorization',
    })
    assert response.status_code == expected
    assert response.headers.get('access-control-allow-origin') == (origin if expected == 200 else None)
"""
    env = {**os.environ, "CORS_ORIGINS": "https://allowed.example"}
    subprocess.run([sys.executable, "-c", script], env=env, check=True)
