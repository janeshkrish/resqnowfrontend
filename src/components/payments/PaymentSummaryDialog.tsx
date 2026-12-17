import { useEffect, useId, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { formatTrackingMoney } from "@/lib/customerTracking";
import { cn } from "@/lib/utils";

type PaymentBreakdown = {
  baseAmount: number;
  technicianCharge?: number;
  taxAmount?: number;
  platformFeePercent: number;
  originalPlatformFee: number;
  discountAmount: number;
  platformFee: number;
  paymentFeePercent?: number;
  paymentFee?: number;
  paymentMode?: "cash" | "upi" | null;
  totalAmount: number;
  currency?: string;
};

type CouponMessage = {
  tone: "success" | "error" | "info";
  text: string;
};

/** The coupon on offer, so it can be used with one tap instead of typed. */
export type PaymentCouponOffer = {
  code: string;
  /** e.g. 0.1 for 10% off the platform fee */
  discountPercent: number;
  maxUses: number;
  usesLeft: number | null;
};

/** What the bill is for. */
export type PaymentJob = {
  title: string;
  line: string;
  art: string;
  priceLocked?: boolean;
};

interface PaymentSummaryDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  baseAmount: number | string;
  isProcessing: boolean;
  /** The amounts for this way of paying are still on their way from the server. */
  isLoadingBill?: boolean;
  paymentMethod?: "online" | "cash";
  platformFeePercent?: number;
  paymentFeePercent?: number;
  currency?: string;
  breakdown?: PaymentBreakdown | null;
  technicianFirst?: string;
  job?: PaymentJob | null;
  showCouponSection?: boolean;
  couponCodeInput?: string;
  onCouponCodeInputChange?: (value: string) => void;
  onApplyCoupon?: (code: string) => void;
  onRemoveCoupon?: () => void;
  isApplyingCoupon?: boolean;
  couponAppliedCode?: string | null;
  couponOffer?: PaymentCouponOffer | null;
  couponMessage?: CouponMessage | null;
}

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const percent = (value: number) => `${Math.round(value * 100)}%`;
const pick = (value: unknown, fallback: number) =>
  value != null && Number.isFinite(Number(value)) ? Number(value) : fallback;

/** The bill: what the customer pays, one coupon row, one button. */
export function PaymentSummaryDialog({
  isOpen,
  onClose,
  onConfirm,
  baseAmount,
  isProcessing,
  isLoadingBill = false,
  paymentMethod = "online",
  platformFeePercent = 0.1,
  paymentFeePercent = 0.02,
  currency = "INR",
  breakdown = null,
  technicianFirst = "your technician",
  job = null,
  showCouponSection = false,
  couponCodeInput = "",
  onCouponCodeInputChange,
  onApplyCoupon,
  onRemoveCoupon,
  isApplyingCoupon = false,
  couponAppliedCode = null,
  couponOffer = null,
  couponMessage = null,
}: PaymentSummaryDialogProps) {
  const isCash = paymentMethod === "cash";
  const codeId = useId();
  const errorId = useId();
  const [isCouponOpen, setIsCouponOpen] = useState(false);
  useEffect(() => {
    if (!isOpen) setIsCouponOpen(false);
  }, [isOpen]);

  // Without amounts from the server, work them out from the service price.
  const base = pick(breakdown?.baseAmount, Math.max(0, Number(baseAmount) || 0));
  const tax = Math.max(0, pick(breakdown?.taxAmount, 0));
  const technicianCharge = pick(breakdown?.technicianCharge, Math.max(0, base - tax));
  const feePercent = pick(breakdown?.platformFeePercent, platformFeePercent);
  const originalPlatformFee = pick(breakdown?.originalPlatformFee, roundMoney(base * feePercent));
  const discount = Math.max(0, pick(breakdown?.discountAmount, 0));
  const platformFee = pick(breakdown?.platformFee, roundMoney(originalPlatformFee - discount));
  const gatewayPercent = pick(breakdown?.paymentFeePercent, paymentFeePercent);
  const gatewayFee = isCash ? 0 : pick(breakdown?.paymentFee, roundMoney(base * gatewayPercent));
  const total = pick(breakdown?.totalAmount, roundMoney(base + platformFee + gatewayFee));
  const money = (amount: number) => formatTrackingMoney(amount, breakdown?.currency || currency);
  const totalLabel = isLoadingBill ? "…" : money(total);

  const isApplied = Boolean(couponAppliedCode) && discount > 0;
  const couponError = couponMessage?.tone === "error" ? couponMessage.text : null;
  const showCouponField = !isApplied && (isCouponOpen || Boolean(couponError));
  const typedCode = couponCodeInput.trim();
  const isLocked = isProcessing || isApplyingCoupon;

  const apply = (code: string) => {
    if (!code || isLocked) return;
    setIsCouponOpen(true);
    onApplyCoupon?.(code);
  };
  const offerText = couponOffer
    ? [
        couponOffer.code,
        `${percent(couponOffer.discountPercent)} off the platform fee`,
        couponOffer.usesLeft != null ? `${couponOffer.usesLeft} ${couponOffer.usesLeft === 1 ? "use" : "uses"} left` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "Have a code? Add it here";

  const title = isCash ? `Pay ${technicianFirst} in cash` : "Review and pay";

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={(open) => !isProcessing && !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="lt-scrim" />
        <DialogPrimitive.Content
          className="lt bl-sheet"
          data-testid="payment-bill"
          aria-describedby={undefined}
          aria-busy={isProcessing || isLoadingBill}
        >
          <div className="bl-grab" aria-hidden="true" />
          <div className="bl-body">
            <div className="bl-head">
              <div>
                <p className="bl-kicker">{isCash ? "Pay in cash" : "Pay online"}</p>
                <DialogPrimitive.Title className="bl-title">{title}</DialogPrimitive.Title>
              </div>
              <button type="button" className="bl-close" aria-label="Close bill" onClick={onClose} disabled={isProcessing}>
                <MaterialSymbol name="close" />
              </button>
            </div>

            {job ? (
              <div className="bl-job" data-testid="payment-job">
                <span className="bl-thumb">
                  <img src={job.art} alt="" draggable={false} />
                </span>
                <div>
                  <b>{job.title}</b>
                  <span>{job.line}</span>
                </div>
                {job.priceLocked ? (
                  <span className="bl-lock">
                    <MaterialSymbol name="verified_user" />
                    Price locked
                  </span>
                ) : null}
              </div>
            ) : null}

            <div>
              <h3 className="bl-h">Bill details</h3>
              <dl className={cn("bl-bill", isLoadingBill && "is-loading")} data-testid="payment-rows">
                <div>
                  <dt>Technician charge</dt>
                  <dd>{money(technicianCharge)}</dd>
                </div>
                {tax > 0 ? (
                  <div>
                    <dt>Taxes</dt>
                    <dd>{money(tax)}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>
                    Platform fee
                    <small>{percent(feePercent)} convenience and support fee</small>
                  </dt>
                  <dd>{money(discount > 0 ? originalPlatformFee : platformFee)}</dd>
                </div>
                {gatewayFee > 0 ? (
                  <div>
                    <dt>
                      Online payment fee
                      <small>{gatewayPercent > 0 ? `${percent(gatewayPercent)}, for paying through Razorpay` : "Fixed fee for paying through Razorpay"}</small>
                    </dt>
                    <dd>{money(gatewayFee)}</dd>
                  </div>
                ) : null}
                {discount > 0 ? (
                  <div className="is-save">
                    <dt>{couponAppliedCode ? `Coupon ${couponAppliedCode}` : "Coupon discount"}</dt>
                    <dd>−{money(discount)}</dd>
                  </div>
                ) : null}
                <div className="is-total">
                  <dt>To pay</dt>
                  <dd>{totalLabel}</dd>
                </div>
              </dl>
            </div>

            {showCouponSection && isApplied ? (
              <div className="bl-offer is-applied" role="status">
                <span className="bl-tile">
                  <MaterialSymbol name="check_circle" />
                </span>
                <span className="bl-offer-text">
                  <b>{couponAppliedCode} applied</b>
                  <span>You save {money(discount)} on this bill</span>
                </span>
                <button
                  type="button"
                  className="bl-remove"
                  aria-label={`Remove coupon ${couponAppliedCode}`}
                  disabled={isLocked}
                  onClick={() => {
                    setIsCouponOpen(false);
                    onRemoveCoupon?.();
                  }}
                >
                  Remove
                </button>
              </div>
            ) : null}

            {showCouponSection && !isApplied && !showCouponField ? (
              <button type="button" className="bl-offer" disabled={isLocked} onClick={() => setIsCouponOpen(true)}>
                <span className="bl-tile">
                  <MaterialSymbol name="sell" />
                </span>
                <span className="bl-offer-text">
                  <b>Apply a coupon</b>
                  <span>{offerText}</span>
                </span>
                <span className="bl-add">Add</span>
              </button>
            ) : null}

            {showCouponSection && showCouponField ? (
              <form
                className="bl-coupon"
                onSubmit={(event) => {
                  event.preventDefault();
                  apply(typedCode);
                }}
              >
                <div className="bl-row">
                  <div className={cn("bl-field", couponError && "is-bad")}>
                    <label htmlFor={codeId}>Coupon code</label>
                    <input
                      id={codeId}
                      value={couponCodeInput}
                      placeholder="Enter code"
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      enterKeyHint="done"
                      disabled={isLocked}
                      aria-invalid={Boolean(couponError)}
                      aria-describedby={couponError ? errorId : undefined}
                      onChange={(event) => {
                        setIsCouponOpen(true);
                        onCouponCodeInputChange?.(event.target.value.toUpperCase());
                      }}
                    />
                  </div>
                  <button type="submit" className="bl-apply lt-press" aria-label="Apply coupon" aria-busy={isApplyingCoupon} disabled={!typedCode || isLocked}>
                    {isApplyingCoupon ? <i aria-hidden="true" /> : "Apply"}
                  </button>
                </div>
                {couponError ? (
                  <p className="bl-err" id={errorId} role="alert">
                    {couponError}
                  </p>
                ) : null}
                {couponOffer && !couponError ? (
                  <button type="button" className="bl-try" aria-label={`Use ${couponOffer.code}`} disabled={isLocked} onClick={() => apply(couponOffer.code)}>
                    <span className="bl-code">{couponOffer.code}</span>
                    <span>
                      {percent(couponOffer.discountPercent)} off the platform fee on your first {couponOffer.maxUses} services
                    </span>
                    <span className="bl-add">Use</span>
                  </button>
                ) : null}
              </form>
            ) : null}

            <p className={cn("bl-note", !isCash && "is-safe")}>
              <MaterialSymbol name={isCash ? "payments" : "lock"} />
              <span>
                {isCash
                  ? `Hand ${isLoadingBill ? "the cash" : money(total)} to ${technicianFirst}. The payment is complete once ${technicianFirst} confirms getting it.`
                  : "Paid securely through Razorpay: UPI, cards or net banking."}
              </span>
            </p>
          </div>

          <div className="bl-foot">
            <div className="bl-sum" data-testid="payment-total">
              <b>{totalLabel}</b>
              <span>{isCash ? `Cash to ${technicianFirst}` : "Total, paid online"}</span>
            </div>
            <button
              type="button"
              className={cn("bl-go lt-press", isCash && "is-cash", isProcessing && "is-busy")}
              onClick={onConfirm}
              disabled={isLocked || isLoadingBill}
            >
              {isProcessing ? <i aria-hidden="true" /> : isCash ? null : <MaterialSymbol name="lock" />}
              {isProcessing ? (isCash ? "Please wait…" : "Opening payment…") : isCash ? `Pay cash to ${technicianFirst}` : "Pay securely"}
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
