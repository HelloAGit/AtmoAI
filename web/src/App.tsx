import { useState, type FormEvent } from "react";

const apiUrl = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:8080" : "")).replace(/\/+$/, "");

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [timestamp, setTimestamp] = useState("");
  const [report, setReport] = useState<unknown>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setReport(null);
    if (!file || !apiUrl) {
      setError(!file ? "Choose an image to analyze." : "VITE_API_URL must be configured at build time.");
      return;
    }

    const form = new FormData();
    form.append("file", file);
    if (latitude) form.append("override_lat", latitude);
    if (longitude) form.append("override_lon", longitude);
    if (timestamp.trim()) form.append("override_timestamp_iso", timestamp.trim());
    setLoading(true);
    try {
      const response = await fetch(`${apiUrl}/analyze`, { method: "POST", body: form });
      if (!response.ok) throw new Error(`Analysis failed (HTTP ${response.status}).`);
      setReport(await response.json());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Analysis failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <h1>AtmoAI</h1>
      <p>Analyze atmospheric conditions in an outdoor image.</p>
      <form onSubmit={submit}>
        <label>Image <input type="file" accept="image/*" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
        <fieldset>
          <legend>Optional metadata overrides</legend>
          <label>Latitude <input type="number" step="any" min="-90" max="90" value={latitude} onChange={(event) => setLatitude(event.target.value)} /></label>
          <label>Longitude <input type="number" step="any" min="-180" max="180" value={longitude} onChange={(event) => setLongitude(event.target.value)} /></label>
          <label>UTC timestamp (ISO 8601) <input type="text" placeholder="2026-07-15T14:00:00Z" value={timestamp} onChange={(event) => setTimestamp(event.target.value)} /></label>
        </fieldset>
        <button type="submit" disabled={loading}>{loading ? "Analyzing…" : "Analyze image"}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {report !== null && <section><h2>Atmospheric report</h2><pre>{JSON.stringify(report, null, 2)}</pre></section>}
    </main>
  );
}
