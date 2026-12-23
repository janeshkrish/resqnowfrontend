import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { fetchJobPage, fetchRequestPage, fetchRequestsSince, joinPages, pagePath, readPage } from "./bookingPages";
import type { MyRequest } from "./myRequests";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ apiFetch: api }));
beforeEach(() => api.mockReset());
afterEach(() => vi.restoreAllMocks());

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const at = (id: string, created_at: string, over: Partial<MyRequest> = {}): MyRequest => ({ id, created_at, status: "completed", payment_status: "paid", ...over });

it("asks for one page, one part of the list, and what comes before an id", () => {
  expect(pagePath("/x", { limit: 30 })).toBe("/x?limit=30");
  expect(pagePath("/x", { limit: 30, show: "past-done", before: "a b" })).toBe("/x?limit=30&show=past-done&before=a+b");
});

it("reads a page as the server sends it", async () => {
  const counts = { all: 41, past: 40, done: 38, cancelled: 2 };
  api.mockResolvedValueOnce(reply({ items: [at("1", "2026-12-01")], next: "1", counts })).mockResolvedValueOnce(reply({ items: [], next: null }));
  expect(await fetchRequestPage({ limit: 1 })).toEqual({ items: [at("1", "2026-12-01")], next: "1", counts });
  expect(await fetchJobPage({ limit: 1, before: "1" })).toEqual({ items: [], next: null, counts: null });
  expect(api.mock.calls.map(([path]) => path)).toEqual(["/api/service-requests?limit=1", "/api/technicians/jobs/history?limit=1&before=1"]);
  expect(api.mock.calls[1][1]).toMatchObject({ technician: true });
  api.mockResolvedValueOnce(reply({}, 500));
  await expect(fetchRequestPage({ limit: 1 })).rejects.toThrow("500");
});

it("takes the whole list from a server that does not know pages", () => {
  const all = [
    at("open", "2026-12-04", { status: "accepted" }), at("unpaid", "2026-12-03", { payment_status: "pending" }),
    at("paid", "2026-12-02"), at("off", "2026-12-01", { status: "cancelled", payment_status: null }),
  ];
  expect(readPage(all).counts).toEqual({ all: 4, past: 2, done: 2, cancelled: 1 });
  expect(readPage(all).items).toHaveLength(4);
  expect(readPage(all, { show: "past" }).items.map((item) => item.id)).toEqual(["paid", "off"]);
  expect(readPage(all, { show: "past-done" }).items.map((item) => item.id)).toEqual(["paid"]);
  expect(readPage(all, { before: "paid" }).items).toEqual([]);
  expect(readPage(null)).toEqual({ items: [], next: null, counts: null });
});

it("keeps a job the technician turned down out of their cancelled ones", async () => {
  const all = [at("no", "2026-12-02", { status: "rejected" }), at("off", "2026-12-01", { status: "cancelled" })];
  api.mockImplementation(async () => reply(all));
  expect((await fetchJobPage({ limit: 30, show: "cancelled" })).items.map((item) => item.id)).toEqual(["off"]);
  expect((await fetchJobPage({ limit: 30 })).counts).toMatchObject({ all: 2, cancelled: 1 });
  expect((await fetchRequestPage({ limit: 30 })).counts).toMatchObject({ all: 2, cancelled: 2 });
});

it("shows a booking that is on two pages once, newest first", () => {
  const page = (...items: MyRequest[]) => ({ items, next: null, counts: null });
  const old = at("old-open", "2026-01-01", { status: "accepted" });
  expect(joinPages([page(at("3", "2026-03-01"), old), page(at("2", "2026-02-01"), old)]).map((item) => item.id)).toEqual(["3", "2", "old-open"]);
  expect(joinPages(undefined)).toEqual([]);
});

it("reads only as many pages as the last months need", async () => {
  api
    .mockResolvedValueOnce(reply({ items: [at("4", "2026-12-01"), at("3", "2026-11-01"), at("old", "2020-01-01", { status: "accepted" })], next: "3" }))
    .mockResolvedValueOnce(reply({ items: [at("2", "2026-08-01"), at("1", "2026-02-01")], next: "1" }));
  const found = await fetchRequestsSince(new Date("2026-07-01"));
  expect(found.map((item) => item.id)).toEqual(["4", "3", "2"]);
  expect(api).toHaveBeenCalledTimes(2);
});
