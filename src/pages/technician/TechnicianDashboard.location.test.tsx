import { MemoryRouter } from "react-router-dom";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import TechnicianDashboard from "./TechnicianDashboard";

// Checklist #40: dispatch offers a job to technicians near the customer, measured from the last
// position their phone sent. The dashboard used to send it only after the Online switch was tapped.

const state = vi.hoisted(() => ({ isOnline: true, technician: { id: "7", name: "Ravi", verification_status: "verified", service_type: "mechanic", vehicle_types: ["car"] }, fetch: vi.fn(), toastError: vi.fn() }));
vi.mock("@/contexts/TechnicianAuthContext", () => ({ useTechnicianAuth: () => ({ technician: state.technician, isOnline: state.isOnline, isLoading: false, setIsOnline: vi.fn() }) }));
vi.mock("@/contexts/TechnicianJobContext", () => ({ useTechnicianJob: () => ({ acceptedJobId: null, setAcceptedJobId: vi.fn(), clearAcceptedJobId: vi.fn(), acceptJob: vi.fn(), pendingAcceptanceId: null, acceptanceMessage: null, checkAcceptance: vi.fn(), canRetryAcceptance: false, retryAcceptance: vi.fn() }) }));
vi.mock("@/hooks/useTechnicianActiveJob", () => ({ useTechnicianActiveJob: () => ({ activeJob: null, setActiveJob: vi.fn(), refreshActiveJob: vi.fn().mockResolvedValue(null) }) }));
vi.mock("@/hooks/useRoadRouteEstimate", () => ({ useRoadRouteEstimate: () => ({ status: "ready", distanceKm: 2.4, durationMinutes: 8 }) }));
vi.mock("@/hooks/useTechnicianTowingManagement", () => ({ useTechnicianTowingManagement: () => ({ vehicles: [], employees: [] }) }));
vi.mock("@/lib/api", () => ({ apiFetch: state.fetch, apiUrl: (path: string) => path, FRONTEND_ONLY_MODE: true, getRequiredApiBaseUrl: () => "", readJsonSafely: async (response: Response) => response.json() }));
vi.mock("sonner", () => ({ toast: { error: state.toastError, success: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
vi.mock("@/components/technician/TechnicianJobMap", () => ({ default: () => null }));
vi.mock("@/components/technician/JobAlertsBanner", () => ({ default: () => null }));
vi.mock("@/components/technician/TechnicianJobCompletion", () => ({ default: () => null }));
vi.mock("@/components/technician/app/TechHome", () => ({ default: () => <div>Home</div> }));
vi.mock("@/components/technician/TechnicianJobModal", () => ({ TechnicianJobModal: () => null }));

const getCurrentPosition = vi.fn();
const sentPositions = () => state.fetch.mock.calls.filter(([path, options]) => path === "/api/technicians/me/location" && options?.method === "PATCH").map(([, options]) => JSON.parse(options.body));
const show = () => render(<MemoryRouter><TechnicianDashboard /></MemoryRouter>);
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  localStorage.clear(); sessionStorage.clear();
  state.isOnline = true;
  state.toastError.mockReset();
  state.fetch.mockReset().mockImplementation(async (path: string) => new Response(JSON.stringify(/history|reviews|notifications|requests/.test(path) ? [] : {}), { status: 200 }));
  getCurrentPosition.mockReset().mockImplementation((ok) => ok({ coords: { latitude: 11.0168, longitude: 76.9558 } }));
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition } });
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it("opening the dashboard while already online sends the position, and keeps sending it", async () => {
  const { unmount } = show();
  await wait(0);
  expect(sentPositions()).toEqual([{ latitude: 11.0168, longitude: 76.9558 }]);
  await wait(10_000);
  expect(sentPositions()).toHaveLength(3); // one timer, every 5 seconds
  unmount();
  await wait(20_000);
  expect(sentPositions()).toHaveLength(3);
});

it("an offline technician's position is not sent", async () => {
  state.isOnline = false;
  show();
  await wait(15_000);
  expect(getCurrentPosition).not.toHaveBeenCalled();
});

it("going offline stops it", async () => {
  const view = show();
  await wait(0);
  state.isOnline = false;
  view.rerender(<MemoryRouter><TechnicianDashboard /></MemoryRouter>);
  await wait(15_000);
  expect(sentPositions()).toHaveLength(1);
});

it("says once that blocked location keeps jobs away", async () => {
  getCurrentPosition.mockImplementation((_ok, fail) => fail({ code: 1, message: "denied" }));
  show();
  await wait(15_000);
  expect(state.toastError.mock.calls.filter(([message]) => /Location is blocked/.test(message))).toHaveLength(1);
});
