// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";

vi.mock("./firebase", () => ({ auth: {}, db: {}, authReady: Promise.resolve() }));
vi.mock("firebase/auth", () => ({
  onAuthStateChanged: (_auth: unknown, callback: (user: null) => void) => { callback(null); return () => {}; },
  createUserWithEmailAndPassword: vi.fn(), signInWithEmailAndPassword: vi.fn(),
  sendPasswordResetEmail: vi.fn(), signOut: vi.fn(),
}));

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
  fireEvent.submit(screen.getByRole("button", { name: "Analyze image" }).closest("form")!);
  await screen.findByText(/VISION_ONLY/);
  expect(fetchMock).toHaveBeenCalledOnce();
  const [url, options] = fetchMock.mock.calls[0];
  const baseUrl = (import.meta.env.VITE_API_URL || "http://localhost:8080").replace(/\/+$/, "");
  expect(url).toBe(`${baseUrl}/analyze`);
  expect(options.body.get("file")).toBe(image);
  expect(options.body.get("override_lat")).toBe("12.5");
});

it("shows API failures instead of a report", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
  render(<App />);
  fireEvent.change(screen.getByLabelText("Image"), {
    target: { files: [new File(["image"], "sky.jpg", { type: "image/jpeg" })] },
  });
  fireEvent.submit(screen.getByRole("button", { name: "Analyze image" }).closest("form")!);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("HTTP 500"));
  expect(screen.queryByText("Atmospheric report")).toBeNull();
});
