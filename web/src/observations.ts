import { addDoc, collection, deleteDoc, doc, serverTimestamp, type Timestamp } from "firebase/firestore";
import { db } from "./firebase";
export interface Summary { ownerUid: string; title: string; cloudCoverPct: number | null; temperatureC: number | null; scattering: string }
export interface SavedSummary extends Summary { id: string; createdAt: Timestamp | null }
function map(value: unknown): Record<string, unknown> { return value !== null && typeof value === "object" ? value as Record<string, unknown> : {}; }
function finiteInRange(value: unknown, min: number, max: number): number | null { return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null; }
export function summarize(uid: string, title: string, report: unknown): Summary {
  const data = map(report); const solar = map(data.solar);
  // Allowlist deliberately excludes original photo, GPS, capture time and raw report.
  return { ownerUid: uid, title: title.trim().slice(0,120) || "Untitled observation", cloudCoverPct: finiteInRange(map(data.dynamics).cloud_cover_pct,0,100), temperatureC: finiteInRange(map(data.thermodynamics).ambient_temp_c,-100,70), scattering: typeof solar.dominant_scattering === "string" ? solar.dominant_scattering.slice(0,240) : "Unavailable" };
}
export async function saveSummary(uid: string, title: string, report: unknown) {
  return addDoc(collection(db,"users",uid,"observations"), { ...summarize(uid,title,report), createdAt: serverTimestamp() });
}
export async function deleteSummary(uid: string, id: string) { await deleteDoc(doc(db,"users",uid,"observations",id)); }
