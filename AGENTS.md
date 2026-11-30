# AtmoAI project instructions

- For Firebase tasks, look for and use the appropriate official Firebase agent
  skills before changing configuration or application code.
- Use the existing Firebase project `atmo-ai` and registered web app `atmoai`.
- Use email/password Authentication and the Standard `(default)` Firestore
  database in `europe-west1`; do not create duplicate projects or web apps.
- Preserve restrictive Firestore ownership rules and run emulator tests when
  modifying the schema or permissions.
- Never commit passwords, service-account keys, OAuth secrets or App Check debug
  credentials. Public Firebase web configuration is not a service-account secret.
- Keep the Python analysis backend distinct from Firebase Auth/Firestore.
  Cloud Run IAP does not automatically accept Firebase Authentication tokens.
