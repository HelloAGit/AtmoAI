import cv2
import numpy as np
import pytest

from core.pipeline import run_atmospheric_analysis


@pytest.mark.asyncio
async def test_vision_only_pipeline():
    # Generate a synthetic clear blue sky (top) + green terrain (bottom) image
    img = np.zeros((400, 400, 3), dtype=np.uint8)
    img[:220, :] = (230, 150, 40)   # BGR blue sky
    img[220:, :] = (40, 140, 50)    # BGR green ground

    _, encoded = cv2.imencode(".jpg", img)
    report = await run_atmospheric_analysis(encoded.tobytes())

    assert report.mode == "VISION_ONLY"
    assert report.cloud_cover_pct == 0
    assert set(report.model_dump()) == {"mode", "cloud_cover_pct", "summary", "limitation"}


@pytest.mark.asyncio
async def test_obscured_image_does_not_claim_clear_sky():
    image = np.zeros((200, 200, 3), dtype=np.uint8)
    _, encoded = cv2.imencode(".jpg", image)
    report = await run_atmospheric_analysis(encoded.tobytes())
    assert report.cloud_cover_pct is None
    assert "unavailable" in report.summary


@pytest.mark.asyncio
async def test_white_sky_is_coarse_and_excludes_weather_claims():
    image = np.full((200, 200, 3), 220, dtype=np.uint8)
    _, encoded = cv2.imencode(".jpg", image)
    report = await run_atmospheric_analysis(encoded.tobytes(), 51, 0, "2026-01-01T12:00:00Z")
    assert report.cloud_cover_pct == 100
    assert "metadata" not in report.model_dump()
    assert "turbulence" not in report.model_dump()
