import {beforeEach, expect, it, vi} from "vitest";
const mocks=vi.hoisted(()=>({generate:vi.fn(), getAI:vi.fn(), getModel:vi.fn(), signedIn:true}));
vi.mock("./firebase",()=>({app:{name:"atmoai"},appCheck:{},authReady:Promise.resolve(),auth:{get currentUser(){return mocks.signedIn?{uid:"guest-1"}:null;}}}));
vi.mock("./image",()=>({prepareAIImage:vi.fn().mockResolvedValue({type:"inlineData",inlineData:{mimeType:"image/jpeg",data:"pixels-only"}})}));
vi.mock("firebase/ai",()=>({getAI:mocks.getAI,getGenerativeModel:mocks.getModel,GoogleAIBackend:class {},Schema:{object:(v:unknown)=>v,boolean:()=>({type:"boolean"}),string:()=>({type:"string"})}}));
import {describeSkyWithAI,parseAIObservation} from "./ai";
beforeEach(()=>{
 mocks.signedIn=true;mocks.generate.mockReset();mocks.getAI.mockReturnValue({name:"ai"});
 mocks.getModel.mockReturnValue({generateContent:mocks.generate});
 mocks.generate.mockResolvedValue({response:{text:()=>JSON.stringify({skyVisible:true,observation:"White clouds are visible against a blue sky."})}});
});
it("sends actual image pixels through the Firebase AI Logic SDK with limited-use App Check tokens",async()=>{
 const controller=new AbortController();
 const result=await describeSkyWithAI(new File(["photo"],"sky.jpg",{type:"image/jpeg"}),controller.signal);
 expect(mocks.getAI).toHaveBeenCalledWith({name:"atmoai"},expect.objectContaining({useLimitedUseAppCheckTokens:true}));
 expect(mocks.getModel).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({model:"gemini-3.5-flash-lite"}));
 expect(mocks.generate).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({inlineData:{mimeType:"image/jpeg",data:"pixels-only"}})]),{signal:controller.signal});
 expect(result.observation).toContain("White clouds");
});
it("does not call Gemini without sign-in",async()=>{
 mocks.signedIn=false;
 await expect(describeSkyWithAI(new File(["photo"],"sky.jpg",{type:"image/jpeg"}))).rejects.toThrow("Continue as guest");
 expect(mocks.generate).not.toHaveBeenCalled();
});
it("does not present blocked or empty responses as successful descriptions",async()=>{
 mocks.generate.mockResolvedValueOnce({response:{text:()=>""}});
 await expect(describeSkyWithAI(new File(["photo"],"sky.jpg",{type:"image/jpeg"}))).rejects.toThrow();
});
it.each(['{}','{"skyVisible":true,"observation":"<script>bad</script>"}','{"skyVisible":true,"observation":"```code```"}'])("rejects invalid or code-like output: %s",text=>{
 expect(()=>parseAIObservation(text)).toThrow();
});
it("does not replace a no-sky response with a numerical claim",()=>{
 const result=parseAIObservation(JSON.stringify({skyVisible:false,observation:"No outdoor sky is visible. Try a daylight sky photo."}));
 expect(result.skyVisible).toBe(false);
});
