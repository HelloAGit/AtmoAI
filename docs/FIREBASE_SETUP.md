# AtmoAI Firebase setup

This branch uses the existing Firebase project `atmo-ai`, registered web app
`atmoai` (`1:801145508086:web:acd0ab2eeb5a6d3d2e5cd7`), and the Standard
edition `(default)` Firestore database in `europe-west1` (Belgium).
No duplicate Firebase project or web app is required.

## Authentication

Email/password is enabled by the `auth.providers.emailPassword` setting in
`firebase.json`, deployed with:

```sh
npx -y firebase-tools@latest deploy --only auth --project atmo-ai
```

The frontend provides account creation, sign-in, password reset and sign-out.
Passwords are passed directly to Firebase Authentication and never written to
Firestore, logs or local application storage. The SDK uses browser-session
persistence. Password reset sends an email only when the user requests it.
Configure password policy and email-enumeration protection in Firebase Console
before broad release. Email verification is not a prerequisite for this prototype.

The public Firebase web configuration is in `web/src/firebase.ts`. Firebase web
API keys identify the project; access is controlled by Auth and Security Rules.
Never add service-account keys, OAuth client secrets or App Check debug tokens.

## Firestore

`users/{uid}/observations/{id}` contains explicitly saved summaries:

| Field | Type / bound |
| --- | --- |
| ownerUid | Current authenticated UID, at most 128 characters |
| title | 1–120 characters |
| createdAt | Server-generated timestamp, immutable |
| cloudCoverPct | Number 0–100, or null when unavailable |
| temperatureC | Number −100–70, or null |
| scattering | String, at most 240 characters |

Photographs, GPS, capture timestamps, raw reports and email addresses are excluded.
Saving is explicit; displaying an analysis does not write to Firestore.
History listens to the latest 50 owner records ordered by `createdAt`.
Rules deny anonymous access, other users' access, extra fields, invalid types,
oversized values and ownership/timestamp changes. The owner can delete summaries.
Subcollection ownership is path-based; no parent profile document is required.
All unrelated paths are denied. Firestore rules protect SDK requests; Admin SDK
credentials bypass them and must never be shipped to browsers.

```sh
npx -y firebase-tools@latest deploy --only firestore:rules --project atmo-ai
```

These prototype rules have bounded schema and ownership checks. Review them
before broad release and extend tests whenever the schema changes.

Validation during setup: type checking, linting, 9 frontend unit tests,
production build and 8 Auth/Firestore emulator integration tests passed.
`npm audit` reported zero vulnerabilities after a compatible gRPC override;
review the dependency override when upgrading Firebase.

## Local development and deployment

```sh
cd web
npm ci
npm run dev
```

Set `VITE_API_URL` before building to point to the Python API. It defaults to
`http://localhost:8080` in development. Auth and Firestore configuration is
independent of the photo-processing API, so account/history flows can run even
while Cloud Run is unavailable. A Vercel deployment uses root `web`, preset
Vite, build `npm run build`, output `dist`, production branch `main` after merge.
For SPA routes, retain a fallback to `index.html` if client routing is added.

Set the actual Vercel/Hosting domain in Firebase Authentication authorized
domains when needed for hosted email actions/OAuth; use a bare hostname, not a
URL or port. No production Vercel hostname was provided during setup.

Cloud Run IAP authentication is separate from Firebase Auth. This branch does
not disable IAP or change Cloud Run access. The current photo-upload client
now sends Firebase ID tokens, and the Python backend validates them before
processing. It does not establish an IAP session. Deploy both sides using
AUTHENTICATED_API.md; existing live deployments do not change until redeployed.
The API enforces upload limits and per-process rate limits. A shared/global quota
and App Check remain future hardening work.

No Hosting or Cloud Run application deployment is performed by Auth/rules deploys.
Builds use Rollup's official WASM package to work on Windows machines that block
the native module. Free-tier eligibility does not guarantee zero charges;
monitor Firestore reads/writes and configure project budgets.

## Verification

```sh
cd web
npm run typecheck
npm run lint
npm test
npm run build
cd ..
npx -y firebase-tools@latest emulators:exec --only auth,firestore --project demo-atmoai "node --test web/tests/firebase.integration.mjs"
```

The emulator requires Java 21+. Tests target `demo-atmoai` and assert emulator
environment variables before running; they never create production users.
Tests cover real emulator signup/signin and owner CRUD/query success, anonymous
and cross-user denial, forged ownership, field/type/range/size validation,
immutable timestamps and schema pollution. Unit tests mock Firebase SDK calls
and exercise UI flows and summary redaction. These do not prove production
signup/signin on an actual deployed domain; complete that check with your own
account after the frontend is deployed. Do not share your password in chat.
