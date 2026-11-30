# Minimal photo report and guest access

This version returns only an experimental cloud-cover estimate (rounded to five
percentage points) within the detected sky and a limitation note. Insufficient
sky returns null rather than claiming clear conditions. Color thresholds can
confuse bright objects, haze and lighting; the result is not calibrated.

The active pipeline does not read EXIF, call weather services or infer cloud
genera, scattering, visibility, wind, turbulence, temperature, humidity or capture
time. Legacy metadata override parameters remain accepted but unused. Legacy
scientific modules remain in the repository for future work but are not called
by /analyze. The API response intentionally changes to a minimal schema.

Continue as guest uses Firebase anonymous authentication, with a separate UID
and verified ID token for each visitor. There is no shared password. Guest users
can analyze but the web interface does not offer saved history. End the guest
session to sign in or register. Session data is not migrated to a new account.
Existing owner-only Firestore rules are unchanged. Registered users save only
cloud cover, title and save time plus compatibility placeholders in the existing
schema (temperature null, scattering Not assessed). Old unsupported fields are
not displayed in history.

Run the existing deployment script in authenticated Google Cloud Shell:

```sh
cd ~/AtmoAI-authenticated
git pull --ff-only origin feat/firebase-api-auth
bash scripts/deploy-authenticated.sh
```

The script deploys email/password and anonymous providers, then builds/deploys
Cloud Run and Hosting with the existing authentication and CORS checks. The
Python backend requires this deployment; publishing Hosting alone does not
replace the backend pipeline. The frontend can read cloud cover from the older
response during rollout, but suppresses its other fields.
