import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import PaymentsPage from "./PaymentsPage";

// T-03: every payment opened as "#NaN · Loading", so nobody could be refunded. These run with real (UUID) record IDs.

const REQUEST = "0b7e2c4d-91aa-4f3e-8c2d-6a1b9e7f3c51";
const PAID = "7d1f0a52-3b6c-4d8e-9f20-1a2b3c4d5e6f";
const UNPAID = "91c3b7e4-5a2d-4f60-8b17-c0d1e2f3a4b5";

const api = vi.hoisted(() => ({ getToday: vi.fn(), getPaymentOverview: vi.fn(), getFlaggedPayments: vi.fn(), getPaymentDiagnostics: vi.fn(), getRefundHistory: vi.fn(), refundPayment: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), error: vi.fn() }));
vi.mock("../api/portalApi", async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }));
vi.mock("@/pages/adminExtended/monitor/adminLive", () => ({ useAdminEvents: () => undefined }));
vi.mock("sonner", () => ({ toast }));

const AT = "2026-12-23T06:00:00.000Z";
const row = (over: object = {}) => ({ id: PAID, payment_method: "razorpay", status: "completed", amount: "450.00", platform_fee: "67.00", technician_amount: "383.00", is_settled: 1, created_at: AT, razorpay_order_id: "order_paid", razorpay_payment_id: "pay_real", ...over });
const checksFor = (payments: object[]) => ({
  requestId: REQUEST, generatedAt: AT, request: { id: REQUEST, status: "completed", payment_status: "completed", payment_method: "razorpay", amount: 383, service_type: "car-battery", updated_at: AT },
  payments, invoices: [], technicianDues: [],
  checks: { request_exists: true, paid_status_consistent: true, payment_row_exists_if_paid: true, invoice_exists_if_paid: true, invoice_pdf_present: true, cash_due_record_present: true },
});
const refund = (over: object = {}) => ({ id: "c2d4e6f8-1a3b-4c5d-8e7f-9a0b1c2d3e4f", refundReference: "REFUND-1", amount: 225, technicianAdjustmentAmount: 191.5, status: "processed", reason: "Battery died again", requestedBy: "ops@resqnow.test", createdAt: AT, metadata: null, ...over });
const history = (over: object = {}) => ({ paymentId: PAID, totalAmount: 450, refundedAmount: 0, remainingRefundable: 450, refundStatus: "none", paymentStatus: "completed", paymentMethod: "razorpay", refunds: [], ...over });

const open = (query: string) => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[`/admin/payments${query}`]}><PaymentsPage /></MemoryRouter>
    </QueryClientProvider>,
  );
};
const openRefund = async () => {
  open(`?refund=${REQUEST}`);
  return within(await screen.findByTestId("refund"));
};
const fill = async (form: ReturnType<typeof within>, { amount, reason = "Battery died again" }: { amount?: string; reason?: string }) => {
  if (amount) {
    fireEvent.click(await form.findByRole("radio", { name: "Part" }));
    fireEvent.change(form.getByLabelText("Amount (₹)"), { target: { value: amount } });
  }
  fireEvent.change(await form.findByLabelText("Reason"), { target: { value: reason } });
};

beforeEach(() => {
  vi.clearAllMocks();
  api.getToday.mockResolvedValue({ money: null });
  api.getFlaggedPayments.mockResolvedValue([]);
  api.getPaymentOverview.mockResolvedValue({ generatedAt: AT, stats: {}, records: [{
    payment_id: PAID, service_request_id: REQUEST, payment_method: "razorpay", payment_row_status: "completed", payment_total_amount: "450.00", platform_fee: "67.00", technician_amount: "383.00", is_settled: 1,
    payment_created_at: AT, razorpay_order_id: "order_paid", razorpay_payment_id: "pay_real", request_status: "completed", request_payment_status: "completed", request_payment_method: "razorpay",
    service_type: "car-battery", customer_name: "Harish B", technician_name: "Vijay P", checks: { request_paid_consistent: true, payment_method_consistent: true },
  }] });
  api.getPaymentDiagnostics.mockResolvedValue(checksFor([row()]));
  api.getRefundHistory.mockResolvedValue(history());
});

describe("opening a payment", () => {
  it("a row opens that payment with its details", async () => {
    open("");
    fireEvent.click(await screen.findByRole("row", { name: `Payment for request ${REQUEST}` }));
    const panel = within(await screen.findByTestId("payment-panel"));
    expect(await panel.findByText(/#0B7E2C · ₹450/)).toBeInTheDocument();
    expect(api.getPaymentDiagnostics).toHaveBeenCalledWith(REQUEST);
  });

  it("a wrong link says so and asks the server for nothing", async () => {
    open("?request=not-a-request");
    expect(await screen.findByText(/does not lead to a payment/)).toBeInTheDocument();
    expect(screen.queryByTestId("payment-panel")).toBeNull();
    expect(api.getPaymentDiagnostics).not.toHaveBeenCalled();
  });

  it("says when the payment could not be loaded instead of 'No payment'", async () => {
    api.getPaymentDiagnostics.mockRejectedValue(new Error("Request not found"));
    open(`?refund=${REQUEST}`);
    const panel = within(await screen.findByTestId("payment-panel"));
    expect(await panel.findByText("Request not found")).toBeInTheDocument();
    expect(panel.queryByText("No payment for this request")).toBeNull();
    expect(panel.queryByText("Loading")).toBeNull();
  });
});

describe("refunding", () => {
  it("refunds the payment that was paid, not a newer checkout that was never finished", async () => {
    api.getPaymentDiagnostics.mockResolvedValue(checksFor([row({ id: UNPAID, status: "PENDING", razorpay_payment_id: null }), row()]));
    api.refundPayment.mockResolvedValue({ status: "processed", refundedAmount: 450 });
    const form = await openRefund();
    await fill(form, {});
    fireEvent.click(form.getByRole("button", { name: "Refund ₹450" }));
    fireEvent.click(form.getByRole("button", { name: "Yes, refund ₹450" }));
    await waitFor(() => expect(api.refundPayment).toHaveBeenCalledWith(PAID, expect.objectContaining({ refundAmount: 450, reason: "Battery died again" })));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("₹450 refunded"));
  });

  it("an online payment that was never finished cannot be refunded", async () => {
    api.getPaymentDiagnostics.mockResolvedValue(checksFor([row({ status: "PENDING", razorpay_payment_id: null })]));
    const form = await openRefund();
    expect(await form.findByText(/was not completed/)).toBeInTheDocument();
    expect(form.queryByLabelText("Reason")).toBeNull();
  });

  it("offers no refund while it does not know what was refunded before", async () => {
    api.getRefundHistory.mockRejectedValue(new Error("Failed to fetch refund history."));
    const form = await openRefund();
    expect(await form.findByText("Failed to fetch refund history.")).toBeInTheDocument();
    expect(form.queryByLabelText("Reason")).toBeNull();
  });

  it("does not call an unconfirmed refund done, and blocks another one until it is", async () => {
    api.refundPayment.mockImplementation(async () => {
      api.getRefundHistory.mockResolvedValue(history({ refundedAmount: 225, remainingRefundable: 225, refunds: [refund({ status: "started" })] }));
      return { status: "started", refundedAmount: 225 };
    });
    const form = await openRefund();
    await fill(form, { amount: "225" });
    fireEvent.click(form.getByRole("button", { name: "Refund ₹225" }));
    fireEvent.click(form.getByRole("button", { name: "Yes, refund ₹225" }));
    expect(await form.findByText(/₹225 refund is being sent/)).toBeInTheDocument();
    expect(form.getByText(/finishes it by itself/)).toBeInTheDocument();
    expect(form.queryByLabelText("Reason")).toBeNull();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalled();
  });

  it("a refund that did not go through shows why, and takes nothing from the technician", async () => {
    api.getRefundHistory.mockResolvedValue(history({ refunds: [refund({ status: "failed", metadata: { failure: { reason: "Razorpay did not accept this refund: not enough balance." } } })] }));
    const form = await openRefund();
    expect(await form.findByText(/₹225 refund did not go through/)).toBeInTheDocument();
    expect(form.getByText(/not enough balance/)).toBeInTheDocument();
    expect(form.queryByText(/taken back from the technician/)).toBeNull();
    expect(form.getByLabelText("Reason")).toBeInTheDocument();
  });

  it("after a lost connection, pressing again repeats the same refund instead of starting a second one", async () => {
    api.refundPayment.mockRejectedValueOnce(Object.assign(new Error("timeout of 60000ms exceeded"), { answered: false }));
    const form = await openRefund();
    await fill(form, { amount: "225" });
    fireEvent.click(form.getByRole("button", { name: "Refund ₹225" }));
    fireEvent.click(form.getByRole("button", { name: "Yes, refund ₹225" }));
    expect(await form.findByText(/did not answer/)).toBeInTheDocument();
    expect(form.queryByText(/timeout of/)).toBeNull();

    api.refundPayment.mockResolvedValue({ status: "processed", refundedAmount: 225 });
    fireEvent.click(form.getByRole("button", { name: "Yes, refund ₹225" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const keys = api.refundPayment.mock.calls.map(([, body]) => body.idempotencyKey);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);

    // A later refund of the same amount is a new one.
    await fill(form, {});
    fireEvent.click(await form.findByRole("button", { name: "Refund ₹225" }));
    fireEvent.click(form.getByRole("button", { name: "Yes, refund ₹225" }));
    await waitFor(() => expect(api.refundPayment).toHaveBeenCalledTimes(3));
    expect(api.refundPayment.mock.calls[2][1].idempotencyKey).not.toBe(keys[0]);
  });

  it("shows the server's reason when a refund is refused", async () => {
    api.refundPayment.mockRejectedValue(Object.assign(new Error("Technician wallet balance is insufficient to reverse this refund automatically."), { answered: true }));
    const form = await openRefund();
    await fill(form, {});
    fireEvent.click(form.getByRole("button", { name: "Refund ₹450" }));
    fireEvent.click(form.getByRole("button", { name: "Yes, refund ₹450" }));
    expect(await form.findByText(/Technician wallet balance is insufficient/)).toBeInTheDocument();
  });

  it("shows the exact amount when it has paise", async () => {
    api.getRefundHistory.mockResolvedValue(history({ totalAmount: 449.5, remainingRefundable: 449.5 }));
    const form = await openRefund();
    await fill(form, {});
    expect(form.getByRole("button", { name: "Refund ₹449.50" })).toBeEnabled();
    fireEvent.click(form.getByRole("radio", { name: "Part" }));
    fireEvent.change(form.getByLabelText("Amount (₹)"), { target: { value: "450" } });
    expect(form.getByRole("button", { name: /^Refund ₹450/ })).toBeDisabled();
  });
});
