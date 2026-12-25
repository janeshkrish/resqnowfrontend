import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import TechnicianHistoryPage from "./TechnicianHistoryPage";

// LOAD-015: My jobs read every job the technician ever did, every 20 seconds.

const state = vi.hoisted(() => ({ api: vi.fn(), listeners: new Map<string, (payload?: unknown) => void>(), technician: { id: "ravi", name: "Ravi" } }));
const socket = vi.hoisted(() => ({ on: (event: string, run: () => void) => state.listeners.set(event, run), off: (event: string) => state.listeners.delete(event) }));
vi.mock("@/lib/api", () => ({ apiFetch: state.api, apiUrl: (path: string) => path }));
vi.mock("@/contexts/TechnicianAuthContext", () => ({ useTechnicianAuth: () => ({ technician: state.technician, token: "token" }) }));
vi.mock("@/contexts/SocketContext", () => ({ useSocket: () => ({ socket, isConnected: true }) }));
vi.mock("@/components/technician/app/TechUi", () => ({ TechPage: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

const job = (id: number, status = "paid") => ({ id: `j${id}`, service_type: "battery", vehicle_type: "car", status, created_at: new Date(Date.UTC(2026, 10, 1) - (100 - id) * 86_400_000).toISOString(), amount: 900, technicianEstimatedEarning: 450 });
const jobs = Array.from({ length: 45 }, (_, index) => job(100 - index, index % 9 === 8 ? "cancelled" : "paid"));
const counts = { all: 45, past: 45, done: 40, cancelled: 5 };
const answer = (path: string) => {
  if (path.startsWith("/api/technicians/requests")) return [{ id: "open", status: "accepted" }, { id: "new", status: "pending" }];
  const query = new URL(path, "http://x").searchParams;
  const part = jobs.filter((row) => (query.get("show") === "cancelled" ? row.status === "cancelled" : query.get("show") === "done" ? row.status === "paid" : true));
  const from = query.get("before") ? part.findIndex((row) => row.id === query.get("before")) + 1 : 0;
  const items = part.slice(from, from + Number(query.get("limit")));
  return { items, next: from + items.length < part.length ? items[items.length - 1].id : null, ...(!from && { counts }) };
};
const open = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><TechnicianHistoryPage /></MemoryRouter></QueryClientProvider>,
);

beforeEach(() => {
  localStorage.clear(); state.listeners.clear();
  state.api.mockReset().mockImplementation(async (path: string) => new Response(JSON.stringify(answer(path))));
});
afterEach(cleanup);

it("shows the newest jobs with what the technician earned, all the counts, and the rest on request", async () => {
  open();
  await waitFor(() => expect(screen.getAllByTestId("job-row")).toHaveLength(30));
  expect(screen.getByRole("radio", { name: "45All" })).toBeTruthy();
  expect(screen.getByRole("radio", { name: "40Done" })).toBeTruthy();
  expect(screen.getAllByText("₹450").length).toBe(30);
  expect(screen.getByTestId("jobs-now").textContent).toBe("1New0Assigned1Accepted0Working");
  fireEvent.click(screen.getByRole("button", { name: "Show more" }));
  await waitFor(() => expect(screen.getAllByTestId("job-row")).toHaveLength(45));
  expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "5Cancelled" }));
  await waitFor(() => expect(screen.getAllByTestId("job-row")).toHaveLength(5));
  expect(screen.getByRole("radio", { name: "45All" })).toBeTruthy();
});

it("reads the list again when a job ends, not for every step of a job", async () => {
  open();
  await screen.findAllByTestId("job-row");
  const before = state.api.mock.calls.length;
  act(() => state.listeners.get("job:status_update")?.({ status: "arrived" }));
  expect(state.api.mock.calls.length).toBe(before);
  act(() => state.listeners.get("job:status_update")?.({ status: "paid" }));
  await waitFor(() => expect(state.api.mock.calls.length).toBe(before + 2));
});

it("does not say there are no jobs when they could not be loaded", async () => {
  state.api.mockImplementation(async () => new Response("{}", { status: 500 }));
  open();
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.queryByText("No jobs here yet.")).toBeNull();
  state.api.mockImplementation(async (path: string) => new Response(JSON.stringify(answer(path))));
  fireEvent.click(screen.getByRole("button", { name: "Load again" }));
  await waitFor(() => expect(screen.getAllByTestId("job-row")).toHaveLength(30));
});

// T-49: the page printed the server's own words, such as "payment_pending" and "enroute_drop".
it.each([
  ["closed", "Done"], ["payment_pending", "Waiting for payment"], ["en-route", "Going to customer"], ["enroute_drop", "Towing to drop"],
  ["assigned", "Assigned"], ["accepted", "Accepted"], ["something_new", "On the job"],
])("says a job's state in words: %s", async (status, words) => {
  state.api.mockImplementation(async (path: string) => new Response(JSON.stringify(path.startsWith("/api/technicians/requests") ? [] : { items: [job(1, status)], next: null, counts })));
  open();
  const row = await screen.findByTestId("job-row");
  expect(row.textContent).toContain(words);
  expect(row.textContent).not.toContain(status);
});
