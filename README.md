# AtmoAI

AtmoAI analyzes outdoor images with a Python FastAPI backend. The existing
Streamlit interface is a legacy local interface, not the Firebase frontend.

## Backend

Install Python 3.10 or later and run:

```sh
pip install .
uvicorn api.main:app --host 127.0.0.1 --port 8080
```

`GET /health` checks that the server is running. `POST /analyze` accepts a
multipart image file and optional `override_lat`, `override_lon`, and
`override_timestamp_iso` form fields. API documentation is available at `/docs`.
Weather requests use Open-Meteo; `.env.example` lists optional endpoint
overrides. Environment variables must be supplied to the process; the example
file is not loaded automatically.

For the legacy interface, install `pip install '.[streamlit]'` and run
`streamlit run frontend/app.py`. The optional `ml` extra retains the Torch and
timm dependencies for future model work; the current pipeline uses neither.

## Container and Cloud Run

The root `Dockerfile` builds the backend. The container listens on `0.0.0.0`
and honors Cloud Run's `PORT` environment variable (default `8080`). Build and
check it locally without deploying:

```sh
docker build -t atmoai-backend .
docker run --rm -p 8080:8080 atmoai-backend
# In another terminal:
curl --fail http://localhost:8080/health
```

Deploy this image to Cloud Run separately from the frontend. Select the Cloud
Run access policy and configure any environment variables for the target
environment before deployment. **The API currently has no authentication,
authorization, App Check verification, rate limiting, or Firestore
integration.** Do not expose it publicly as a production service until those
controls and an appropriate access policy are implemented.

## Firebase frontend status

The intended React/TypeScript/Vite application under `web/` and its Firebase
Hosting configuration do not exist yet. They must be implemented and built as
static assets for Firebase Hosting; do not point a Firebase application build
at this Python repository root and expect it to build the frontend. Firebase
Authentication, App Check, Firestore, and their security rules and backend
verification also remain to be designed and implemented. The legacy Streamlit
app is not a substitute for the planned frontend.

The cause of the reported failed rollout is unknown without its Cloud Build
logs. Inspect those logs before attributing the failure to a particular issue.
