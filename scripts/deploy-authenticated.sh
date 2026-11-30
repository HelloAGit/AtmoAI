#!/usr/bin/env bash
# Deploy only the existing atmo-ai / atmosai target. Run from Google Cloud Shell.
set -euo pipefail
cd "$(dirname "$0")/.."
project=atmo-ai
region=europe-west1
service=atmosai
for tool in gcloud curl python3 npm npx git; do command -v "$tool" >/dev/null; done
test "$(gcloud projects describe "$project" --format='value(projectNumber)')" = 801145508086
# Check both CLI sessions before changing any infrastructure.
npx -y firebase-tools@latest apps:list WEB --project "$project" --json >/dev/null
runtime_sa="$(gcloud run services describe "$service" --project "$project" --region "$region" --format='value(spec.template.spec.serviceAccountName)')"
test -n "$runtime_sa"
gcloud projects add-iam-policy-binding "$project" \
  --member="serviceAccount:${runtime_sa}" --role=roles/firebaseauth.viewer --condition=None --quiet >/dev/null
sha="$(git rev-parse HEAD)"
image="${region}-docker.pkg.dev/${project}/cloud-run-source-deploy/${service}:firebase-auth-${sha}"
gcloud builds submit --project "$project" --region "$region" --tag "$image" .

# Stage behind Cloud Run IAM. The new image must reject Google IAM tokens as
# Firebase tokens before any public HTTP access is enabled.
gcloud run deploy "$service" --project "$project" --region "$region" \
  --image "$image" --service-account "$runtime_sa" --port 8080 \
  --cpu 1 --memory 1Gi --concurrency 2 --min 0 --max 2 --timeout 120 \
  --command="" --args="" --no-iap --invoker-iam-check --no-allow-unauthenticated \
  --remove-env-vars FIREBASE_AUTH_EMULATOR_HOST,ATMOAI_AUTH_EMULATOR \
  --update-env-vars '^@^GOOGLE_CLOUD_PROJECT=atmo-ai@CORS_ORIGINS=https://atmo-ai.web.app,https://atmo-ai.firebaseapp.com' --quiet
url="$(gcloud run services describe "$service" --project "$project" --region "$region" --format='value(status.url)')"
test -n "$url"
tmp="$(mktemp -d)"
public_enabled=false
cleanup() { rm -rf -- "$tmp"; }
on_error() {
  if [ "$public_enabled" = true ]; then
    echo 'Validation failed; restoring Cloud Run IAM protection.' >&2
    gcloud run services update "$service" --project "$project" --region "$region" --invoker-iam-check --quiet || true
  fi
}
trap cleanup EXIT
trap on_error ERR
token="$(gcloud auth print-identity-token)"
curl --fail --silent --show-error -H "Authorization: Bearer $token" "$url/health" >/dev/null
code="$(curl --silent --show-error -o "$tmp/rejection.json" -w '%{http_code}' \
  -X POST -H "Authorization: Bearer $token" -H 'Origin: https://atmo-ai.web.app' "$url/analyze")"
unset token
test "$code" = 401
python3 - "$tmp/rejection.json" <<'PY'
import json,sys
assert json.load(open(sys.argv[1]))['detail'] == 'Your sign-in expired or is invalid. Sign in again.'
PY
# Build the browser client before changing network access.
npm --prefix web ci
npm --prefix web run typecheck
npm --prefix web run lint
npm --prefix web test
VITE_API_URL="$url" npm --prefix web run build

# Firebase middleware is now verified in the staged image. Only transport becomes
# public; /analyze continues to require a valid Firebase token on every request.
public_enabled=true
gcloud run services update "$service" --project "$project" --region "$region" \
  --no-iap --no-invoker-iam-check --ingress all --quiet
code="$(curl --silent --show-error -o "$tmp/anonymous.json" -w '%{http_code}' -X POST "$url/analyze")"
test "$code" = 401
python3 - "$tmp/anonymous.json" <<'PY'
import json,sys
assert json.load(open(sys.argv[1]))['detail'] == 'Sign in to analyze an image.'
PY
for origin in https://atmo-ai.web.app https://atmo-ai.firebaseapp.com; do
  code="$(curl --silent --show-error -o /dev/null -D "$tmp/headers" -w '%{http_code}' \
    -X OPTIONS -H "Origin: $origin" -H 'Access-Control-Request-Method: POST' \
    -H 'Access-Control-Request-Headers: authorization,content-type' "$url/analyze")"
  test "$code" = 200
  grep -Fiq "access-control-allow-origin: $origin" "$tmp/headers"
done
npx -y firebase-tools@latest deploy --only hosting --project "$project" --non-interactive
public_enabled=false
printf '\nDeployed frontend: https://atmo-ai.web.app\nProtected analysis API: %s/analyze\n' "$url"
printf 'Sign in using your Firebase account and test one photo. No password is needed in this terminal.\n'
