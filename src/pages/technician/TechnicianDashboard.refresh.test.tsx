import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import TechnicianDashboard from "./TechnicianDashboard";

// With a job accepted, every refresh of the job re-rendered the dashboard, and every re-render
// asked for the job again: about 36 requests a second for as long as the screen was open.
// It starts when anything else (here, the dues) redraws the screen while the job is being asked for.

const state = vi.hoisted(() => ({ refreshes: 0, technician: { id: "7", name: "Ravi", verification_status: "verified", service_type: "mechanic", vehicle_types: ["car"] }, fetch: vi.fn(), noop: () => {} }));
vi.mock("@/contexts/TechnicianAuthContext", () => ({ useTechnicianAuth: () => ({ technician: state.technician, isOnline: true, isLoading: false, setIsOnline: state.noop }) }));
vi.mock("@/contexts/TechnicianJobContext", () => ({
  useTechnicianJob: () => {
    // As on a phone: no accepted job is known until the server has answered once.
    const [acceptedJobId, setAcceptedJobId] = useState<string | null>(null);
    return { acceptedJobId, setAcceptedJobId, clearAcceptedJobId: state.noop, acceptJob: vi.fn(), pendingAcceptanceId: null, acceptanceMessage: null, checkAcceptance: vi.fn(), canRetryAcceptance: false, retryAcceptance: vi.fn() };
  },
}));
vi.mock("@/contexts/SocketContext", () => ({ useSocket: () => ({ socket: null, isConnected: false }) }));
vi.mock("@/hooks/useRoadRouteEstimate", () => ({ useRoadRouteEstimate: () => ({ distanceKm: 2.4, durationMinutes: 8 }) }));
vi.mock("@/hooks/useTechnicianTowingManagement", () => ({ useTechnicianTowingManagement: () => ({ vehicles: [], employees: [] }) }));
vi.mock("@/lib/api", () => ({ apiFetch: state.fetch, apiUrl: (path: string) => path, FRONTEND_ONLY_MODE: true, getRequiredApiBaseUrl: () => "", readJsonSafely: async (response: Response) => response.json() }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
vi.mock("@/components/technician/TechnicianJobMap", () => ({ default: () => null }));
vi.mock("@/components/technician/JobAlertsBanner", () => ({ default: () => null }));
vi.mock("@/components/technician/TechnicianJobCompletion", () => ({ default: () => null }));
vi.mock("@/components/technician/app/TechHome", () => ({ default: () => <div>Home</div> }));
vi.mock("@/components/technician/TechnicianJobModal", () => ({ TechnicianJobModal: () => null }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  localStorage.clear(); sessionStorage.clear();
  state.refreshes = 0;
  state.fetch.mockReset().mockImplementation(async (path: string) => {
    if (path.includes("active-job")) {
      state.refreshes += 1;
      await new Promise((resolve) => setTimeout(resolve, 35));
      return new Response(JSON.stringify({ id: "job-1", status: "accepted", service_type: "battery" }), { status: 200 });
    }
    if (path === "/api/technicians/me/dues") {
      await new Promise((resolve) => setTimeout(resolve, 45));
      return new Response(JSON.stringify({ total: 60 }), { status: 200 });
    }
    return new Response(JSON.stringify(/history|reviews|notifications|requests/.test(path) ? [] : {}), { status: 200 });
  });
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: 11.0168, longitude: 76.9558 } }) } });
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it("a dashboard with an accepted job does not keep asking for that job", async () => {
  render(<MemoryRouter><TechnicianDashboard /></MemoryRouter>);
  for (let step = 0; step < 200; step += 1) await act(async () => { await vi.advanceTimersByTimeAsync(10); });
  expect(state.refreshes).toBeGreaterThan(0);
  expect(state.refreshes).toBeLessThanOrEqual(3);
});
