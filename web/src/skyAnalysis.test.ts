import {beforeEach,expect,it,vi} from "vitest";
vi.mock("./firebase",()=>({db:{}}));
vi.mock("./analysis",()=>({analyzeImage:vi.fn()}));
vi.mock("./ai",()=>({describeSkyWithAI:vi.fn()}));
import {analyzeImage} from "./analysis";
import {describeSkyWithAI} from "./ai";
import {analyzeSkyPhoto} from "./skyAnalysis";
const file=()=>new File(["photo"],"sky.jpg",{type:"image/jpeg"});
beforeEach(()=>{
 vi.mocked(analyzeImage).mockReset().mockResolvedValue({cloud_cover_pct:75});
 vi.mocked(describeSkyWithAI).mockReset().mockResolvedValue({skyVisible:true,observation:"White clouds are visible.",model:"gemini-3.5-flash-lite"});
});
it("includes a real AI result separately from the color-based estimate",async()=>{
 const report=await analyzeSkyPhoto("https://api.test",file());
 expect(report.cloud_cover_pct).toBe(75);expect(report.ai?.observation).toBe("White clouds are visible.");expect(report.aiNotice).toBeNull();
});
it("labels AI failure without claiming AI success",async()=>{
 vi.mocked(describeSkyWithAI).mockRejectedValue(new Error("Quota exceeded"));
 const report=await analyzeSkyPhoto("https://api.test",file());
 expect(report.ai).toBeNull();expect(report.aiNotice).toContain("AI description is unavailable");expect(report.cloud_cover_pct).toBe(75);
});
it("shows AI observations even when the Cloud Run estimate fails",async()=>{
 vi.mocked(analyzeImage).mockRejectedValue(new Error("Cloud Run unavailable"));
 const report=await analyzeSkyPhoto("https://api.test",file());
 expect(report.ai?.observation).toContain("White clouds");expect(report.cloud_cover_pct).toBeNull();expect(report.estimateNotice).toContain("unavailable");
});
it("suppresses a misleading estimate when AI cannot recognize sky",async()=>{
 vi.mocked(describeSkyWithAI).mockResolvedValue({skyVisible:false,observation:"This image shows a white ceiling.",model:"gemini-3.5-flash-lite"});
 const report=await analyzeSkyPhoto("https://api.test",file());expect(report.cloud_cover_pct).toBeNull();
});
it("rejects when neither service can analyze the photo",async()=>{
 vi.mocked(describeSkyWithAI).mockRejectedValue(new Error("AI unavailable"));
 vi.mocked(analyzeImage).mockRejectedValue(new Error("Cloud Run unavailable"));
 await expect(analyzeSkyPhoto("https://api.test",file())).rejects.toThrow("Photo analysis is unavailable");
});
it("does not return a late result after cancellation",async()=>{
 const controller=new AbortController();controller.abort();
 await expect(analyzeSkyPhoto("https://api.test",file(),controller.signal)).rejects.toThrow();
});
