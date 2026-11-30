import { initializeApp, getApp, getApps } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import aiConfig from "./ai-config.json";
import { browserSessionPersistence, connectAuthEmulator, getAuth, setPersistence } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

// Public Firebase web configuration, retrieved from registered app `atmoai`.
// Security is enforced by Authentication and Firestore rules, not hidden config.
const useEmulators = import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === "true";
export const app = getApps().length ? getApp() : initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyBA4JHnDhmKVR2x0V6KUGVd59AE3Eo1D44",
  authDomain: "atmo-ai.firebaseapp.com",
  projectId: useEmulators ? "demo-atmoai" : "atmo-ai",
  appId: "1:801145508086:web:acd0ab2eeb5a6d3d2e5cd7",
  messagingSenderId: "801145508086",
});
// A production build never accepts a debug token. Use a private registered debug
// token only in a local DEV session when explicitly requested.
if (import.meta.env.DEV && import.meta.env.VITE_APPCHECK_DEBUG === "true") {
  Object.assign(self, {FIREBASE_APPCHECK_DEBUG_TOKEN: true});
}
export const appCheck = useEmulators ? null : initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider(aiConfig.recaptchaEnterpriseSiteKey),
  isTokenAutoRefreshEnabled: true,
});
export const auth = getAuth(app);
export const db = getFirestore(app);
// This opt-in can never redirect a production build to local emulators.
if (useEmulators) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8085);
}
export const authReady = setPersistence(auth, browserSessionPersistence);
