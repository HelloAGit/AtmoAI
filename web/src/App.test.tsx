// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";
vi.mock("./ai",()=>({describeSkyWithAI:vi.fn().mockResolvedValue({skyVisible:true,observation:"White clouds are visible against a blue sky.",model:"gemini-3.5-flash-lite"})}));

const mock = vi.hoisted(() => ({user: {uid:"alice",email:"person@example.test",get isAnonymous(){return mock.isAnonymous;},getIdToken:vi.fn().mockResolvedValue("firebase-id-token")}, signedIn:true,isAnonymous:false}));
vi.mock("./firebase", () => ({ auth: {get currentUser() {return mock.signedIn ? mock.user : null;}}, db: {}, authReady: Promise.resolve() }));
vi.mock("firebase/auth", () => ({
  onAuthStateChanged: (_auth: unknown, callback: (user: unknown) => void) => { callback(mock.signedIn ? mock.user : null); return () => {}; },
  createUserWithEmailAndPassword: vi.fn(), signInWithEmailAndPassword: vi.fn(),
  sendPasswordResetEmail: vi.fn(), signOut: vi.fn(), signInAnonymously:vi.fn(),
}));
vi.mock("firebase/firestore",()=>({collection:vi.fn(),limit:vi.fn(),orderBy:vi.fn(),query:vi.fn(),onSnapshot:(_query:unknown,callback:(snapshot:{docs:never[]})=>void)=>{callback({docs:[]});return ()=>{};}}));
beforeEach(()=>{mock.signedIn=true;mock.isAnonymous=false;mock.user.getIdToken.mockReset().mockResolvedValue("firebase-id-token");});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("uploads an image and displays only a minimal visual summary", async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({mode:"VISION_ONLY",cloud_cover_pct:73,thermodynamics:{visibility_estimate:"5-15 km"},dynamics:{turbulence_risk:"Moderate"}}),
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<App />);
  const image = new File(["image"], "sky.jpg", { type: "image/jpeg" });
  fireEvent.change(screen.getByLabelText("Image"), { target: { files: [image] } });
  fireEvent.submit(screen.getByRole("button", { name: "Analyze image" }).closest("form")!);
  await screen.findByText(/Clouds appear to cover roughly 75% of the visible sky/);
  expect(screen.queryByText(/5-15 km|Moderate|VISION_ONLY/)).toBeNull();
  expect(document.querySelector("pre, code")).toBeNull();
  expect(await screen.findByText("White clouds are visible against a blue sky.")).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledOnce();
  const [url, options] = fetchMock.mock.calls[0];
  const baseUrl = (import.meta.env.VITE_API_URL || "http://localhost:8080").replace(/\/+$/, "");
  expect(url).toBe(`${baseUrl}/analyze`);
  expect(options.body.get("file")).toBe(image);
  expect(options.body.has("override_lat")).toBe(false);
  expect(options.headers.Authorization).toBe("Bearer firebase-id-token");
});

it("requires sign-in before enabling image analysis",()=>{
  mock.signedIn=false;render(<App/>);
  expect(screen.getByRole("button",{name:"Analyze image"}).hasAttribute("disabled")).toBe(true);
});

it("keeps the AI description when the cloud-cover service fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => {throw new SyntaxError("HTML error page");} }));
  render(<App />);
  fireEvent.change(screen.getByLabelText("Image"), {
    target: { files: [new File(["image"], "sky.jpg", { type: "image/jpeg" })] },
  });
  fireEvent.submit(screen.getByRole("button", { name: "Analyze image" }).closest("form")!);
  await waitFor(() => expect(screen.getByText(/The cloud-cover estimate is unavailable/)).toBeTruthy());
  expect(screen.getByText("White clouds are visible against a blue sky.")).toBeTruthy();
});

it("lets guests analyze without showing private saved history",async () => {
  mock.isAnonymous=true;
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:true,json:async()=>({cloud_cover_pct:null})}));
  render(<App/>);
  expect(screen.queryByText("Your saved observations")).toBeNull();
  fireEvent.change(screen.getByLabelText("Image"),{target:{files:[new File(["image"],"sky.jpg",{type:"image/jpeg"})]}});
  fireEvent.submit(screen.getByRole("button",{name:"Analyze image"}).closest("form")!);
  await screen.findByText(/There is not enough recognizable sky/);
  expect(screen.queryByRole("button",{name:"Save summary"})).toBeNull();
});
