#!/usr/bin/env bash
# Deploy only the existing atmo-ai / atmosai target. Run from Google Cloud Shell.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
project=atmo-ai
region=europe-west1
service=atmosai
for tool in gcloud curl python3 npm npx git; do command -v "$tool" >/dev/null; done
test "$(gcloud projects describe "$project" --format='value(projectNumber)')" = 801145508086
# Check both CLI sessions before changing any infrastructure.
npx -y firebase-tools@latest apps:list WEB --project "$project" --json >/dev/null
# Enable separate anonymous identities for the guest button; retain email sign-in.
npx -y firebase-tools@latest deploy --only auth --project "$project" --non-interactive
runtime_sa="$(gcloud run services describe "$service" --project "$project" --region "$region" --format='value(spec.template.spec.serviceAccountName)')"
test -n "$runtime_sa"
gcloud projects add-iam-policy-binding "$project" \
  --member="serviceAccount:${runtime_sa}" --role=roles/firebaseauth.viewer --condition=None --quiet >/dev/null
sha="$(git rev-parse HEAD)"
image="${region}-docker.pkg.dev/${project}/cloud-run-source-deploy/${service}:firebase-auth-${sha}"
gcloud builds submit --project "$project" --region "$region" --tag "$image" .

# Stage behind Cloud Run IAM. The new image must reject Google IAM tokens as
# Firebase tokens before any public HTTP access is enabled.
# Remove every existing entry first. Updating a duplicated environment name can
# leave a later value in place, overriding the intended browser allowlist.
echo 'Removing existing CORS_ORIGINS entries behind Cloud Run IAM protection.'
gcloud run services update "$service" --project "$project" --region "$region" \
  --invoker-iam-check --remove-env-vars CORS_ORIGINS --quiet
gcloud run deploy "$service" --project "$project" --region "$region" \
  --image "$image" --service-account "$runtime_sa" --port 8080 \
  --cpu 1 --memory 1Gi --concurrency 2 --min 0 --max 2 --timeout 120 \
  --command="" --args="" --no-iap --invoker-iam-check --no-allow-unauthenticated \
  --remove-env-vars FIREBASE_AUTH_EMULATOR_HOST,ATMOAI_AUTH_EMULATOR \
  --update-env-vars '^@^GOOGLE_CLOUD_PROJECT=atmo-ai@CORS_ORIGINS=https://atmo-ai.web.app,https://atmo-ai.firebaseapp.com' --quiet
# Inspect only the non-secret allowlist. Do not print the service environment.
gcloud run services describe "$service" --project "$project" --region "$region" --format=json |
  python3 -c '
import json, sys
service = json.load(sys.stdin)
containers = service["spec"]["template"]["spec"]["containers"]
expected = "https://atmo-ai.web.app,https://atmo-ai.firebaseapp.com"
values = [e.get("value") for c in containers for e in c.get("env", []) if e["name"] == "CORS_ORIGINS"]
if values != [expected]:
    sys.exit("CORS configuration check failed: expected exactly one CORS_ORIGINS entry containing both Hosting origins; API remains behind IAM.")
print("Verified one CORS_ORIGINS entry containing both Hosting origins.")
'
url="$(gcloud run services describe "$service" --project "$project" --region "$region" --format='value(status.url)')"
test -n "$url"
tmp="$(mktemp -d)"
public_enabled=false
phase='checking the staged API'
cleanup() { rm -rf -- "$tmp"; }
on_error() {
  local exit_code=$?
  echo "Deployment stopped while ${phase} (exit ${exit_code}, line ${BASH_LINENO[0]})." >&2
  if [ "$public_enabled" = true ]; then
    echo 'Validation failed; restoring Cloud Run IAM protection.' >&2
    gcloud run services update "$service" --project "$project" --region "$region" --invoker-iam-check --quiet || true
  fi
}
trap cleanup EXIT
trap on_error ERR
# Control-plane completion can precede availability at the serving edge. Retry
# only these body-free validation requests; never retry a user's image upload.
wait_http() {
  local expected="$1" label="$2" attempt code
  shift 2
  for ((attempt=1; attempt<=24; attempt++)); do
    code="$(curl --silent --show-error --connect-timeout 10 --max-time 20 \
      -o "$tmp/response" -D "$tmp/headers" -w '%{http_code}' "$@")" || code=000
    if [ "$code" = "$expected" ]; then return 0; fi
    echo "${label}: HTTP ${code}, expected ${expected} (attempt ${attempt}/24)." >&2
    case "$code" in
      000|403|429|500|502|503|504) ;;
      *) break ;;
    esac
    if [ "$attempt" -lt 24 ]; then sleep 5; fi
  done
  echo "${label} did not pass. Hosting has not been deployed." >&2
  return 1
}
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
phase='building and testing the frontend'
npm --prefix web ci
npm --prefix web run typecheck
npm --prefix web run lint
npm --prefix web test
VITE_API_URL="$url" npm --prefix web run build

# Firebase middleware is now verified in the staged image. Only transport becomes
# public; /analyze continues to require a valid Firebase token on every request.
public_enabled=true
phase='enabling browser access to the Firebase-protected API'
echo 'Enabling browser access; waiting for the serving edge to accept the change.'
gcloud run services update "$service" --project "$project" --region "$region" \
  --no-iap --no-invoker-iam-check --ingress all --quiet
phase='checking anonymous rejection'
wait_http 401 'Anonymous authentication check' -X POST "$url/analyze"
python3 - "$tmp/response" <<'PY'
import json,sys
assert json.load(open(sys.argv[1]))['detail'] == 'Sign in to analyze an image.'
PY
for origin in https://atmo-ai.web.app https://atmo-ai.firebaseapp.com; do
  phase="checking CORS for ${origin}"
  wait_http 200 "CORS check for ${origin}" \
    -X OPTIONS -H "Origin: $origin" -H 'Access-Control-Request-Method: POST' \
    -H 'Access-Control-Request-Headers: authorization,content-type' "$url/analyze"
  grep -Fiq "access-control-allow-origin: $origin" "$tmp/headers"
done
phase='deploying Firebase Hosting'
echo 'API authentication and both CORS checks passed. Deploying Firebase Hosting.'
npx -y firebase-tools@latest deploy --only hosting --project "$project" --non-interactive
public_enabled=false
printf '\nDeployed frontend: https://atmo-ai.web.app\nProtected analysis API: %s/analyze\n' "$url"
printf 'Sign in using your Firebase account and test one photo. No password is needed in this terminal.\n'
