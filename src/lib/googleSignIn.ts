import { Capacitor } from "@capacitor/core";
import { apiUrl } from "@/lib/api";

// Google sign-in without a login token in the address (launch checklist #11 and #13).
//
// Starting: this device makes a random secret, keeps it here, and sends the server only
// its SHA-256 hash. Finishing: Google's trip ends with a one-time code in the address, and
// only this device's secret can swap that code for a login token. A link someone sends
// you, or another app that catches the resqnow:// address, has the code but not the
// secret, so it signs no one in.

const KEY = "resqnow_google_signin";
const MAX_AGE_MS = 10 * 60 * 1000; // matches the server's state lifetime

function base64url(bytes: Uint8Array) {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function challengeFor(verifier: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

function takeVerifier(): string | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
    localStorage.removeItem(KEY); // one try per sign-in, whatever happens next
  } catch {
    return null;
  }
  try {
    const saved = JSON.parse(raw || "null");
    if (saved && typeof saved.verifier === "string" && typeof saved.at === "number" && Date.now() - saved.at < MAX_AGE_MS) {
      return saved.verifier;
    }
  } catch {
    // unreadable: treat as missing
  }
  return null;
}

/** Returns the Google link to open. Throws if the server refuses. */
export async function startGoogleSignIn(): Promise<string> {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = await challengeFor(verifier);
  localStorage.setItem(KEY, JSON.stringify({ verifier, at: Date.now() }));

  const query = new URLSearchParams({ challenge });
  if (Capacitor.isNativePlatform()) query.set("platform", "capacitor");
  const response = await fetch(apiUrl(`/api/auth/google/url?${query}`));
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.url) throw new Error(data.error || "Failed to start Google sign-in.");
  return data.url;
}

/** Swaps the one-time code from the address for a login token, using this device's secret. */
export async function finishGoogleSignIn(code: string): Promise<string> {
  const verifier = takeVerifier();
  if (!verifier) throw new Error("This Google sign-in was not started on this device. Please try again.");
  const response = await fetch(apiUrl("/api/auth/google/exchange"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, verifier }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.token !== "string" || !data.token) {
    throw new Error(data.error || "Google sign-in failed. Please try again.");
  }
  return data.token;
}
