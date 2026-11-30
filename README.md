# AtmoAI

AtmoAI (AtmosVision) analyzes outdoor photographs to estimate atmospheric conditions. It combines image processing, image metadata, solar geometry, and Open-Meteo weather data when location and time are available.

**App:** [atmo-ai.web.app](https://atmo-ai.web.app/)  
**Repository:** [HelloAGit/AtmoAI](https://github.com/HelloAGit/AtmoAI)

## Features

- Upload a JPG or PNG image and optionally supply latitude, longitude, and a UTC timestamp when metadata is missing.
- Estimate sky and cloud cover, cloud characteristics, solar position and radiation, wind and atmospheric instability, temperature, humidity, and visibility.
- Use available EXIF data and Open-Meteo forecast or historical data to provide additional context.

Results are estimates based on the image and available metadata, not direct weather measurements.

## Run locally

Requirements: Python 3.10 or later (but below 4.0).

```bash
git clone https://github.com/HelloAGit/AtmoAI.git
cd AtmoAI
python -m venv .venv
source .venv/bin/activate
python -m pip install .
```

Start the Streamlit interface:

```bash
python -m streamlit run frontend/app.py
```

Or start the FastAPI server:

```bash
python -m uvicorn api.main:app --host 127.0.0.1 --port 8000
```

The API documentation is available at `http://127.0.0.1:8000/docs`. `GET /health` checks the server, and `POST /analyze` accepts a multipart `file` and optional `override_lat`, `override_lon`, and `override_timestamp_iso` form fields.

## Configuration

Open-Meteo is used without an API key. The optional `OPEN_METEO_ARCHIVE_URL` and `OPEN_METEO_FORECAST_URL` environment variables override the default endpoints; see `.env.example`. Set these variables in the environment before starting the app.

## Project structure

- `frontend/`: Streamlit interface
- `api/`: FastAPI endpoints and response schemas
- `core/`: analysis pipeline, metadata, solar calculations, weather integration, and atmospheric heuristics
- `models/`: image analysis modules
- `tests/`: pipeline tests

The included `Dockerfile` runs the FastAPI server on port 8000; it does not start the Streamlit interface.

## Tests

```bash
python -m pip install pytest pytest-asyncio
python -m pytest
```
