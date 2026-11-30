import { analyzeImage } from "./analysis";
import { describeSkyWithAI, type AIObservation } from "./ai";
import { cloudCover } from "./observations";
export interface SkyReport {
  cloud_cover_pct: number | null;
  ai: AIObservation | null;
  aiNotice: string | null;
  estimateNotice: string | null;
}
export async function analyzeSkyPhoto(apiUrl: string, file: File, signal?: AbortSignal): Promise<SkyReport> {
  const [visual, ai] = await Promise.allSettled([
    analyzeImage(apiUrl,file,"","","",signal), describeSkyWithAI(file,signal),
  ]);
  signal?.throwIfAborted();
  if (visual.status === "rejected" && ai.status === "rejected")
    throw new Error("Photo analysis is unavailable right now. Please try again later.");
  const observation = ai.status === "fulfilled" ? ai.value : null;
  return {
    cloud_cover_pct: observation?.skyVisible === false ? null : visual.status === "fulfilled" ? cloudCover(visual.value) : null,
    ai: observation,
    aiNotice: ai.status === "rejected" ? "The AI description is unavailable right now. The estimate below uses image colors only." : null,
    estimateNotice: visual.status === "rejected" ? "The cloud-cover estimate is unavailable. The AI description is shown below." : null,
  };
}
