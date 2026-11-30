import { addDoc, collection, deleteDoc, doc, serverTimestamp, type Timestamp } from "firebase/firestore";
import { db } from "./firebase";
export interface Summary { ownerUid: string; title: string; cloudCoverPct: number | null; temperatureC: number | null; scattering: string }
export interface SavedSummary extends Summary { id: string; createdAt: Timestamp | null }
function map(value: unknown): Record<string, unknown> { return value !== null && typeof value === "object" ? value as Record<string, unknown> : {}; }
function finiteInRange(value: unknown, min: number, max: number): number | null { return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null; }
export function cloudCover(report: unknown): number | null {
  const data = map(report);
  // Older API revisions can still supply cloud cover while deployment completes.
  const raw = "cloud_cover_pct" in data ? data.cloud_cover_pct : map(data.dynamics).cloud_cover_pct;
  const value = finiteInRange(raw,0,100);
  return value === null ? null : Math.round(value / 5) * 5;
}
export function describePhoto(report: unknown): string {
  const cover = cloudCover(report);
  if (cover === null) return "There is not enough recognizable sky in this photo to estimate cloud cover. Try a daylight photo showing more sky.";
  if (cover === 0) return "Very little cloud was detected in the visible sky in this photo.";
  if (cover === 100) return "Clouds appear to cover almost all of the visible sky in this photo.";
  return `Clouds appear to cover roughly ${cover}% of the visible sky in this photo.`;
}
export function summarize(uid: string, title: string, report: unknown): Summary {
  // Keep the existing Firestore schema; unsupported measurements stay empty.
  return {ownerUid:uid,title:title.trim().slice(0,120) || "Untitled observation",cloudCoverPct:cloudCover(report),temperatureC:null,scattering:"Not assessed"};
}
export async function saveSummary(uid: string, title: string, report: unknown) {
  return addDoc(collection(db,"users",uid,"observations"), { ...summarize(uid,title,report), createdAt: serverTimestamp() });
}
export async function deleteSummary(uid: string, id: string) { await deleteDoc(doc(db,"users",uid,"observations",id)); }
