import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { apiFetch } from "@/lib/api";
import { deleteFcmToken } from "@/lib/firebase";

// This device's push registration (launch checklist #15, QA-012).
//
// Every registration remembers its token and whose it is (customer or technician).
// Signing out then, before the sign-in is cleared:
//   1. asks the server to forget the token (owner-checked; never waits more than a few seconds);
//   2. deletes the token on the device itself (app: PushNotifications.unregister, browser:
//      Firebase deleteToken), so notifications stop even if the server call failed or the
//      phone is offline.
// Only the owner's own sign-out does this, so a customer signing out never switches off a
// technician's job alerts on a shared phone. The next sign-in registers a fresh token.

const KEY = "resqnow_push_device";
export type PushOwner = "user" | "technician";
type Stored = { token: string; owner: PushOwner };

function read(): Stored | null {
  let raw: string | null;
  try { raw = localStorage.getItem(KEY); } catch { return null; }
  if (raw == null) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.token === "string" && parsed.token && (parsed.owner === "user" || parsed.owner === "technician")) {
      return parsed as Stored;
    }
  } catch {
    // Unreadable: drop it below.
  }
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
  return null;
}

/** This phone's registered push token, if it belongs to this owner. */
export function rememberedPushToken(owner: PushOwner): string | null {
  const stored = read();
  return stored && stored.owner === owner ? stored.token : null;
}

/** Call after a token was registered with the server for this owner. */
export function rememberPushToken(token: string, owner: PushOwner) {
  if (!token) return;
  try { localStorage.setItem(KEY, JSON.stringify({ token, owner })); } catch { /* private mode */ }
}

/** Call on sign-out, while the owner is still signed in. Never throws. */
export async function forgetPushDevice(owner: PushOwner, { timeoutMs = 3000 } = {}) {
  const stored = read();
  if (!stored || stored.owner !== owner) return;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      apiFetch("/api/notifications/unregister-token", {
        method: "POST",
        technician: owner === "technician",
        body: JSON.stringify({ token: stored.token }),
      }),
      new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs); }),
    ]);
  } catch {
    // Offline or refused: the device-side delete below still stops the notifications.
  } finally {
    if (timer) clearTimeout(timer);
  }

  try {
    if (Capacitor.isNativePlatform()) await PushNotifications.unregister();
    else await deleteFcmToken();
  } catch {
    // Nothing more can be done on this device.
  }
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}
