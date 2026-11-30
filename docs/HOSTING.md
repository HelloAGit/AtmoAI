# Live Firebase Hosting

The authenticated API branch prepares a new build targeting `atmosai` instead of
the older `atmoai-git` service. Release it with the staged procedure in
[AUTHENTICATED_API.md](AUTHENTICATED_API.md). The historical release details below
describe the previous deployed version, not proof of a new backend deployment.

The web frontend is deployed at https://atmo-ai.web.app in existing project
`atmo-ai` (Hosting site `atmo-ai`). This is classic Firebase Hosting, not App Hosting.

The deployed build uses `VITE_API_URL=https://atmoai-git-801145508086.europe-west1.run.app`.
Firebase Authentication and Firestore use the existing `atmo-ai` project directly.
The Hosting release was verified with HTTP 200 and the generated JS asset present.
Type checking, lint, 9 unit tests and production build passed before release.

The Cloud Run `/health` request returned HTTP 502 with
`Empty Google Account OAuth client ID(s)/secret(s).` during verification.
Photo analysis remains blocked until IAP OAuth configuration and frontend access
are addressed. Hosting deployment does not configure IAP and does not grant public
backend access. Account and Firestore features are independent of the Python API.

To deploy the same web app again from the repository root (PowerShell):

```powershell
$env:VITE_API_URL='https://atmoai-git-801145508086.europe-west1.run.app'
npm ci --prefix web
npm run build --prefix web
npx -y firebase-tools@latest deploy --only hosting --project atmo-ai
```

Bash/Cloud Shell:

```sh
npm ci --prefix web
VITE_API_URL=https://atmoai-git-801145508086.europe-west1.run.app npm run build --prefix web
npx -y firebase-tools@latest deploy --only hosting --project atmo-ai
```

Use project-specific deploy credentials. No secrets are required in frontend
environment variables. No extra Auth/rules deployment is needed for a Hosting-only
update. Roll back via Firebase Console > Hosting > Release history if needed.

The native Android project lives in `android/`; see its README. Firebase Hosting
serves the web app, and does not install or publish the Android application.
