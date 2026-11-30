import { auth, authReady } from "./firebase";

export async function analyzeImage(apiUrl: string, file: File, latitude: string, longitude: string,
  timestamp: string, signal?: AbortSignal): Promise<unknown> {
  await authReady;
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in before analyzing an image.");
  if (!["image/jpeg", "image/png"].includes(file.type) || !file.size || file.size > 8 * 1024 * 1024)
    throw new Error("Choose a JPEG or PNG image up to 8 MB.");
  if (Boolean(latitude.trim()) !== Boolean(longitude.trim())) throw new Error("Provide both coordinates or neither.");
  if (latitude.trim() && (!Number.isFinite(Number(latitude)) || Math.abs(Number(latitude)) > 90)) throw new Error("Latitude must be between −90 and 90.");
  if (longitude.trim() && (!Number.isFinite(Number(longitude)) || Math.abs(Number(longitude)) > 180)) throw new Error("Longitude must be between −180 and 180.");
  if (timestamp.trim() && (!/(Z|[+-]\d{2}:\d{2})$/.test(timestamp.trim()) || !Number.isFinite(Date.parse(timestamp))))
    throw new Error("Use an ISO capture timestamp with an explicit timezone.");
  const form = new FormData(); form.set("file", file);
  if (latitude.trim()) { form.set("override_lat",latitude.trim());form.set("override_lon",longitude.trim()); }
  if (timestamp.trim()) form.set("override_timestamp_iso",timestamp.trim());
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await user.getIdToken(attempt === 1);
    signal?.throwIfAborted();
    if (auth.currentUser?.uid !== user.uid) throw new Error("Your account changed. Please submit again.");
    let response: Response;
    try {
      response = await fetch(`${apiUrl}/analyze`, {method:"POST",headers:{Authorization:`Bearer ${token}`},body:form,signal});
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new Error("Cannot reach the analysis service. Your account and saved history are still available. Please try again later.");
    }
    if (response.status === 401 && attempt === 0) continue;
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const fallback = response.status === 403 ? "Analysis access was denied. The service's access settings may need updating." : `Analysis failed (HTTP ${response.status}).`;
      throw new Error(typeof body?.detail === "string" ? body.detail : fallback);
    }
    if (auth.currentUser?.uid !== user.uid) throw new Error("Your account changed. Please submit again.");
    return response.json();
  }
  throw new Error("Your sign-in expired. Sign in again.");
}
