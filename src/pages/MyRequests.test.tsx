import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import MyRequests from "./MyRequests";

// LOAD-014: Activity read the customer's whole history every two seconds.

const state = vi.hoisted(() => ({ api: vi.fn(), listeners: new Map<string, () => void>(), live: true, total: 70 }));
const socket = vi.hoisted(() => ({ on: (event: string, run: () => void) => state.listeners.set(event, run), off: (event: string) => state.listeners.delete(event) }));
vi.mock("@/lib/api", () => ({ apiFetch: state.api, apiUrl: (path: string) => path }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "asha" } }) }));
vi.mock("@/contexts/SocketContext", () => ({ useSocket: () => ({ socket, isConnected: state.live }) }));
vi.mock("@/hooks/usePushNotifications", () => ({ usePushNotifications: () => ({ permission: "granted", isSupported: true, requestPermission: vi.fn() }) }));

// The server: `total` finished requests, newest first, every tenth one cancelled.
const all = () => Array.from({ length: state.total }, (_, index) => ({
  id: `r${state.total - index}`, service_type: "battery", vehicle_type: "car", vehicle_model: `Car ${state.total - index}`,
  status: (state.total - index) % 10 === 0 ? "cancelled" : "completed", payment_status: "paid", has_review: true,
  created_at: new Date(Date.UTC(2026, 10, 1) - index * 86_400_000).toISOString(), technician: { id: "t", name: "Ravi" },
}));
const answer = (path: string) => {
  const query = new URL(path, "http://x").searchParams;
  const rows = all();
  const part = rows.filter((row) => (query.get("show") === "cancelled" ? row.status === "cancelled" : query.get("show") === "past-done" ? row.status !== "cancelled" : true));
  const from = query.get("before") ? part.findIndex((row) => row.id === query.get("before")) + 1 : 0;
  const items = part.slice(from, from + Number(query.get("limit")));
  const cancelled = rows.filter((row) => row.status === "cancelled").length;
  return { items, next: from + items.length < part.length ? items[items.length - 1].id : null, ...(!from && { counts: { all: rows.length, past: rows.length, done: rows.length - cancelled, cancelled } }) };
};
const paths = () => state.api.mock.calls.map(([path]) => path as string);
const open = (path = "/my-requests") => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><MyRequests /></MemoryRouter></QueryClientProvider>);
};

beforeEach(() => {
  state.live = true; state.total = 70; state.listeners.clear();
  state.api.mockReset().mockImplementation(async (path: string) => new Response(JSON.stringify(answer(path))));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("reads only the newest requests, and the server's own counts", async () => {
  open();
  expect(await screen.findByText("70 requests so far")).toBeTruthy();
  expect(screen.getByRole("button", { name: /See all 70/ })).toBeTruthy();
  expect(paths()).toEqual(["/api/service-requests?limit=30"]);
});

it("shows every request a page at a time, with the right counts on each part", async () => {
  const { container } = open("/my-requests?view=all");
  const rows = () => container.querySelectorAll(".rq-av-row").length;
  await waitFor(() => expect(rows()).toBe(30));
  expect(screen.getByRole("radio", { name: "All70" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show more" }));
  await waitFor(() => expect(rows()).toBe(60));
  fireEvent.click(screen.getByRole("button", { name: "Show more" }));
  await waitFor(() => expect(rows()).toBe(70));
  expect(screen.getByText("That’s every request you’ve made.")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "Cancelled7" }));
  await waitFor(() => expect(rows()).toBe(7));
  expect(paths().at(-1)).toBe("/api/service-requests?limit=30&show=cancelled");
});

it("says so when the next page does not load, keeps what is shown, and tries again on a tap", async () => {
  const { container } = open("/my-requests?view=all");
  await screen.findByRole("button", { name: "Show more" });
  state.api.mockImplementationOnce(async () => new Response("{}", { status: 500 }));
  fireEvent.click(screen.getByRole("button", { name: "Show more" }));
  expect(await screen.findByText(/Couldn’t load more/)).toBeTruthy();
  expect(container.querySelectorAll(".rq-av-row").length).toBe(30);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(container.querySelectorAll(".rq-av-row").length).toBe(60));
});

it("asks again at once when the live connection says a request changed", async () => {
  open();
  await screen.findByText("70 requests so far");
  state.total = 71;
  act(() => state.listeners.get("job:status_update")?.());
  expect(await screen.findByText("71 requests so far")).toBeTruthy();
  expect(paths()).toHaveLength(2);
});

it("offers to try again when the list cannot be loaded at all", async () => {
  state.api.mockImplementationOnce(async () => new Response("{}", { status: 500 }));
  open();
  fireEvent.click(await screen.findByRole("button", { name: /Try again/ }));
  expect(await screen.findByText("70 requests so far")).toBeTruthy();
});
