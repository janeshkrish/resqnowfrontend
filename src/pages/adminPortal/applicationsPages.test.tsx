import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import ApplicationsPage from "./pages/ApplicationsPage";
import { rootApi } from "./api/portalApi";

vi.mock("@/lib/mapProvider/PlatformMapSurface", () => ({ PlatformMapSurface: ({ onMapClick }: { onMapClick: (at: { lat: number; lng: number }) => void }) => <button type="button" onClick={() => onMapClick({ lat: 11.0251, lng: 77.0012 })}>the map</button> }));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<object>()), apiFetch: async () => new Response(JSON.stringify({ address: { suburb: "Peelamedu", county: "Coimbatore", state: "Tamil Nadu" }, display_name: "Peelamedu, Coimbatore" })) }));

// LOAD-024: the office's list of applications read every technician there is, once a minute.

const calls = vi.hoisted(() => ({ joinRequests: vi.fn(), get: vi.fn(), decide: vi.fn() }));
vi.mock("./api/portalApi", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listJoinRequests: calls.joinRequests, decideJoinRequest: calls.decide, getPricingTemplate: async () => ({ services: [], categories: [], subcategories: [], pricingFields: [] }), getPriceMedians: async () => [],
}));
vi.mock("@/pages/adminExtended/monitor/adminLive", () => ({ useAdminEvents: () => undefined }));

const uuid = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const row = (n: number, status: "pending" | "approved" | "rejected") => ({
  id: uuid(n), name: `Shop ${n}`, status, verification_status: status === "approved" ? "verified" : status, created_at: new Date(Date.UTC(2026, 0, 1) + n * 3_600_000).toISOString(),
});
const waiting = Array.from({ length: 60 }, (_, index) => row(index + 1, "pending"));
const approved = Array.from({ length: 5000 }, (_, index) => row(10_000 - index, "approved"));
const counts = { pending: 60, approved: 5000, rejected: 0 };
const lists = () => calls.get.mock.calls.filter(([path]) => path === "/technicians/list").map(([, config]) => config.params);

beforeEach(() => {
  calls.joinRequests.mockReset().mockResolvedValue([]);
  calls.get.mockReset().mockImplementation(async (path: string, config?: { params: { status: string; limit: number; page: number } }) => {
    if (path === "/technicians/list" && config) {
      const { status, limit, page } = config.params;
      const rows = status === "pending" ? waiting : status === "approved" ? approved : [];
      return { data: { items: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, counts } };
    }
    if (path === `/technicians/${uuid(6000)}`) return { data: row(6000, "approved") };
    if (/(service-pricing|approval-audit)$/.test(path)) return { data: [] };
    throw new Error("Technician not found.");
  });
  vi.spyOn(rootApi, "get").mockImplementation(calls.get as never);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const open = (path = "/admin/applications") => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}><Routes><Route path="/admin/applications/:technicianId?" element={<ApplicationsPage />} /></Routes></MemoryRouter>
  </QueryClientProvider>,
);
const people = (container: HTMLElement) => container.querySelectorAll(".pp-li").length;

it("reads those who wait 50 at a time, and shows how many there are of each", async () => {
  const { container } = open();
  await waitFor(() => expect(people(container)).toBe(50));
  expect(container.querySelector(".pp-li")?.textContent).toContain("Shop 1");
  expect(screen.getByRole("radio", { name: "Waiting · 60" })).toBeTruthy();
  expect(screen.getByRole("radio", { name: "Approved · 5000" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show more" }));
  await waitFor(() => expect(people(container)).toBe(60));
  expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  expect(lists()).toEqual([{ status: "pending", limit: 50, page: 1 }, { status: "pending", limit: 50, page: 2 }]);
});

it("counts the short requests in, and puts whoever asked first on top", async () => {
  calls.joinRequests.mockResolvedValue([{ id: uuid(900), name: "Senthil Kumar", phone: "9876543210", services: [], area: null, lat: null, lng: null, language: "ta", status: "waiting", note: null, askedCount: 1, askedAt: "2025-12-01T00:00:00Z", decidedAt: null, decidedBy: null, technician: null }]);
  const { container } = open();
  expect(await screen.findByRole("radio", { name: "Waiting · 61" })).toBeTruthy();
  expect(container.querySelector(".pp-li")?.textContent).toContain("Senthil Kumar");
});

it("goes to Approved with somebody just approved, however late the new list comes", async () => {
  const request = { id: uuid(900), name: "Senthil Kumar", phone: "9876543210", services: [], area: null, lat: null, lng: null, language: "ta", status: "waiting", note: null, askedCount: 1, askedAt: "2025-12-30T00:00:00Z", decidedAt: null, decidedBy: null, technician: null };
  calls.joinRequests.mockResolvedValue([request]);
  calls.decide.mockResolvedValue({});
  open();
  const link = await screen.findByRole("link", { name: "Approve and send form" });
  let newList = (_rows: unknown[]) => {};
  calls.joinRequests.mockImplementation(() => new Promise((resolve) => { newList = resolve; }));
  fireEvent.click(link);
  await waitFor(() => expect(calls.joinRequests).toHaveBeenCalledTimes(2));
  await new Promise((resolve) => setTimeout(resolve, 50));
  newList([{ ...request, status: "selected" }]);
  await waitFor(() => expect(screen.getByRole("radio", { name: "Approved · 5001" }).getAttribute("aria-checked")).toBe("true"));
  expect(screen.getByTestId("join-request").textContent).toContain("Senthil Kumar");
});

it("opens an application by its address when it is not on the first page", async () => {
  const { container } = open(`/admin/applications/${uuid(6000)}`);
  const detail = await screen.findByTestId("application");
  expect(within(detail).getByRole("heading", { level: 2 }).textContent).toContain("Shop 6000");
  await waitFor(() => expect(screen.getByRole("radio", { name: "Approved · 5000" }).getAttribute("aria-checked")).toBe("true"));
  await waitFor(() => expect(people(container)).toBe(50));
});

it("says so when there is no such application", async () => {
  open(`/admin/applications/${uuid(7777)}`);
  expect(await screen.findByText("This application could not be found")).toBeTruthy();
});

// T-55: a garage without a place on the map was approved, and could never get a job.
it("asks for the shop pin instead of approving a garage that has none, and saves only the pin", async () => {
  const patch = vi.spyOn(rootApi, "patch").mockResolvedValue({ data: {} });
  const put = vi.spyOn(rootApi, "put").mockResolvedValue({ data: {} });
  open();
  const detail = within(await screen.findByTestId("application"));
  expect(detail.getByText("No shop location.")).toBeTruthy();
  fireEvent.click(detail.getByRole("button", { name: "Approve" }));
  const dialog = within(await screen.findByTestId("shop-pin-dialog"));
  expect(patch).not.toHaveBeenCalled();
  expect((dialog.getByRole("button", { name: "Save the pin" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(dialog.getByRole("button", { name: "the map" }));
  await dialog.findByText("Peelamedu");
  fireEvent.click(dialog.getByRole("button", { name: "Save the pin" }));
  await waitFor(() => expect(screen.queryByTestId("shop-pin-dialog")).toBeNull());
  const [path, body] = put.mock.calls[0];
  expect(path).toBe(`/technicians/${uuid(1)}/profile`);
  expect(body).toMatchObject({ name: "Shop 1", latitude: 11.0251, longitude: 77.0012, locality: "Peelamedu", state: "Tamil Nadu" });
  // Prices, photos and the password are not sent, so the server leaves them as they are.
  expect(Object.keys(body as object).sort()).toEqual(["address", "district", "latitude", "locality", "longitude", "name", "phone", "state"]);
});
