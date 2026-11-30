# AtmoAI

AtmoAI analyzes outdoor images with a Python FastAPI backend. The React frontend
in `web/` uploads images and displays the atmospheric report. The Streamlit
interface remains available for legacy local development.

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
