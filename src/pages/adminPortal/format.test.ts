import { expect, it } from "vitest";

import type { PaymentDiagnostics } from "./api/portalApi";
import { mainPayment, wasPaid } from "./format";

it("counts a second payment for the same request as money that came in", () => {
  for (const status of ["completed", "paid", "duplicate", "refunded", "partially_refunded"]) expect(wasPaid(status), status).toBe(true);
  for (const status of ["pending", "created", "failed", "", null]) expect(wasPaid(status), String(status)).toBe(false);
});

it("shows the payment that belongs to the request, not the one paid on top of it", () => {
  const rows = (...statuses: string[]) => ({ payments: statuses.map((status, index) => ({ id: index, status })) }) as unknown as PaymentDiagnostics;
  expect(mainPayment(rows("created", "duplicate", "completed"))).toMatchObject({ id: 2 });
  expect(mainPayment(rows("created", "duplicate"))).toMatchObject({ id: 1 });
  expect(mainPayment(rows("created", "failed"))).toMatchObject({ id: 0 });
  expect(mainPayment(rows())).toBeNull();
});
