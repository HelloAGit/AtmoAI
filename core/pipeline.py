
import cv2
import numpy as np

from api.schemas import ImageReport
from models.sky_segmenter import segment_sky_and_surface


async def run_atmospheric_analysis(
    image_bytes: bytes,
    override_lat: float | None = None,
    override_lon: float | None = None,
    override_timestamp_iso: str | None = None,
) -> ImageReport:
    """Coarse visual estimate only. Legacy overrides are accepted but unused.

    This version does not read EXIF or call a weather service.
    """
    image = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("Unable to decode image bytes.")
    height, width = image.shape[:2]
    scale = min(1.0, 1024 / max(height, width))
    if scale < 1:
        image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    segmentation = segment_sky_and_surface(image)
    sky = segmentation["sky_mask"] > 0
    count = int(np.count_nonzero(sky))
    if count < 500 or segmentation["sky_fraction"] < 0.1:
        return ImageReport(summary="Cloud cover unavailable: not enough recognizable sky. Try a daylight photo with more sky.")
    hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
    cloud_pixels = sky & (hsv[:, :, 1] < 65) & (hsv[:, :, 2] > 135)
    # Avoid decimal precision for this uncalibrated color heuristic.
    cover = float(round(100 * np.count_nonzero(cloud_pixels) / count / 5) * 5)
    return ImageReport(cloud_cover_pct=cover, summary="Rough cloud cover within the detected sky area.")
