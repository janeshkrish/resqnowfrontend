import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

// A technician whose login was ended by the server (rejected, or a new password elsewhere) stayed
// on a dashboard where nothing worked, and the phone went on sharing its position.
const state = vi.hoisted(() => ({ token: "tech-token" as string | null, fetch: vi.fn(), stop: vi.fn(async () => {}) }));
vi.mock("@/lib/api", () => ({ apiFetch: state.fetch, getTechnicianToken: () => state.token, setTechnicianToken: (token: string | null) => { state.token = token; }, readJsonSafely: async (r: Response) => r.json() }));
vi.mock("@/lib/pushDevice", () => ({ forgetPushDevice: vi.fn(async () => {}) }));
vi.mock("@/lib/nativeBackgroundTracking", () => ({ stopNativeBackgroundTracking: state.stop }));
vi.mock("@/services/technicianAdminService", () => ({ technicianAdminService: {} }));
import { useTechnicianAuth } from "./useTechnicianAuth";

let heartbeat = 200;
beforeEach(() => {
  heartbeat = 200; state.token = "tech-token"; state.stop.mockClear();
  state.fetch.mockImplementation(async (path: string) => path.endsWith("/activity/heartbeat")
    ? new Response("{}", { status: heartbeat })
    : new Response(JSON.stringify({ id: "7", name: "Ravi", status: "approved" }), { status: 200 }));
});
afterEach(() => vi.restoreAllMocks());

const signedIn = async () => {
  const view = renderHook(() => useTechnicianAuth());
  await waitFor(() => expect(view.result.current.isAuthenticated).toBe(true));
  return view;
};
const beat = () => act(async () => { window.dispatchEvent(new Event("focus")); await new Promise((resolve) => setTimeout(resolve, 0)); });

it("signs the technician out once the server has ended the login", async () => {
  const { result } = await signedIn();
  heartbeat = 401;
  await beat();
  await waitFor(() => expect(result.current.isAuthenticated).toBe(false));
  expect(state.token).toBeNull();
  expect(localStorage.getItem("resqnow_technician")).toBeNull();
  expect(state.stop).toHaveBeenCalledWith("session_ended");
});

it("keeps the login through a server fault", async () => {
  const { result } = await signedIn();
  heartbeat = 503;
  await beat();
  expect(result.current.isAuthenticated).toBe(true);
  expect(state.token).toBe("tech-token");
});
