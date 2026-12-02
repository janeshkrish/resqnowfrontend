import { afterEach, beforeEach, expect, it, vi } from "vitest";

// Launch checklist #11 + #13: Google sign-in keeps a secret on this device and only that
// secret can swap the one-time code from the address for a login token.

const native = vi.hoisted(() => ({ value: false }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => native.value } }));
vi.mock("@/lib/api", () => ({ apiUrl: (path: string) => `https://api.example.test${path}` }));

import { finishGoogleSignIn, startGoogleSignIn } from "./googleSignIn";

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

async function sha256Base64url(text: string) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...digest)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  localStorage.clear();
  native.value = false;
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it("the website asks for the Google link with only the hash of a secret it keeps", async () => {
  fetchMock.mockResolvedValue(json({ url: "https://accounts.google.test/auth" }));
  expect(await startGoogleSignIn()).toBe("https://accounts.google.test/auth");

  const asked = new URL(fetchMock.mock.calls[0][0]);
  expect(asked.pathname).toBe("/api/auth/google/url");
  expect(asked.searchParams.get("platform")).toBeNull();
  const { verifier } = JSON.parse(localStorage.getItem("resqnow_google_signin") || "{}");
  expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(asked.searchParams.get("challenge")).toBe(await sha256Base64url(verifier));
  expect(asked.toString()).not.toContain(verifier);
});

it("the app says it is the app, so Google returns to resqnow://", async () => {
  native.value = true;
  fetchMock.mockResolvedValue(json({ url: "https://accounts.google.test/auth" }));
  await startGoogleSignIn();
  expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get("platform")).toBe("capacitor");
});

it("finishing sends the code with this device's secret, once", async () => {
  fetchMock.mockResolvedValueOnce(json({ url: "https://accounts.google.test/auth" }));
  await startGoogleSignIn();
  const { verifier } = JSON.parse(localStorage.getItem("resqnow_google_signin") || "{}");

  fetchMock.mockResolvedValueOnce(json({ token: "session-token" }));
  expect(await finishGoogleSignIn("one-time-code")).toBe("session-token");
  const [url, options] = fetchMock.mock.calls[1];
  expect(url).toBe("https://api.example.test/api/auth/google/exchange");
  expect(options.method).toBe("POST");
  expect(JSON.parse(options.body)).toEqual({ code: "one-time-code", verifier });

  // The secret is used up: a second try (or someone else's link) is refused here.
  await expect(finishGoogleSignIn("one-time-code")).rejects.toThrow(/not started on this device/);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("a link opened on a device that never started a sign-in does nothing", async () => {
  await expect(finishGoogleSignIn("someone-elses-code")).rejects.toThrow(/not started on this device/);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("a secret older than 10 minutes is not used", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  fetchMock.mockResolvedValueOnce(json({ url: "https://accounts.google.test/auth" }));
  await startGoogleSignIn();
  vi.setSystemTime(Date.now() + 10 * 60 * 1000 + 1);
  await expect(finishGoogleSignIn("late-code")).rejects.toThrow(/not started on this device/);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("a refused exchange shows the server's message", async () => {
  fetchMock.mockResolvedValueOnce(json({ url: "https://accounts.google.test/auth" }));
  await startGoogleSignIn();
  fetchMock.mockResolvedValueOnce(json({ error: "This Google sign-in has expired. Please try again." }, 400));
  await expect(finishGoogleSignIn("old-code")).rejects.toThrow("This Google sign-in has expired. Please try again.");
});
