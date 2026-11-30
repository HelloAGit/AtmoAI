# Deployment

## Architecture and current limitations

Firebase **Hosting** serves the Vite static build in `web/dist`; it is separate
from Firebase **App Hosting**, which builds and runs supported web frameworks.
The failed rollout selected a Node.js buildpack at the repository root, which
contains Python and has no Node.js entry point. The supplied error confirms
the detection failure, but the repository does not contain the console-side
App Hosting backend settings, so its exact selection configuration is unknown.
Do not add a dummy Node entry point or use App Hosting to build the Python API.
Cloud Run runs the root Dockerfile instead.

The frontend integrates email/password Firebase Authentication and owner-only
Firestore observation summaries; see [Firebase setup](FIREBASE_SETUP.md).
App Check enforcement and Firebase AI Logic are not implemented. There is no
mock AI Logic or hybrid inference. The Python API now verifies Firebase ID tokens
before reading photos, bounds uploads/dimensions, and applies per-process rate
limits. See [authenticated API deployment](AUTHENTICATED_API.md) for the staged
deployment script for existing service `atmosai`. CORS is not access control.
Firebase tokens do not automatically pass Cloud Run IAM or IAP; the staged script
changes transport access only after verifying the new application's guard.

## Local setup and validation

Use Python 3.11 and Node.js 22. From the repository root:

```sh
python -m venv .venv
. .venv/bin/activate
pip install . pytest pytest-asyncio
pytest
```

In a separate terminal, run the API with an explicit local browser origin:

```sh
. .venv/bin/activate
export CORS_ORIGINS=http://localhost:5173
uvicorn api.main:app --host 127.0.0.1 --port 8080
```

From `web/`, install the committed lockfile and run all checks:

```sh
cd web
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run dev
```

The development server defaults to `http://localhost:8080`; optionally copy
`web/.env.example` to `web/.env.local` and set `VITE_API_URL`. For a production
build, set `VITE_API_URL` to the intended API URL before `npm run build`.
Vite embeds this value in public JavaScript: never put credentials there.
The API reads environment variables from the process, not `.env` files
automatically. `.env.example` lists its optional settings.

`GET /health` checks server startup. `POST /analyze` accepts a multipart `file`
and optional `override_lat`, `override_lon`, and `override_timestamp_iso`.
The Open-Meteo endpoint overrides in `.env.example` are optional.
To use the legacy UI, run `pip install '.[streamlit]'` and
`streamlit run frontend/app.py`. The `ml` extra is optional for future model
work; the current scientific pipeline does not use Torch or timm.

Validate the container locally:

```sh
docker build -t atmoai-backend .
docker run --rm -e PORT=8080 -p 127.0.0.1:8080:8080 atmoai-backend
# In another terminal:
curl --fail http://127.0.0.1:8080/health
```

## Cloud Run

For the current `atmo-ai` / `atmosai` connection, prefer the guarded procedure in
[AUTHENTICATED_API.md](AUTHENTICATED_API.md). The generic commands/workflow below
remain preparation examples and do not by themselves configure Firebase token
verification permissions or browser access. Do not use them to expose an old image.

Choose an existing Google Cloud/Firebase project, region, Artifact Registry
repository and service name; enable the required Cloud Build, Artifact Registry
and Cloud Run APIs and configure billing only after reviewing costs. Set up
least-privilege deploy and runtime identities. The following commands build and
deploy when explicitly run; they are **not** run by this PR. Replace all
placeholders with your own values:

```sh
export PROJECT_ID=YOUR_PROJECT_ID
export REGION=YOUR_REGION
export REPOSITORY=YOUR_ARTIFACT_REPOSITORY
export SERVICE=YOUR_SERVICE_NAME
export IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPOSITORY}/${SERVICE}:manual"
export CORS_ORIGINS="https://YOUR_SITE.web.app,https://YOUR_SITE.firebaseapp.com"
gcloud builds submit --project "$PROJECT_ID" --tag "$IMAGE" .
gcloud run deploy "$SERVICE" --project "$PROJECT_ID" --region "$REGION" \
  --image "$IMAGE" --update-env-vars "^@^CORS_ORIGINS=${CORS_ORIGINS}"
gcloud run services describe "$SERVICE" --project "$PROJECT_ID" --region "$REGION" \
  --format='value(status.url)'
```

The Dockerfile copies the Python source before installation and starts Uvicorn
on `0.0.0.0:$PORT` (default `8080`). `CORS_ORIGINS` is a comma-separated list
of exact `http`/`https` browser origins without paths or trailing slashes.
Include only the Hosting domains/custom domains you actually use. The default
is no cross-origin access; wildcards are rejected. Set any Open-Meteo endpoint
overrides separately. The deployment command does not intentionally change IAM
access; review the service policy and secure access design separately.

## Firebase Hosting

In Firebase Console, select the intended project and configure Firebase
Hosting and any custom domain. Authentication and Firestore rules are configured
as described in FIREBASE_SETUP.md. Configure App Check and AI Logic separately
when those integrations are implemented. After the backend URL and access design are ready:

```sh
cd web
npm ci
VITE_API_URL="https://YOUR_CLOUD_RUN_URL" npm run build
cd ..
npx --yes firebase-tools@15.37.0 deploy --only hosting --project "$PROJECT_ID"
```

Authenticate the Firebase CLI with an appropriately scoped identity first.
The root `firebase.json` publishes `web/dist` and rewrites SPA paths to
`index.html`. Hosting deployment does not deploy the Python service.

To stop the existing incorrect automatic App Hosting rollout without deleting
the Firebase project, open **Firebase Console → App Hosting**, select the
affected backend, then open **Settings → Deployment** and disable automatic
rollouts. This does not disable manual rollouts or delete the backend. See
[App Hosting rollout settings](https://firebase.google.com/docs/app-hosting/rollouts).
Review the live branch and app root there; the repository alone cannot show
their current values.

## GitHub production workflow

`.github/workflows/ci-test.yml` validates pull requests and main without cloud
credentials. `.github/workflows/deploy.yml` is manually dispatched and only
runs for `main`; its deployment job references the `production` environment.
Before using it:

1. In GitHub repository **Settings → Environments**, create `production`,
   configure required reviewers and restrict deployment branches to `main`.
   Check that the repository's plan and visibility support the protection
   rules. An environment name in YAML alone does **not** enforce approval.
2. Configure Google Workload Identity Federation for GitHub Actions, with
   provider conditions restricting the repository, branch and production
   environment. Allow the federated principal to impersonate a dedicated
   deployment service account with the least privileges needed for Cloud
   Build, Artifact Registry, Cloud Run and Firebase Hosting, including
   permission to act as the chosen Cloud Run runtime identity. See
   [Google's federation guide](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines).
3. Set these **production environment variables** in GitHub:

   | Variable | Value |
   | --- | --- |
   | `GCP_PROJECT_ID` | Existing Firebase/Google Cloud project ID |
   | `GCP_REGION` | Cloud Run and Artifact Registry region |
   | `GCP_SERVICE_NAME` | Chosen Cloud Run service name |
   | `GCP_ARTIFACT_REPOSITORY` | Existing Docker Artifact Registry repository |
   | `GCP_WORKLOAD_IDENTITY_PROVIDER` | Full WIF provider resource name |
   | `GCP_SERVICE_ACCOUNT` | Deployment service account email |
   | `CORS_ORIGINS` | Comma-separated exact Hosting origins |
   | `PRODUCTION_APPROVAL_CONFIGURED` | `true` only after required reviewers are configured |

The last variable is a setup acknowledgement, not a technical verification of
reviewer protection; do not set it until the environment protection is active.
Do not commit service-account keys. Once manually approved, the workflow
builds the image, deploys Cloud Run, obtains its actual URL, builds the frontend
with it, and deploys Hosting. It does not configure IAM access or Firebase
security. A failed Hosting step can leave the backend updated; review both
products after any failure.

## Costs and rollback

Cloud Build minutes, Artifact Registry storage, Cloud Run CPU/memory and
requests, network egress, Firebase Hosting bandwidth, Firestore and AI Logic may
incur charges. Review quotas, budgets, scaling limits and the current pricing
before enabling services. Open-Meteo usage is subject to its own terms.

For rollback, use Cloud Run's revisions page or `gcloud run services
update-traffic` to route traffic to a known good revision, and use Firebase
Console → Hosting → Release history to roll back to a known good release.
Check that the selected frontend's API URL remains compatible with that backend,
and review CORS, IAM and traffic afterwards. Rolling back one product does not
automatically roll back the other.
