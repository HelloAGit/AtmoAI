# Firebase-authenticated photo analysis

The browser sends the current Firebase user's ID token in `Authorization: Bearer`.
The Admin SDK validates its signature, `atmo-ai` audience/issuer, expiry and
revocation before any photo body is read. An expired browser token gets one forced
refresh/retry; there is no unauthenticated fallback. Sign-out aborts pending
uploads and clears displayed reports. No passwords/tokens are logged or saved by
the application. Cloud Run's attached identity supplies ADC; do not upload a
service-account JSON key. It needs `roles/firebaseauth.viewer` for revoked/disabled
user checks. Firebase ID tokens are distinct from Google Cloud IAM and IAP tokens.

The `/health` endpoint remains public at application level. `/analyze` returns 401
for missing/invalid identity, 503 if verification cannot run, 413 for oversize
uploads, 422 for malformed images/metadata, and 429 for per-user rate limits.
CORS wraps authentication so the Hosting client can read even error responses;
unauthenticated OPTIONS preflights do not run analysis. Allowed origins are explicit.
JPEG/PNG images are bounded to 8 MB, 32×32 minimum, 20 megapixels maximum. Multipart
bodies are bounded including chunked requests. Rate limiting is 10 requests per
user per process per minute; it is not a global quota across Cloud Run instances.
The deployment limits concurrency/instances; add a shared rate-limit store before
larger public use. The browser AI Logic calls separately enforce App Check with
limited-use tokens; the Python endpoint uses Firebase ID tokens and does not yet
verify App Check. See [AI Logic](FIREBASE_AI_LOGIC.md).

## Deploy to the existing service

This chat does not have an authenticated Google Cloud CLI session. Code, tests,
and this script can be prepared here; live Cloud Run deployment requires your
authenticated Google Cloud Shell (or configured GitHub deployment identity).

In Google Cloud Shell, check out the review branch into a new folder and run:

```sh
git clone --branch feat/firebase-api-auth https://github.com/HelloAGit/AtmoAI.git AtmoAI-authenticated
cd AtmoAI-authenticated
bash scripts/deploy-authenticated.sh
```

Sign in to Firebase CLI first if it requests authentication:
`npx -y firebase-tools@latest login --no-localhost`.

The script verifies project number 801145508086, builds a Docker image in the
existing `cloud-run-source-deploy` registry, grants the existing runtime service
account Firebase Auth Viewer, stages the existing `atmosai` service privately,
and checks that the application rejects a non-Firebase Google identity token.
It then builds the frontend, disables IAP/Cloud Run invoker checks so Firebase
tokens can reach the application, verifies anonymous rejection and CORS, and
deploys Hosting. On validation/deploy failure after exposure, it restores Cloud
Run IAM protection. It does not create another Firebase project or Cloud Run
service. Cloud Build/Run usage and Artifact Registry storage can incur charges.

After changing network access, the script retries anonymous authentication and
CORS probes up to 24 times with five-second pauses for transient failures. A
failed validation prints its stage and HTTP status; Hosting is not deployed and
Cloud Run IAM protection is restored. A successful run ends with
`Deployed frontend: https://atmo-ai.web.app`. Build success alone does not mean
the browser frontend has been deployed.

This switches authentication from IAM/IAP at the network edge to Firebase inside
the app, only after the staged middleware check passes. Do not disable IAM on the
old unprotected image. A bare browser request to `/` may still return 404; the
frontend is https://atmo-ai.web.app and API documentation is `/docs`.

## Tests and limits

Backend tests use mocked verifier outcomes to test request controls. A separate
Auth-emulator integration test creates a local-only account, obtains a real
emulator ID token and runs the actual Admin SDK plus scientific pipeline. It is
skipped outside the emulator. Emulator tokens are prohibited whenever `K_SERVICE`
is present. No production account is created by these tests.

Native Android account/Firestore flows are unchanged. Android photo-upload and
hybrid AI are not added. Scientific outputs remain heuristic and are not a basis
for severe-weather, aviation, pollutant concentration or visibility-distance claims.
