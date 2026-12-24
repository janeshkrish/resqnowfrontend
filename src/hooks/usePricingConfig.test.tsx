import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { usePricingConfig } from "./usePricingConfig";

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
