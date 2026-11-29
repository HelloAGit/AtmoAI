from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import os
from typing import Optional
from urllib.parse import urlsplit
from api.schemas import AtmosphericReport
from core.pipeline import run_atmospheric_analysis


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
    title="AtmosVision API",
    description="Extracts atmospheric physics, cloud instability, radiation, and wind dynamics from outdoor images.",
    version="0.1.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=parse_cors_origins(os.getenv("CORS_ORIGINS", "")),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization", "X-Firebase-AppCheck"],
)


@app.get("/health")
async def health_check():
    return {"status": "ok"}


@app.post("/analyze", response_model=AtmosphericReport)
async def analyze_image(
    file: UploadFile = File(...),
    override_lat: Optional[float] = Form(None),
    override_lon: Optional[float] = Form(None),
    override_timestamp_iso: Optional[str] = Form(None),
):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Uploaded file must be an image.")

    image_bytes = await file.read()
    report = await run_atmospheric_analysis(
        image_bytes=image_bytes,
        override_lat=override_lat,
        override_lon=override_lon,
        override_timestamp_iso=override_timestamp_iso,
    )
    return report
