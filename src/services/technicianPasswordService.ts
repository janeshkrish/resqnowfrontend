import { apiFetch, apiUrl } from "@/lib/api";
import { rememberedPushToken } from "@/lib/pushDevice";
import type { Technician } from "@/types/technician";
import { mapTechnicianData, type ChooseNewPassword } from "@/services/technicianAuthService";

// Forgot password without SMS or email: the technician asks for a call, the office checks it is them and
// reads out a temporary password, and the technician then chooses their own. The server's rules are in
// resqnowbackend/services/technicianPasswordHelp.js.

export const MIN_PASSWORD_LENGTH = 8;
export type PasswordProblem = "short" | "long" | "same" | "easy" | "wrong_current" | "temporary_expired" | "session" | "wait" | "offline" | "failed";

const EASY = new Set([
  "password", "password1", "password123", "passw0rd", "12345678", "123456789", "1234567890", "87654321",
  "11111111", "00000000", "12341234", "11223344", "abcd1234", "abcdefgh", "qwertyui", "qwerty123", "iloveyou",
  "resqnow", "resqnow1", "resqnow123", "resqnow@123", "admin123", "welcome1", "welcome123", "india123",
]);

/** The same check the server makes, so the screen can say it before anything is sent. */
export function newPasswordProblem(password: string, current = ""): PasswordProblem | null {
  if (password.trim().length < MIN_PASSWORD_LENGTH) return "short";
  if (new TextEncoder().encode(password).length > 72) return "long";
  if (current && password === current) return "same";
  const plain = password.trim().toLowerCase();
  const steps = [...plain].slice(1).map((char, index) => char.charCodeAt(0) - plain.charCodeAt(index));
  if (EASY.has(plain) || new Set(plain).size === 1 || steps.every((step) => step === 1) || steps.every((step) => step === -1)) return "easy";
  return null;
}

const KNOWN = new Set<PasswordProblem>(["short", "long", "same", "easy", "wrong_current", "temporary_expired"]);

async function problemOf(res: Response): Promise<PasswordProblem> {
  const body = await res.json().catch(() => ({} as Record<string, unknown>));
  const status = String(body.status || "") as PasswordProblem;
  if (KNOWN.has(status)) return status;
  if (res.status === 401 || res.status === 403) return "session";
  if (res.status === 429) return "wait";
  return "failed";
}
const offlineOr = (error: unknown): PasswordProblem =>
  (error as { problem?: PasswordProblem } | null)?.problem ?? (error instanceof TypeError || navigator.onLine === false ? "offline" : "failed");
const fail = (problem: PasswordProblem) => Object.assign(new Error(problem), { problem });

/** Why saving or asking failed, for the page to say in the technician's language. */
export function passwordProblem(error: unknown): PasswordProblem {
  return offlineOr(error);
}

// ---- Asking for a call --------------------------------------------------------------------------

const ASKED_KEY = "resqnow_tech_password_help";
const ASKED_FOR_MS = 24 * 60 * 60 * 1000;

/** Remembered on this phone, so opening the page again shows the request is on its way. */
export function lastAsked(now = Date.now()): { digits: string; at: number } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(ASKED_KEY) || "null") as { digits?: unknown; at?: unknown } | null;
    if (!saved || typeof saved.digits !== "string" || typeof saved.at !== "number" || now - saved.at > ASKED_FOR_MS || saved.at > now) return null;
    return { digits: saved.digits, at: saved.at };
  } catch {
    return null;
  }
}
export function forgetAsked() {
  try { localStorage.removeItem(ASKED_KEY); } catch { /* storage unavailable */ }
}

export async function askForCall(digits: string, options?: { signal?: AbortSignal }) {
  let res: Response;
  try {
    res = await fetch(apiUrl("/api/technicians/password-help"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: digits }),
      signal: options?.signal,
    });
  } catch (error) {
    throw fail(offlineOr(error));
  }
  if (!res.ok) throw fail(await problemOf(res));
  try { localStorage.setItem(ASKED_KEY, JSON.stringify({ digits, at: Date.now() })); } catch { /* private mode */ }
}

// ---- Choosing a new password ----------------------------------------------------------------------

// Held in memory only: the temporary login and password never touch storage. A reload goes back to login.
let pending: ChooseNewPassword | null = null;
export const pendingChoice = {
  set(value: ChooseNewPassword) { pending = value; },
  get() { return pending; },
  clear() { pending = null; },
};

type Saved = { token: string; technician: Technician };

async function save(res: Response): Promise<Saved> {
  if (!res.ok) throw fail(await problemOf(res));
  const body = await res.json();
  if (!body?.token || !body?.technician) throw fail("failed");
  return { token: String(body.token), technician: mapTechnicianData(body.technician) };
}

/** After a temporary password: the only thing that login can do. */
export async function chooseNewPassword(newPassword: string, options?: { signal?: AbortSignal }): Promise<Saved> {
  const choice = pending;
  if (!choice) throw fail("session");
  try {
    const res = await fetch(apiUrl("/api/technicians/me/password"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${choice.token}` },
      body: JSON.stringify({ currentPassword: choice.temporary, newPassword }),
      signal: options?.signal,
    });
    const saved = await save(res);
    pending = null;
    forgetAsked();
    return saved;
  } catch (error) {
    throw fail(offlineOr(error));
  }
}

/** From Me: the password they know, then the new one. This phone stays logged in and keeps its job alerts. */
export async function changePassword(currentPassword: string, newPassword: string, options?: { signal?: AbortSignal }): Promise<Saved> {
  try {
    const res = await apiFetch("/api/technicians/me/password", {
      method: "POST",
      technician: true,
      body: JSON.stringify({ currentPassword, newPassword, pushToken: rememberedPushToken("technician") }),
      signal: options?.signal,
    });
    return await save(res);
  } catch (error) {
    throw fail(offlineOr(error));
  }
}
