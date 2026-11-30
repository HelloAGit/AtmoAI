// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, signInAnonymously, signOut, type User } from "firebase/auth";
import Account from "./Account";
vi.mock("./firebase", () => ({ auth: {}, authReady: Promise.resolve() }));
vi.mock("firebase/auth", () => ({createUserWithEmailAndPassword:vi.fn(),sendPasswordResetEmail:vi.fn(),signInWithEmailAndPassword:vi.fn(),signOut:vi.fn(),signInAnonymously:vi.fn()}));
afterEach(() => { cleanup();vi.clearAllMocks(); });
function credentials() {
  fireEvent.change(screen.getByLabelText("Email"),{target:{value:"person@example.test"}});
  fireEvent.change(screen.getByLabelText("Password"),{target:{value:"a-long-test-password"}});
}
it("signs in using email/password",async () => {
  render(<Account user={null} onSignedOut={() => {}}/>);credentials();
  fireEvent.submit(screen.getByRole("form",{name:"Account"}));
  await waitFor(() => expect(signInWithEmailAndPassword).toHaveBeenCalledWith({},"person@example.test","a-long-test-password"));
});
it("checks confirmation before creating an account",async () => {
  render(<Account user={null} onSignedOut={() => {}}/>);
  fireEvent.click(screen.getByRole("button",{name:"Create account"}));credentials();
  fireEvent.submit(screen.getByRole("form",{name:"Account"}));
  expect(screen.getByRole("alert").textContent).toContain("Passwords do not match");
  expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Confirm password"),{target:{value:"a-long-test-password"}});
  fireEvent.submit(screen.getByRole("form",{name:"Account"}));
  await waitFor(() => expect(createUserWithEmailAndPassword).toHaveBeenCalledOnce());
});
it("offers a non-enumerating password reset",async () => {
  render(<Account user={null} onSignedOut={() => {}}/>);
  fireEvent.click(screen.getByRole("button",{name:"Reset password"}));
  fireEvent.change(screen.getByLabelText("Email"),{target:{value:"person@example.test"}});
  fireEvent.submit(screen.getByRole("form",{name:"Account"}));
  await screen.findByRole("status");expect(sendPasswordResetEmail).toHaveBeenCalledOnce();
});
it("clears displayed private data after sign-out",async () => {
  const cleared=vi.fn();render(<Account user={{email:"person@example.test"} as User} onSignedOut={cleared}/>);
  fireEvent.click(screen.getByRole("button",{name:"Sign out"}));
  await waitFor(() => expect(cleared).toHaveBeenCalledOnce());expect(signOut).toHaveBeenCalledOnce();
});
it("shows useful invalid credential errors",async () => {
  vi.mocked(signInWithEmailAndPassword).mockRejectedValueOnce({code:"auth/invalid-credential"});
  render(<Account user={null} onSignedOut={() => {}}/>);credentials();
  fireEvent.submit(screen.getByRole("form",{name:"Account"}));
  expect((await screen.findByRole("alert")).textContent).toContain("Check your email and password");
});

it("starts a separate anonymous guest session",async () => {
  render(<Account user={null} onSignedOut={() => {}}/>);
  fireEvent.click(screen.getByRole("button",{name:"Continue as guest"}));
  await waitFor(() => expect(signInAnonymously).toHaveBeenCalledWith({}));
});
it("explains guest-provider errors without falling back to shared credentials",async () => {
  vi.mocked(signInAnonymously).mockRejectedValueOnce({code:"auth/operation-not-allowed"});
  render(<Account user={null} onSignedOut={() => {}}/>);
  fireEvent.click(screen.getByRole("button",{name:"Continue as guest"}));
  expect((await screen.findByRole("alert")).textContent).toContain("not enabled");
});
