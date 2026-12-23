import { announceAdminSessionEnded } from "@/lib/adminSession";
import { DEVELOPMENT_API_BASE_URL, resolveApiConfiguration } from "./apiConfig";

const isBrowser = typeof window !== "undefined";
const runtimeOrigin = () => (isBrowser ? window.location.origin : "");

const configuration = resolveApiConfiguration({
  apiUrl: import.meta.env.VITE_API_URL,
  frontendOnly: import.meta.env.VITE_FRONTEND_ONLY,
  production: import.meta.env.PROD && import.meta.env.MODE !== "development",
});
const DEFAULT_API_BASE_URL = DEVELOPMENT_API_BASE_URL;
export const FRONTEND_ONLY_MODE = configuration.frontendOnlyMode;
export const API_BASE_URL = configuration.apiBaseUrl;

export type AnyRecord = Record<string, any>;

const parseJsonBody = (raw: string) => {
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
};

const LIVE_BACKEND_ONLY_PATHS = new Set(["/api/public/stats"]);
const LIVE_BACKEND_ONLY_API_BASE_URL = API_BASE_URL || DEFAULT_API_BASE_URL;

let fetchPatched = false;
const installMockFetch = () => {
  if (!FRONTEND_ONLY_MODE || !isBrowser || fetchPatched) return;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url, runtimeOrigin());
    if (!url.pathname.startsWith("/api/")) return nativeFetch(input, init);
    if (LIVE_BACKEND_ONLY_PATHS.has(url.pathname)) {
      return nativeFetch(`${LIVE_BACKEND_ONLY_API_BASE_URL}${url.pathname}${url.search}`, init);
    }
    const method = (init?.method || (input instanceof Request ? input.method : "GET") || "GET").toUpperCase();
    const body = await parseBody(input, init);
    // Only the demo needs the demo data, so only the demo loads it.
    const { mockApi } = await import("./demoApi");
    return mockApi(url, method, body, new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)));
  };
  fetchPatched = true;
};

const parseBody = async (input: RequestInfo | URL, init?: RequestInit): Promise<AnyRecord> => {
  if (typeof init?.body === "string") return parseJsonBody(init.body);
  if (init?.body instanceof FormData) return {};
  if (init?.body && typeof init.body === "object") return init.body as AnyRecord;
  if (input instanceof Request && input.method !== "GET" && input.method !== "HEAD") {
    try {
      const raw = await input.clone().text();
      return parseJsonBody(raw);
    } catch {
      return {};
    }
  }
  return {};
};

installMockFetch();

export function getRequiredApiBaseUrl(): string {
  if (API_BASE_URL) return API_BASE_URL;
  if (FRONTEND_ONLY_MODE) return runtimeOrigin();
  return DEFAULT_API_BASE_URL;
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = getRequiredApiBaseUrl();
  if (!API_BASE_URL && FRONTEND_ONLY_MODE) return normalizedPath;
  return `${base}${normalizedPath}`;
}

export function getTechnicianToken(): string | null {
  if (!isBrowser) return null;
  return localStorage.getItem("resqnow_technician_token");
}

export function getAdminToken(): string | null {
  if (!isBrowser) return null;
  return localStorage.getItem("resqnow_admin_token");
}

export async function apiFetch(
  path: string,
  options: RequestInit & { admin?: boolean; technician?: boolean } = {}
): Promise<Response> {
  const { admin, technician, headers = {}, ...rest } = options;
  const h = new Headers(headers);
  const method = String(rest.method || "GET").trim().toUpperCase();
  const hasRequestBody = rest.body != null && method !== "GET" && method !== "HEAD";

  if (hasRequestBody && !(rest.body instanceof FormData) && !h.has("Content-Type")) {
    h.set("Content-Type", "application/json");
  }

  if (admin) {
    const token = getAdminToken();
    if (token) h.set("Authorization", `Bearer ${token}`);
  } else if (technician) {
    const token = getTechnicianToken();
    if (token) h.set("Authorization", `Bearer ${token}`);
  } else {
    const token = getUserToken();
    if (token) h.set("Authorization", `Bearer ${token}`);
  }

  try {
    const response = await fetch(apiUrl(path), { ...rest, headers: h });
    // An admin call refused for an ended sign-in sends the portal back to the sign-in page.
    if (admin && response.status === 401 && path !== "/api/admin/login") announceAdminSessionEnded();
    return response;
  } catch (networkError) {
    const errorName =
      typeof networkError === "object" && networkError !== null && "name" in networkError
        ? String((networkError as { name?: unknown }).name || "")
        : "";
    if (errorName !== "AbortError") {
      console.error("[apiFetch] network failure for", path, networkError);
    }
    throw networkError;
  }
}

export async function readJsonSafely<T = AnyRecord>(response: Response): Promise<T | null> {
  if (!response) return null;

  try {
    const raw = await response.text();
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setTechnicianToken(token: string | null) {
  if (!isBrowser) return;
  if (token) localStorage.setItem("resqnow_technician_token", token);
  else localStorage.removeItem("resqnow_technician_token");
}

export function setAdminToken(token: string | null) {
  if (!isBrowser) return;
  if (token) localStorage.setItem("resqnow_admin_token", token);
  else localStorage.removeItem("resqnow_admin_token");
}

export function getUserToken(): string | null {
  if (!isBrowser) return null;
  return localStorage.getItem("resqnow_user_token");
}

export function setUserToken(token: string | null) {
  if (!isBrowser) return;
  if (token) localStorage.setItem("resqnow_user_token", token);
  else localStorage.removeItem("resqnow_user_token");
}

export function getUserProfile(): { id: string; name: string; email: string } | null {
  if (!isBrowser) return null;
  try {
    const raw = localStorage.getItem("resqnow_user_profile");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.id !== "undefined" && parsed.name && parsed.email ? parsed : null;
  } catch {
    return null;
  }
}

export function setUserProfile(profile: { id: string; name: string; email: string } | null) {
  if (!isBrowser) return;
  if (profile) localStorage.setItem("resqnow_user_profile", JSON.stringify(profile));
  else localStorage.removeItem("resqnow_user_profile");
}
