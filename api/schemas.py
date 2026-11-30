
from pydantic import BaseModel, Field


class ImageReport(BaseModel):
    mode: str = "VISION_ONLY"
    cloud_cover_pct: float | None = Field(default=None, ge=0, le=100)
    summary: str
    limitation: str = "Experimental estimate from the visible part of one photo. Not a weather measurement or forecast."


class ImageMetadata(BaseModel):
    has_gps: bool
    latitude: float | None = None
    longitude: float | None = None
    timestamp_utc: str | None = None
    exposure_value_100: float | None = None


class SolarMetrics(BaseModel):
    elevation_deg: float | None = None
    azimuth_deg: float | None = None
    dominant_scattering: str
    clear_sky_irradiance_wm2: float | None = None
    estimated_surface_irradiance_wm2: float | None = None


class CloudAndDynamics(BaseModel):
    sky_fraction: float = Field(..., ge=0.0, le=1.0)
    cloud_cover_pct: float = Field(..., ge=0.0, le=100.0)
    detected_genera: list[str]
    atmospheric_instability: str
    turbulence_risk: str
    wind_shear_indicator: str
    surface_wind_speed_ms: float | None = None
    wind_direction_deg: float | None = None
    boundary_layer_shear_ms: float | None = None


class Thermodynamics(BaseModel):
    ambient_temp_c: float | None = None
    dew_point_c: float | None = None
    relative_humidity_pct: float | None = None
    visibility_estimate: str
    water_phases_present: list[str]


class AtmosphericReport(BaseModel):
    mode: str  # "FUSED_TELEMETRY" or "VISION_ONLY"
    metadata: ImageMetadata
    solar: SolarMetrics
    dynamics: CloudAndDynamics
    thermodynamics: Thermodynamics
    confidence_notes: list[str]
