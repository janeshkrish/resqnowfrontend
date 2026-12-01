import { beforeEach, describe, expect, it, vi } from "vitest";

// Fix #15 (QA-012): signing out stops this phone or browser receiving that account's
// notifications, even when the server call fails or the device is offline.

const api = vi.hoisted(() => ({ fetch: vi.fn() }));
const platform = vi.hoisted(() => ({ native: false }));
const device = vi.hoisted(() => ({ nativeUnregister: vi.fn(), webDelete: vi.fn() }));
vi.mock("@/lib/api", () => ({ apiFetch: (...args: unknown[]) => api.fetch(...args) }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => platform.native } }));
vi.mock("@capacitor/push-notifications", () => ({ PushNotifications: { unregister: () => device.nativeUnregister() } }));
vi.mock("@/lib/firebase", () => ({ deleteFcmToken: () => device.webDelete() }));

import { forgetPushDevice, rememberPushToken } from "./pushDevice";

const KEY = "resqnow_push_device";
const ok = () => Promise.resolve(new Response("{}", { status: 200 }));

beforeEach(() => {
  localStorage.clear();
  api.fetch.mockReset().mockImplementation(ok);
  device.nativeUnregister.mockReset().mockResolvedValue(undefined);
  device.webDelete.mockReset().mockResolvedValue(true);
  platform.native = false;
});

describe("signing out stops this device's notifications", () => {
  it("a customer on the website: the server forgets the token and the browser deletes it", async () => {
    rememberPushToken("browser-token", "user");
    await forgetPushDevice("user");
    expect(api.fetch).toHaveBeenCalledWith("/api/notifications/unregister-token", expect.objectContaining({
      method: "POST", technician: false, body: JSON.stringify({ token: "browser-token" }),
    }));
    expect(device.webDelete).toHaveBeenCalled();
    expect(device.nativeUnregister).not.toHaveBeenCalled();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("a technician in the app: the server forgets the token and the phone unregisters", async () => {
    platform.native = true;
    rememberPushToken("phone-token", "technician");
    await forgetPushDevice("technician");
    expect(api.fetch).toHaveBeenCalledWith("/api/notifications/unregister-token", expect.objectContaining({ technician: true }));
    expect(device.nativeUnregister).toHaveBeenCalled();
    expect(device.webDelete).not.toHaveBeenCalled();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("a customer signing out never switches off a technician's job alerts on the same phone", async () => {
    platform.native = true;
    rememberPushToken("phone-token", "technician");
    await forgetPushDevice("user");
    expect(api.fetch).not.toHaveBeenCalled();
    expect(device.nativeUnregister).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ token: "phone-token", owner: "technician" });
  });

  it("does nothing when this device never registered", async () => {
    await forgetPushDevice("user");
    expect(api.fetch).not.toHaveBeenCalled();
    expect(device.webDelete).not.toHaveBeenCalled();
  });

  it("still stops notifications on the device when the server call fails", async () => {
    platform.native = true;
    api.fetch.mockRejectedValue(new Error("offline"));
    rememberPushToken("phone-token", "user");
    await forgetPushDevice("user");
    expect(device.nativeUnregister).toHaveBeenCalled();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("never holds up sign-out for a slow server", async () => {
    platform.native = true;
    api.fetch.mockImplementation(() => new Promise(() => {}));
    rememberPushToken("phone-token", "user");
    const started = Date.now();
    await forgetPushDevice("user", { timeoutMs: 50 });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(device.nativeUnregister).toHaveBeenCalled();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("ignores and clears an unreadable saved record", async () => {
    localStorage.setItem(KEY, "{not json");
    await forgetPushDevice("user");
    expect(api.fetch).not.toHaveBeenCalled();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("the newest registration wins (for example after signing in as a technician)", () => {
    rememberPushToken("token-1", "user");
    rememberPushToken("token-2", "technician");
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ token: "token-2", owner: "technician" });
    rememberPushToken("", "user");
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ token: "token-2", owner: "technician" });
  });
});
