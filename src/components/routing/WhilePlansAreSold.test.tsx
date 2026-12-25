import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it, vi } from "vitest";

import { WhilePlansAreSold } from "./WhilePlansAreSold";

const sale = vi.hoisted(() => ({ value: { plans: [] as object[], settled: false } }));
vi.mock("@/hooks/usePricingConfig", () => ({ usePlansOnSale: () => sale.value }));
vi.mock("@/components/loading/PageLoading", () => ({ default: () => <p>loading</p> }));

// T-06: the plans page sold plans nobody had set up.
it.each([
  ["waits for the server's answer", { plans: [], settled: false }, "loading"],
  ["goes to Settings while no plan is sold", { plans: [], settled: true }, "settings"],
  ["opens while a plan is sold", { plans: [{ id: "gold" }], settled: true }, "plans"],
])("%s", (_name, value, shown) => {
  sale.value = value;
  render(
    <MemoryRouter initialEntries={["/subscription"]}><Routes>
      <Route path="/subscription" element={<WhilePlansAreSold><p>plans</p></WhilePlansAreSold>} />
      <Route path="/settings" element={<p>settings</p>} />
    </Routes></MemoryRouter>,
  );
  expect(screen.getByText(shown)).toBeInTheDocument();
});
