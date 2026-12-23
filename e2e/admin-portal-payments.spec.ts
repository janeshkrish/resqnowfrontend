import { expect, test } from "@playwright/test";
import { noSideScroll, openPortal, portalWorld, shot } from "./fixtures/adminPortal";

// Payments: today's money, every payment with its checks, the ones that need a look, and a refund.

test("today's money, the payments with their checks, and the ones that need a look", async ({ page }, info) => {
  const { errors } = await openPortal(page, "/admin/payments");
  const pay = page.getByTestId("payments-page");
  await expect(pay.getByTestId("kpi-collected")).toContainText("₹38,420");
  await expect(pay.getByTestId("kpi-look")).toContainText("2");
  await expect(pay).toContainText("2 payments need a look:");
  await expect(pay).toContainText("#5479 paid but not marked paid");
  await expect(pay).toContainText("#5495 pending for more than 30 min");
  const table = pay.getByTestId("payments-table");
  await expect(table.getByRole("row", { name: "Payment for request 5496" })).toContainText("Paid · share in wallet");
  await expect(table.getByRole("row", { name: "Payment for request 5495" })).toContainText("Waiting for cash");
  await expect(table.getByRole("row", { name: "Payment for request 5442" })).toContainText("Settled to technician");
  await expect(table.getByRole("row", { name: "Payment for request 5479" }).locator(".mn-chk .is-bad")).toHaveCount(1);
  await shot(page, "payments", info.project.name);
  expect(await noSideScroll(page)).toBe(true);

  await pay.getByRole("button", { name: "Review" }).click();
  await expect(table.getByRole("row")).toHaveCount(3);
  await table.getByRole("row", { name: "Payment for request 5479" }).click();
  await expect(page).toHaveURL(/\/admin\/payments\?request=5479$/);
  await expect(page.getByTestId("payment-panel").getByTestId("payment-checks")).toContainText("2 checks failed");
  expect(errors).toEqual([]);
});

test("a refund from the request: full or part, with a reason, confirmed before it goes", async ({ page }, info) => {
  const { w, errors } = await openPortal(page, "/admin/requests/5442");
  await page.getByTestId("request-panel").getByRole("button", { name: "Refund" }).click();
  await expect(page).toHaveURL(/\/admin\/payments\?refund=5442$/);
  const refund = page.getByTestId("payment-panel").getByTestId("refund");
  await expect(refund).toContainText("₹450 can still be refunded");
  await refund.getByRole("radio", { name: "Part" }).click();
  await refund.getByLabel("Amount (₹)").fill("225");
  await expect(refund).toContainText("₹192 of the technician's share is taken back from their wallet.");
  await expect(refund.getByRole("button", { name: "Refund ₹225" })).toBeDisabled();
  await refund.getByLabel("Reason").fill("Battery died again after the visit");
  await refund.getByRole("button", { name: "Refund ₹225" }).click();
  await shot(page, "refund", info.project.name);
  await refund.getByRole("button", { name: "Yes, refund ₹225" }).click();
  await expect(refund).toContainText("₹225 refunded");
  await expect(refund).toContainText("₹192 taken back from the technician");
  const call = w.calls.find((entry) => entry.path === "/api/admin/finance/refund/913");
  expect(call?.body).toMatchObject({ refundAmount: 225, reason: "Battery died again after the visit" });
  expect(errors).toEqual([]);
});

// T-03: the live system's IDs are UUIDs. They used to become "#NaN", which never finished loading.
const REQUEST = "0b7e2c4d-91aa-4f3e-8c2d-6a1b9e7f3c51";
const PAYMENT = "7d1f0a52-3b6c-4d8e-9f20-1a2b3c4d5e6f";
const LEFT_BEHIND = "91c3b7e4-5a2d-4f60-8b17-c0d1e2f3a4b5";

test("a payment with a live ID opens, and an unconfirmed refund blocks a second one until it is done", async ({ page }, info) => {
  const at = new Date(Date.now() - 3_600_000).toISOString();
  const world = portalWorld();
  world.paymentRecords = [{ ...world.paymentRecords[0], payment_id: PAYMENT as never, service_request_id: REQUEST as never }];
  let status = "none";
  const { w, errors } = await openPortal(page, "/admin/payments", { world, extra: async ({ path, method, reply, w: now }) => {
    if (path === `/api/payments/diagnostics/request/${REQUEST}`) {
      const paid = { id: PAYMENT, payment_method: "razorpay", status: "completed", amount: "450.00", platform_fee: "67.00", technician_amount: "383.00", is_settled: 1, created_at: at, razorpay_order_id: "order_paid", razorpay_payment_id: "pay_real" };
      await reply(200, {
        ...now.paymentChecks, requestId: REQUEST, request: { ...now.paymentChecks.request, id: REQUEST, status: "completed", payment_status: "completed", payment_method: "razorpay" },
        payments: [{ ...paid, id: LEFT_BEHIND, status: "PENDING", razorpay_order_id: "order_left", razorpay_payment_id: null }, paid],
      });
    } else if (path === `/api/admin/finance/refunds/${PAYMENT}`) {
      const refunds = status === "none" ? [] : [{ id: LEFT_BEHIND, refundReference: "REFUND-1", amount: 100, technicianAdjustmentAmount: 85.11, status, reason: "Late", requestedBy: "ops@resqnow.test", createdAt: at }];
      const refunded = refunds.length ? 100 : 0;
      await reply(200, { ...now.refundHistory, paymentId: PAYMENT, refundedAmount: refunded, remainingRefundable: 450 - refunded, refunds });
    } else if (path === `/api/admin/finance/refund/${PAYMENT}` && method === "POST") {
      status = "started";
      await reply(202, { success: true, status, refundedAmount: 100 });
    } else return false;
    return true;
  } });
  await page.getByTestId("payments-table").getByRole("row", { name: `Payment for request ${REQUEST}` }).click();
  const panel = page.getByTestId("payment-panel");
  await expect(panel.getByRole("heading")).toContainText("#0B7E2C · ₹450");
  await expect(panel).toContainText("pay_real");
  await expect(page.locator("body")).not.toContainText("NaN");
  await panel.getByRole("button", { name: "Refund" }).click();
  const refund = panel.getByTestId("refund");
  await refund.getByRole("radio", { name: "Part" }).click();
  await refund.getByLabel("Amount (₹)").fill("100");
  await refund.getByLabel("Reason").fill("Late");
  await refund.getByRole("button", { name: "Refund ₹100" }).click();
  await refund.getByRole("button", { name: "Yes, refund ₹100" }).click();
  await expect(refund).toContainText("₹100 refund is being sent");
  await expect(refund).toContainText("Razorpay has not confirmed the ₹100 refund yet");
  await expect(refund.getByLabel("Reason")).toHaveCount(0);
  await shot(page, "refund-unconfirmed", info.project.name);
  expect(w.calls.filter((entry) => entry.path === `/api/admin/finance/refund/${PAYMENT}`)).toHaveLength(1);

  // The server finished it meanwhile: the page finds out by itself and allows the next refund.
  status = "processed";
  await expect(refund).toContainText("₹100 refunded", { timeout: 25_000 });
  await expect(refund.getByRole("radio", { name: "Full · ₹350" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a partly refunded job still counts as paid: it can be refunded again, and its fare stays closed", async ({ page }) => {
  const world = portalWorld();
  world.replay = { ...world.replay, bill: { ...world.replay.bill, paymentStatus: "partially_refunded" } };
  await openPortal(page, "/admin/requests/5442", { world });
  const panel = page.getByTestId("request-panel");
  await expect(panel.getByRole("button", { name: "Refund" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Change fare" })).toBeDisabled();
});
