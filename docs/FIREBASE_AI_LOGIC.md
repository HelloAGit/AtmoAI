# Firebase AI Logic in AtmoAI

## What uses AI Logic

The live React web app calls Gemini through the official Firebase AI Logic Web
SDK, `firebase/ai`, using the existing `atmo-ai` project and registered `atmoai`
web app. This is an image request, not a wrapper around fixed report text.

1. A visitor signs in with email/password or Continue as guest.
2. On Analyze image, `web/src/skyAnalysis.ts` starts the two independent services.
3. `web/src/image.ts` decodes the selected photo, caps its longest edge at 1024
   pixels and re-encodes JPEG pixels. Original EXIF/GPS is excluded from Gemini.
4. `web/src/ai.ts` calls `getAI(app, {backend: new GoogleAIBackend(),
   useLimitedUseAppCheckTokens: true})`, obtains the configured Gemini model using
   `getGenerativeModel`, then calls `generateContent` with image data and text.
5. The model returns a schema-constrained visible-sky flag and a short description
   of sky color/cloud appearance. Runtime validation rejects empty, malformed,
   overlong and code-like descriptions. Only ordinary text appears in the UI.
6. The independent Cloud Run/OpenCV estimate remains explicitly approximate. If
   AI cannot recognize sky, its numerical estimate is suppressed. If one service
   fails, the surviving result is labeled clearly; AI success is never fabricated.

The model is `gemini-3.5-flash-lite`, verified against the official supported-model
list on 2026-11-30. Change the public model setting in `web/src/ai-config.json`
and rebuild if needed. No standalone Gemini API key is in the frontend. The
Firebase web API key and reCAPTCHA site key are public identifiers.

## What it does not claim

The prompt is limited to visible image features. It excludes weather forecasts,
temperature, humidity, air quality, wind, turbulence, visibility distances, solar
radiation and capture-time inference. AI may still make mistakes. The app marks
AI content as generated and unverified. The result is not a weather instrument.

## Authentication and App Check

The existing web app ID is `1:801145508086:web:acd0ab2eeb5a6d3d2e5cd7`.
The project is `atmo-ai`, number `801145508086`. Email and anonymous sign-in are
enabled. AI Logic requires Firebase authentication, including guest identities.
App Check uses a score-based reCAPTCHA Enterprise provider restricted to
`atmo-ai.web.app` and `atmo-ai.firebaseapp.com`, minimum score 0.5, TTL one hour.
AI Logic enforces App Check and replay protection. Other Firebase services have
not had their App Check enforcement changed by this integration.

The Firebase SDK receives limited-use App Check tokens. Production has no debug
provider or debug token. For private local development, set
`VITE_APPCHECK_DEBUG=true` in a gitignored local environment file and privately
register the browser-generated debug token in App Check. Never publish that token.
AI calls are intentionally unavailable when using the Auth/Firestore demo emulators.

## Provisioning and deployment

The official initializer has been run against the existing web app:

```sh
npx -y firebase-tools@latest init ailogic --project atmo-ai --interactive
```

Select the existing `atmoai` WEB app, not another app or a new project. The
Gemini Developer API provider requires usable quota/billing credits. A billing or
quota rejection prevents descriptions even when Auth and App Check are correct;
the app explicitly reports that the AI description is unavailable.

App Check is configured through the official CLI administration commands:

```sh
export FIREBASE_CLI_EXPERIMENTS=appcheckadmin,ailogic
npx -y firebase-tools@latest appcheck:providers:set recaptcha-enterprise --project atmo-ai --app 1:801145508086:web:acd0ab2eeb5a6d3d2e5cd7 --site-key SITE_KEY --min-score 0.5 --token-ttl 1h
npx -y firebase-tools@latest appcheck:services:set ailogic enforced --replay-protection enforced --force --project atmo-ai
npx -y firebase-tools@latest ailogic:config:set security.auth-only true --force --project atmo-ai
```

`SITE_KEY` is the public, domain-restricted key in `web/src/ai-config.json`.
The Firebase App Check and reCAPTCHA Enterprise APIs must be enabled. No new
billing account is attached by this code. Do not disable enforcement to work
around a configuration or billing failure.

Deploy the web integration with the existing build and Hosting commands:

```sh
npm --prefix web ci
npm --prefix web run typecheck
npm --prefix web run lint
npm --prefix web test
npm --prefix web run build
npx -y firebase-tools@latest deploy --only hosting --project atmo-ai
```

No Cloud Run rebuild is required for this AI Logic addition. The Python backend
remains the independent minimal cloud-cover estimator. The optional local
Streamlit UI and Android starter do not call AI Logic in this version.

## Privacy and validation

The upload form explains both destinations before submission. Gemini receives a
resized image and the fixed visual-description prompt. The original photo goes
to the Python service. Neither photo nor AI text is written to Firestore by this
integration. Only a registered user's explicitly saved title/cloud-cover summary
and compatibility placeholders use the existing owner-only rules.

Tests cover SDK image requests, limited-use-token configuration, output parsing,
no-sky images, cancellation and truthful partial failures. Unit tests use mocked
model output; they do not establish live inference or scientific accuracy. Real
service verification requires a valid App Check token, a Firebase identity and
available model quota. Temporary debug credentials belong only in private tests
and must be deleted after use.

## Live verification (2026-11-30)

A real Firebase AI Logic SDK image request succeeded with
`gemini-3.5-flash-lite`. A separate end-to-end check on the deployed Hosting site
signed in as a guest, uploaded a synthetic sky photograph and displayed this
Gemini response in ordinary text: "The sky is blue with a few scattered white
clouds above green hills." The report labeled its AI origin and separately showed
the approximate cloud-cover estimate. Production App Check and replay protection
remained enabled, with no debug token in the browser build. The temporary SDK
test user and debug credential were deleted after that direct test.

This verifies the integration and report display; it does not establish the
scientific accuracy of either the model description or the cloud-cover heuristic.

References:
- https://firebase.google.com/docs/ai-logic/get-started
- https://firebase.google.com/docs/ai-logic/models
- https://firebase.google.com/docs/ai-logic/app-check
- https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider
