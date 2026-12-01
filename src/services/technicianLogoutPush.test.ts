import { beforeEach, expect, it, vi } from "vitest";

// Fix #15 (QA-012): a technician's logout unregisters the phone from job alerts while the
// technician is still signed in, so the server accepts it and the phone stops ringing.

const calls = vi.hoisted(() => ({ log: [] as string[], token: "tech-token" as string | null }));
vi.mock("@/lib/api", () => ({
  apiFetch: async (path: string) => { calls.log.push(`api ${path} token=${calls.token}`); return new Response("{}", { status: 200 }); },
  setTechnicianToken: (value: string | null) => { calls.log.push(`setTechnicianToken ${value}`); calls.token = value; },
}));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@capacitor/push-notifications", () => ({ PushNotifications: { unregister: async () => { calls.log.push("phone unregister"); } } }));
vi.mock("@/lib/firebase", () => ({ deleteFcmToken: async () => false }));

import { technicianAuthService } from "./technicianAuthService";

beforeEach(() => {
  calls.log = [];
  calls.token = "tech-token";
  localStorage.clear();
});

it("unregisters the phone from job alerts before signing the technician out", async () => {
  localStorage.setItem("resqnow_push_device", JSON.stringify({ token: "phone-1", owner: "technician" }));
  await technicianAuthService.logout();
  const unregisterAt = calls.log.indexOf("api /api/notifications/unregister-token token=tech-token");
  const phoneAt = calls.log.indexOf("phone unregister");
  const signOutAt = calls.log.indexOf("setTechnicianToken null");
  expect(unregisterAt).toBeGreaterThanOrEqual(0);
  expect(phoneAt).toBeGreaterThan(unregisterAt);
  expect(signOutAt).toBeGreaterThan(phoneAt);
  expect(localStorage.getItem("resqnow_push_device")).toBeNull();
});

it("leaves a customer's registration on a shared phone alone", async () => {
  localStorage.setItem("resqnow_push_device", JSON.stringify({ token: "phone-1", owner: "user" }));
  await technicianAuthService.logout();
  expect(calls.log.some((line) => line.includes("unregister"))).toBe(false);
  expect(localStorage.getItem("resqnow_push_device")).not.toBeNull();
});
