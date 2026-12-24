import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { expect, it, vi } from "vitest";
import { PaymentSummaryDialog } from "./PaymentSummaryDialog";

type Props = ComponentProps<typeof PaymentSummaryDialog>;

const bill = { currency: "INR", baseAmount: 100, technicianCharge: 100, taxAmount: 0, platformFeePercent: 0.1, originalPlatformFee: 10, discountAmount: 0, platformFee: 10, paymentFee: 0, totalAmount: 110 };
const open = (props: Partial<Props> = {}) =>
  render(<PaymentSummaryDialog isOpen onClose={vi.fn()} onConfirm={vi.fn()} isProcessing={false} baseAmount={100} technicianFirst="Arun" showCouponSection breakdown={bill} {...props} />);
const row = (label: string | RegExp) => screen.getByText(label, { selector: "dt" }).parentElement;

it("keeps the accepted technician charge and taxes distinct at checkout", () => {
  open({ breakdown: { ...bill, baseAmount: 1260, technicianCharge: 1200, taxAmount: 60, platformFee: 126, originalPlatformFee: 126, paymentFee: 2, totalAmount: 1388 } });
  expect(row("Technician charge")).toHaveTextContent("₹1,200.00");
  expect(row("Taxes")).toHaveTextContent("₹60.00");
  expect(row("To pay")).toHaveTextContent("₹1,388.00");
});

it("shows the fixed online fee as its own line, and none for cash", () => {
  const { unmount } = open({ breakdown: { ...bill, paymentFee: 2, totalAmount: 112 } });
  expect(row("Online payment fee")).toHaveTextContent("Fixed fee for paying through Razorpay₹2.00");
  expect(row("To pay")).toHaveTextContent("₹112.00");
  expect(screen.getByRole("button", { name: "Pay securely" })).toBeEnabled();
  unmount();

  const estimate = open({ breakdown: null, baseAmount: 600 });
  expect(row("Online payment fee")).toHaveTextContent("₹2.00");
  expect(row("To pay")).toHaveTextContent("₹662.00");
  estimate.unmount();

  open({ paymentMethod: "cash", breakdown: { ...bill, paymentFee: 2 } });
  expect(screen.queryByText("Online payment fee")).toBeNull();
});

it("says who confirms the cash instead of claiming the customer does", () => {
  open({ paymentMethod: "cash" });
  expect(screen.getByRole("dialog", { name: "Pay Arun in cash" })).toHaveTextContent("Hand ₹110.00 to Arun. The payment is complete once Arun confirms getting it.");
  expect(screen.getByRole("button", { name: "Pay cash to Arun" })).toBeEnabled();
});

it("uses the offered coupon with one tap", () => {
  const onApplyCoupon = vi.fn();
  open({ onApplyCoupon, couponOffer: { code: "RESQ10", discountPercent: 0.1, maxUses: 2, usesLeft: 1 } });
  fireEvent.click(screen.getByRole("button", { name: /RESQ10 · 10% off the platform fee · 1 use left/ }));
  fireEvent.click(screen.getByRole("button", { name: "Use RESQ10" }));
  expect(onApplyCoupon).toHaveBeenCalledWith("RESQ10");
});

it("shows the saving so the lines add up to the total", () => {
  open({ couponAppliedCode: "RESQ10", breakdown: { ...bill, discountAmount: 1, platformFee: 9, totalAmount: 109 } });
  const rows = within(screen.getByTestId("payment-rows"));
  expect(rows.getByText("Platform fee", { exact: false, selector: "dt" }).parentElement).toHaveTextContent("₹10.00");
  expect(row("Coupon RESQ10")).toHaveTextContent("−₹1.00");
  expect(row("To pay")).toHaveTextContent("₹109.00");
  expect(screen.getByText("You save ₹1.00 on this bill")).toBeInTheDocument();
});

it("cannot be paid or closed twice while it is working or the amounts are not in yet", () => {
  const onClose = vi.fn();
  const { unmount } = open({ isProcessing: true, paymentMethod: "cash", onClose });
  expect(screen.getByRole("button", { name: "Please wait…" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Close bill" })).toBeDisabled();
  fireEvent.keyDown(document.activeElement || document.body, { key: "Escape" });
  expect(onClose).not.toHaveBeenCalled();
  unmount();

  open({ isLoadingBill: true });
  expect(screen.getByRole("button", { name: "Pay securely" })).toBeDisabled();
  expect(screen.getByTestId("payment-total")).toHaveTextContent("…");
});
