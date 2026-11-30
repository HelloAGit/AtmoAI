import { useState, type FormEvent } from "react";
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, signInAnonymously, signOut, type User } from "firebase/auth";
import { auth, authReady } from "./firebase";

export function authError(error: unknown): string {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  const messages: Record<string, string> = {
    "auth/invalid-credential": "Unable to sign in. Check your email and password.",
    "auth/wrong-password": "Unable to sign in. Check your email and password.",
    "auth/user-not-found": "Unable to sign in. Check your email and password.",
    "auth/email-already-in-use": "Unable to create this account. Try signing in or resetting your password.",
    "auth/weak-password": "Choose a stronger password with at least 6 characters.",
    "auth/password-does-not-meet-requirements": "Your password does not meet this project's password policy.",
    "auth/too-many-requests": "Too many attempts. Please wait and try again.",
    "auth/network-request-failed": "Cannot reach Firebase. Check your connection and try again.",
    "auth/operation-not-allowed": "This sign-in option is not enabled yet. Please try another option.",
    "auth/admin-restricted-operation": "Guest access is not available yet. Please sign in with email.",
    "auth/invalid-email": "Enter a valid email address.",
  };
  return messages[code] || "Authentication failed. Please try again.";
}
export default function Account({ user, onSignedOut }: { user: User | null; onSignedOut: () => void }) {
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(""); setNotice("");
    if (mode === "signup" && password !== confirmation) { setError("Passwords do not match."); return; }
    setBusy(true);
    try {
      await authReady;
      if (mode === "reset") {
        try { await sendPasswordResetEmail(auth, email.trim()); }
        catch (e) { if (!(e && typeof e === "object" && "code" in e && e.code === "auth/user-not-found")) throw e; }
        setNotice("If this email has an account, a password-reset message will arrive shortly.");
      } else if (mode === "signup") await createUserWithEmailAndPassword(auth, email.trim(), password);
      else await signInWithEmailAndPassword(auth, email.trim(), password);
      setPassword(""); setConfirmation("");
    } catch (e) { setError(authError(e)); } finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true); setError("");
    try { await signOut(auth); onSignedOut(); } catch (e) { setError(authError(e)); } finally { setBusy(false); }
  }
  async function guest() {
    setBusy(true);setError("");setNotice("");
    try { await authReady;await signInAnonymously(auth); }
    catch (e) {setError(authError(e));} finally {setBusy(false);}
  }
  return <section className="card" aria-labelledby="account-heading">
    <h2 id="account-heading">Your AtmoAI account</h2>
    {user ? <><p>{user.isAnonymous ? "Guest session: you can analyze photos. End this session and create an account to save reports." : <>Signed in as <strong>{user.email}</strong></>}</p><button disabled={busy} onClick={logout}>{user.isAnonymous ? "End guest session" : "Sign out"}</button></> : <>
      <button className="primary" disabled={busy} onClick={guest}>Continue as guest</button>
      <p>No registration needed. Guest reports are not saved to history.</p>
      <div className="actions">{([['signin','Sign in'],['signup','Create account'],['reset','Reset password']] as const).map(([value,label]) => <button key={value} type="button" aria-pressed={mode === value} disabled={busy} onClick={() => { setMode(value);setError("");setNotice("");setPassword("");setConfirmation(""); }}>{label}</button>)}</div>
      <form onSubmit={submit} aria-label="Account">
        <label>Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)}/></label>
        {mode !== "reset" && <label>Password<input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={mode === "signup" ? 6 : undefined} value={password} onChange={e => setPassword(e.target.value)}/></label>}
        {mode === "signup" && <label>Confirm password<input type="password" autoComplete="new-password" required value={confirmation} onChange={e => setConfirmation(e.target.value)}/></label>}
        <button className="primary" disabled={busy} type="submit">{busy ? "Please wait…" : mode === "signup" ? "Register" : mode === "reset" ? "Send reset email" : "Continue with email"}</button>
      </form><p className="muted">Your sign-in lasts for this browser session. Passwords are handled by Firebase Authentication and are never stored in Firestore.</p>
    </>}
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
  </section>;
}
