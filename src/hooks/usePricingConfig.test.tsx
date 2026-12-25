import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { usePlansOnSale, usePricingConfig } from "./usePricingConfig";

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ apiFetch }));
afterEach(() => vi.clearAllMocks());

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;

// The built-in figures used to count as fresh for five minutes, so a changed price or plan was not shown.
it("asks the server as soon as it is used, and shows the server's plans instead of the built-in ones", async () => {
  apiFetch.mockResolvedValue({ ok: true, json: async () => ({ booking_fee: 77, subscription_plans: [{ id: "gold", name: "ROAD READY", amount: 231, display_order: 1 }] }) });
  const { result } = renderHook(() => usePricingConfig(), { wrapper });
  await waitFor(() => expect(result.current.data?.booking_fee).toBe(77));
  expect(apiFetch).toHaveBeenCalledTimes(1);
  expect(result.current.data?.subscription_plans.map((plan) => plan.id)).toEqual(["gold"]);
});

// T-06: plans were offered at ₹99 and ₹149 from a list inside the app, whatever the office had set.
it.each([
  ["only the paid plans that are switched on", { ok: true, json: async () => ({ subscription_plans: [{ id: "free", amount: 0, active: true }, { id: "gold", amount: 231, active: true }, { id: "old", amount: 99, active: false }] }) }, ["gold"]],
  ["none when the office sells none", { ok: true, json: async () => ({ subscription_plans: [{ id: "free", amount: 0, active: true }] }) }, []],
  ["none when the server does not answer", { ok: false, status: 500, json: async () => ({}) }, []],
])("puts on sale %s", async (_what, answer, ids) => {
  apiFetch.mockResolvedValue(answer);
  const quick = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result } = renderHook(() => usePlansOnSale(), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={quick}>{children}</QueryClientProvider> });
  expect(result.current).toEqual({ plans: [], settled: false });
  await waitFor(() => expect(result.current.settled).toBe(true), { timeout: 4000 });
  expect(result.current.plans.map((plan) => plan.id)).toEqual(ids);
});
