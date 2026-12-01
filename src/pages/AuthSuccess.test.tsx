import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// Launch checklist #11: Google sign-in finishes with a one-time code. A login token in the
// address (someone else's link, or an old bookmark) never signs anyone in.

const flow = vi.hoisted(() => ({ finish: vi.fn() }));
vi.mock("@/lib/api", () => ({ apiUrl: (path: string) => `https://api.example.test${path}` }));
vi.mock("@/lib/googleSignIn", () => ({ finishGoogleSignIn: flow.finish }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import AuthSuccess from "./AuthSuccess";

const fetchMock = vi.fn();
const assign = vi.fn();

function mount(address: string) {
  window.history.replaceState({}, "", address);
  render(
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path="/auth/success" element={<AuthSuccess />} />
        <Route path="/login" element={<p>login page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  flow.finish.mockReset();
  localStorage.clear();
  vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, set href(value: string) { assign(value); } } as Location);
  assign.mockReset();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("a token in the address is ignored", async () => {
  mount("/auth/success?token=eyJhbGciOiJIUzI1NiJ9.attacker.sig");
  await screen.findByText("login page");
  expect(localStorage.getItem("resqnow_user_token")).toBeNull();
  expect(flow.finish).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("a one-time code is swapped, checked, then saved; the code leaves the address first", async () => {
  flow.finish.mockImplementation(async () => {
    expect(new URL(document.URL).search).toBe("");
    return "session-token";
  });
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ user: { id: "u-1", full_name: "Priya" } }), { status: 200 }));
  mount("/auth/success?code=one-time-code-from-google");

  await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
  expect(flow.finish).toHaveBeenCalledWith("one-time-code-from-google");
  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer session-token");
  expect(localStorage.getItem("resqnow_user_token")).toBe("session-token");
});

it("a refused code signs no one in", async () => {
  flow.finish.mockRejectedValue(new Error("This Google sign-in was not started on this device. Please try again."));
  mount("/auth/success?code=someone-elses-code-12345");
  await screen.findByText("login page");
  expect(localStorage.getItem("resqnow_user_token")).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("the login page never takes a token from the address", async () => {
  const { default: loginSource } = await import("./Login.tsx?raw");
  expect(loginSource).not.toMatch(/searchParams\.get\(["']token["']\)/);
  expect(loginSource).not.toMatch(/searchParams\.get\(["']user["']\)/);
});
