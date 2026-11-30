import { useEffect, useRef, useState, type FormEvent } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { auth, db } from "./firebase";
import Account from "./Account";
import { deleteSummary, saveSummary, type SavedSummary } from "./observations";
import { analyzeImage } from "./analysis";

const apiUrl = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:8080" : "https://atmosai-801145508086.europe-west1.run.app")).replace(/\/+$/, "");

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [timestamp, setTimestamp] = useState("");
  const [report, setReport] = useState<unknown>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [history, setHistory] = useState<SavedSummary[]>([]);
  const [historyError, setHistoryError] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const upload = useRef<AbortController | null>(null);
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, value => { upload.current?.abort();setLoading(false);setUser(value); setReport(null); setError(""); setNotice(""); setAuthLoading(false); });
    return () => {unsubscribe();upload.current?.abort();};
  }, []);
  useEffect(() => {
    setHistory([]); setHistoryError(""); setHistoryLoading(false);
    if (!user) return;
    setHistoryLoading(true);
    return onSnapshot(query(collection(db,"users",user.uid,"observations"),orderBy("createdAt","desc"),limit(50)), snapshot => {
      setHistory(snapshot.docs.map(d => ({...d.data(),id:d.id}) as SavedSummary)); setHistoryLoading(false);
    }, () => { setHistory([]);setHistoryLoading(false);setHistoryError("Saved observations could not be loaded. Check your connection and Firestore access."); });
  }, [user]);
  async function persist() {
    if (!user || !report) return;
    setSaving(true);setError("");setNotice("");
    try { await saveSummary(user.uid,title,report);setNotice("Summary saved to your private Firestore history."); }
    catch { setError("Could not save this summary. Check your connection and try again."); }
    finally { setSaving(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setReport(null);
    if (!file || !apiUrl) {
      setError(!file ? "Choose an image to analyze." : "VITE_API_URL must be configured at build time.");
      return;
    }

    upload.current?.abort();
    const controller = new AbortController();upload.current = controller;
    const timeout = setTimeout(() => controller.abort(new DOMException("Analysis timed out. Please try again.","TimeoutError")),90_000);
    setLoading(true);
    try {
      const result = await analyzeImage(apiUrl,file,latitude,longitude,timestamp,controller.signal);
      if (!controller.signal.aborted) setReport(result);
    } catch (reason) {
      if (!controller.signal.aborted || controller.signal.reason?.name === "TimeoutError")
        setError(reason instanceof Error ? reason.message : "Analysis failed.");
    } finally {
      clearTimeout(timeout);
      if (upload.current === controller) {upload.current=null;setLoading(false);}
    }
  }

  return (
    <main>
      <h1>AtmoAI</h1>
      <p>Analyze atmospheric conditions in an outdoor image. Save selected summaries to your private Firebase account.</p>
      {authLoading ? <p role="status">Checking your sign-in…</p> : <Account user={user} onSignedOut={() => {setHistory([]);setReport(null);setNotice("");}}/>}
      <section className="card"><h2>Analyze a sky photograph</h2><p>The photograph and embedded metadata are sent to the Python backend when you submit. Firebase stores a summary only when you choose Save.</p>
      <form onSubmit={submit}>
        <label>Image <input type="file" accept="image/jpeg,image/png" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
        <fieldset>
          <legend>Optional metadata overrides</legend>
          <label>Latitude <input type="number" step="any" min="-90" max="90" value={latitude} onChange={(event) => setLatitude(event.target.value)} /></label>
          <label>Longitude <input type="number" step="any" min="-180" max="180" value={longitude} onChange={(event) => setLongitude(event.target.value)} /></label>
          <label>UTC timestamp (ISO 8601) <input type="text" placeholder="2026-07-15T14:00:00Z" value={timestamp} onChange={(event) => setTimestamp(event.target.value)} /></label>
        </fieldset>
        {!user && <p>Sign in above to analyze a photograph.</p>}
        <button type="submit" disabled={loading || !user || authLoading}>{loading ? "Analyzing…" : "Analyze image"}</button>
      </form></section>
      {error && <p role="alert">{error}</p>}
      {report !== null && <section className="card"><h2>Atmospheric report</h2><p>Image-based estimates are uncalibrated. Do not use photo-derived turbulence or visibility labels for safety decisions.</p><pre>{JSON.stringify(report, null, 2)}</pre>
      {user ? <><label>Observation title<input maxLength={120} value={title} onChange={e => setTitle(e.target.value)} placeholder="Morning sky"/></label><p>Saving uploads cloud cover, temperature, scattering, title and save time. The original photo, GPS and capture timestamp are excluded.</p><button disabled={saving} onClick={persist}>{saving ? "Saving…" : "Save summary to Firestore"}</button></> : <p>Sign in to save a summary.</p>}</section>}
      {notice && <p role="status">{notice}</p>}
      {user && <section className="card"><h2>Your saved observations</h2>{historyLoading && <p role="status">Loading history…</p>}{historyError && <p role="alert">{historyError}</p>}{!historyLoading && !history.length && !historyError && <p>No saved observations yet.</p>}
      <ul className="history">{history.map(item => <li key={item.id}><h3>{item.title}</h3><p>{item.createdAt?.toDate().toLocaleString() || "Saving timestamp…"}</p><p>Cloud cover: {item.cloudCoverPct == null ? "Unavailable" : `${item.cloudCoverPct}%`} · Temperature: {item.temperatureC == null ? "Unavailable" : `${item.temperatureC} °C`}</p><p>{item.scattering}</p><button disabled={saving} onClick={async () => {setSaving(true);setError("");try { await deleteSummary(user.uid,item.id); } catch {setError("Could not delete this observation.");} finally {setSaving(false);} }}>Delete summary</button></li>)}</ul></section>}
    </main>
  );
}
