import { afterEach, expect, it, vi } from "vitest";
const state=vi.hoisted(()=>({user:{uid:"alice",getIdToken:vi.fn()},signedIn:true}));
vi.mock("./firebase",()=>({auth:{get currentUser(){return state.signedIn?state.user:null;}},authReady:Promise.resolve()}));
import { analyzeImage } from "./analysis";
const file=()=>new File(["synthetic image"],"sky.jpg",{type:"image/jpeg"});
afterEach(()=>{vi.unstubAllGlobals();state.signedIn=true;state.user.getIdToken.mockReset();});
it("does not upload without a signed-in user",async()=>{
  state.signedIn=false;const fetchMock=vi.fn();vi.stubGlobal("fetch",fetchMock);
  await expect(analyzeImage("https://api.test",file(),"","","")).rejects.toThrow("Sign in");
  expect(fetchMock).not.toHaveBeenCalled();
});
it("refreshes an expired token once and retries",async()=>{
  state.user.getIdToken.mockResolvedValueOnce("old").mockResolvedValueOnce("fresh");
  const fetchMock=vi.fn().mockResolvedValueOnce({status:401,ok:false}).mockResolvedValueOnce({status:200,ok:true,json:async()=>({mode:"VISION_ONLY"})});vi.stubGlobal("fetch",fetchMock);
  await analyzeImage("https://api.test",file(),"","","");
  expect(state.user.getIdToken.mock.calls).toEqual([[false],[true]]);
  expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer fresh");
});
it("does not retry indefinitely on invalid sign-in",async()=>{
  state.user.getIdToken.mockResolvedValue("bad");const fetchMock=vi.fn().mockResolvedValue({status:401,ok:false,json:async()=>({detail:"Sign in again."})});vi.stubGlobal("fetch",fetchMock);
  await expect(analyzeImage("https://api.test",file(),"","","")).rejects.toThrow("Sign in again");expect(fetchMock).toHaveBeenCalledTimes(2);
});
it("explains a network/CORS failure",async()=>{
  state.user.getIdToken.mockResolvedValue("valid");vi.stubGlobal("fetch",vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
  await expect(analyzeImage("https://api.test",file(),"","","")).rejects.toThrow("Cannot reach the analysis service");
});
it("rejects missing coordinate pairs and unsupported file formats before uploading",async()=>{
  const fetchMock=vi.fn();vi.stubGlobal("fetch",fetchMock);
  await expect(analyzeImage("https://api.test",file(),"12","","")).rejects.toThrow("both coordinates");
  await expect(analyzeImage("https://api.test",new File(["x"],"x.gif",{type:"image/gif"}),"","","")).rejects.toThrow("JPEG or PNG");expect(fetchMock).not.toHaveBeenCalled();
});
