// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";

const mock = vi.hoisted(() => ({user: {uid:"alice",email:"person@example.test",getIdToken:vi.fn().mockResolvedValue("firebase-id-token")}, signedIn:true}));
vi.mock("./firebase", () => ({ auth: {get currentUser() {return mock.signedIn ? mock.user : null;}}, db: {}, authReady: Promise.resolve() }));
vi.mock("firebase/auth", () => ({
  onAuthStateChanged: (_auth: unknown, callback: (user: unknown) => void) => { callback(mock.signedIn ? mock.user : null); return () => {}; },
  createUserWithEmailAndPassword: vi.fn(), signInWithEmailAndPassword: vi.fn(),
  sendPasswordResetEmail: vi.fn(), signOut: vi.fn(),
}));
vi.mock("firebase/firestore",()=>({collection:vi.fn(),limit:vi.fn(),orderBy:vi.fn(),query:vi.fn(),onSnapshot:(_query:unknown,callback:(snapshot:{docs:never[]})=>void)=>{callback({docs:[]});return ()=>{};}}));
beforeEach(()=>{mock.signedIn=true;mock.user.getIdToken.mockReset().mockResolvedValue("firebase-id-token");});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("uploads an image and optional metadata, then displays the report", async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ mode: "VISION_ONLY" }),
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<App />);
  const image = new File(["image"], "sky.jpg", { type: "image/jpeg" });
  fireEvent.change(screen.getByLabelText("Image"), { target: { files: [image] } });
  fireEvent.change(screen.getByLabelText("Latitude"), { target: { value: "12.5" } });
  fireEvent.change(screen.getByLabelText("Longitude"), { target: { value: "20.5" } });
  fireEvent.submit(screen.getByRole("button", { name: "Analyze image" }).closest("form")!);
  await screen.findByText(/VISION_ONLY/);
  expect(fetchMock).toHaveBeenCalledOnce();
  const [url, options] = fetchMock.mock.calls[0];
  const baseUrl = (import.meta.env.VITE_API_URL || "http://localhost:8080").replace(/\/+$/, "");
  expect(url).toBe(`${baseUrl}/analyze`);
  expect(options.body.get("file")).toBe(image);
  expect(options.body.get("override_lat")).toBe("12.5");
  expect(options.headers.Authorization).toBe("Bearer firebase-id-token");
});

it("requires sign-in before enabling image analysis",()=>{
  mock.signedIn=false;render(<App/>);
  expect(screen.getByRole("button",{name:"Analyze image"}).hasAttribute("disabled")).toBe(true);
});

it("shows API failures instead of a report", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => {throw new SyntaxError("HTML error page");} }));
  render(<App />);
  fireEvent.change(screen.getByLabelText("Image"), {
    target: { files: [new File(["image"], "sky.jpg", { type: "image/jpeg" })] },
  });
  fireEvent.submit(screen.getByRole("button", { name: "Analyze image" }).closest("form")!);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("HTTP 500"));
  expect(screen.queryByText("Atmospheric report")).toBeNull();
});
