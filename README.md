# AtmoAI

AtmoAI turns a sky photograph into a short plain-language observation using
Gemini through **Firebase AI Logic** (`firebase/ai`, Gemini Developer API).
The browser sends a resized image without EXIF metadata to Gemini; a separate
Python/OpenCV service estimates cloud cover. These are experimental visual
observations, not weather measurements or forecasts.

Firebase App Check with reCAPTCHA Enterprise and limited-use tokens protects AI
requests. Registered and anonymous guest users can analyze photos; registered
users can save selected cloud-cover summaries to private Firestore history.
See [Firebase AI Logic integration](docs/FIREBASE_AI_LOGIC.md) for the code path,
setup, privacy, configuration and validation details.

See [deployment instructions](docs/DEPLOYMENT.md) for local setup, validation,
Cloud Run, Firebase Hosting, security prerequisites, and rollback.

Email/password Firebase Authentication and private Firestore summaries are
configured for the existing `atmo-ai` project. See [Firebase setup](docs/FIREBASE_SETUP.md)
for account flows, data schema, rules, emulator tests and remaining API access work.

Live web app: https://atmo-ai.web.app. See [Hosting](docs/HOSTING.md) for release
commands and the current backend IAP limitation. The [Android starter](android/README.md)
uses native Firebase email/password accounts and private observation notes.

The [authenticated API connection](docs/AUTHENTICATED_API.md) verifies Firebase
tokens before photo processing and includes a guarded Cloud Shell deployment
script for the existing `atmosai` backend and Hosting frontend.
