import { afterEach, describe, expect, it, vi } from "vitest";
import { checkJobAlerts } from "./jobAlertReadiness";

const browser = (location: PermissionState | null, notifications: NotificationPermission) => {
  vi.stubGlobal("Notification", { permission: notifications });
  Object.defineProperty(navigator, "permissions", { configurable: true, value: location ? { query: async () => ({ state: location }) } : undefined });
};
afterEach(() => { vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, "permissions"); });

describe("what keeps jobs from a technician in the browser", () => {
  it("a blocked location is named first: without it no job is offered (#40)", async () => {
    browser("denied", "default");
    expect(await checkJobAlerts()).toEqual(["location_blocked", "notifications_off"]);
  });
  it.each(["granted", "prompt"] as const)("says nothing about a location that is %s", async (state) => {
    browser(state, "granted");
    expect(await checkJobAlerts()).toEqual([]);
  });
  it("a browser that cannot say is not accused", async () => {
    browser(null, "denied");
    expect(await checkJobAlerts()).toEqual(["notifications_blocked"]);
  });
});
