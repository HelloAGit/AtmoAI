import { expect,it,vi } from "vitest";
vi.mock("./firebase",()=>({db:{}}));
import { summarize } from "./observations";
it("allowlists summary fields and excludes photo, GPS and metadata",()=>{
  const result=summarize("alice","  My sky  ",{metadata:{latitude:52,longitude:1,timestamp_utc:"private"},photo:"private",dynamics:{cloud_cover_pct:24},thermodynamics:{ambient_temp_c:12},solar:{dominant_scattering:"Rayleigh"}});
  expect(result).toEqual({ownerUid:"alice",title:"My sky",cloudCoverPct:25,temperatureC:null,scattering:"Not assessed"});
});
it("preserves missing values as null and bounds untrusted values",()=>{
  const result=summarize("alice","x".repeat(200),{dynamics:{cloud_cover_pct:NaN},thermodynamics:{ambient_temp_c:200},solar:{dominant_scattering:"x".repeat(500)}});
  expect(result.cloudCoverPct).toBeNull();expect(result.temperatureC).toBeNull();expect(result.title.length).toBe(120);expect(result.scattering).toBe("Not assessed");
});
