import { shortId } from "@/lib/recordId";
import { useState, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useLocation, useParams, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";

import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { toast } from "@/components/ui/sonner";
import PageLoading from "@/components/loading/PageLoading";
import { RequestUnavailable } from "@/components/user/tracking/RequestUnavailable";
import { useNearbySearchTechnicians } from "@/hooks/useNearbySearchTechnicians";
import { useRealtimeServiceRequest } from "@/hooks/useRealtimeServiceRequest";
import { apiFetch } from "@/lib/api";
import { sendReview } from "@/lib/reviews";
import { readCashReceiptIntent, type CashReceiptIntent } from "@/lib/cashReceipt";
import { PaymentSummaryDialog, type PaymentCouponOffer } from "@/components/payments/PaymentSummaryDialog";
import MaterialSymbol from "@/components/home/MaterialSymbol";
import LiveTrackingMap from "@/components/user/LiveTrackingMap";
import {
  TrackingCard,
  TrackingDetails,
  TrackingStrip,
  type TrackingBill,
  type TrackingCardProps,
  type TrackingLiveChip,
} from "@/components/user/tracking/TrackingCard";
import { TrackingCancelDialog, TrackingHelpDialog } from "@/components/user/tracking/TrackingDialogs";
import { RequestSentOverlay } from "@/components/user/tracking/RequestSentOverlay";
import { useTrackingSheet } from "@/components/user/tracking/useTrackingSheet";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePricingConfig } from "@/hooks/usePricingConfig";
import { routePolylineFromMetadata } from "@/lib/geo";
import {
  canCustomerCancel,
  canResizeTrackingSheet,
  firstName,
  formatTrackingMoney,
  freshnessText,
  isCancelClosed,
  staleLocationNotice,
  technicianInitials,
  trackingHeadline,
  trackingPhase,
  trackingSteps,
  trackingStripHeadline,
  vehicleArt,
} from "@/lib/customerTracking";
import {
  findingArt,
  findingCopy,
  findingLines,
  hasSeenRequestSent,
  markRequestSentSeen,
  sentNextLine,
} from "@/lib/findingTechnician";
import { distanceMeters, etaBasisLabel, formatEtaDuration, usableLiveEta } from "@/lib/liveEta";
import { serviceName, serviceOf } from "@/lib/services";
import { formatClockTime } from "@/lib/technicianArrival";
import { trackingMapModeFromSheetSnap } from "@/lib/trackingMapMode";
import { useTripLiveUpdate } from "@/lib/tripUpdates";
import {
  resolveServiceRequestPaymentDetails,
  isServicePaymentFinalized,
  hasAcceptedCustomerPricing,
  SERVICE_REQUEST_PLATFORM_FEE_PERCENT,
  SERVICE_REQUEST_RAZORPAY_FEE,
  normalizeServiceRequestPaymentMode,
} from "@/utils/serviceRequestPayment";

type MapLocation = { lat: number; lng: number };

// Shown when dispatch ran out of technicians (the request is still "pending").
const NO_TECHNICIAN_TITLE = "No technician free right now";
const NO_TECHNICIAN_LINES: [string, string] = [
  "Everyone nearby is busy or offline.",
  "Try again, or cancel this request.",
];

const normalizeMapCoordinate = (value: unknown): number | null => {
  if (value == null) return null;
  if (typeof value === "string" && value.trim() === "") return null;

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const buildMapLocation = (latValue: unknown, lngValue: unknown): MapLocation | null => {
  const lat = normalizeMapCoordinate(latValue);
  const lng = normalizeMapCoordinate(lngValue);
  return lat === null || lng === null ? null : { lat, lng };
};

const STATUS_COPY: Record<string, { title: string; subtitle: string }> = {
  pending: {
    title: "Finding a nearby technician",
    subtitle: "We are matching your request with the best partner in your area."
  },
  assigned: {
    title: "Technician assigned",
    subtitle: "Your partner has accepted the job and is preparing to move."
  },
  accepted: {
    title: "Technician accepted",
    subtitle: "Your partner is getting ready to move toward pickup."
  },
  en_route_pickup: {
    title: "Technician is heading to pickup",
    subtitle: "Live location is active while your towing partner reaches the vehicle."
  },
  arrived_pickup: {
    title: "Technician reached pickup",
    subtitle: "Please meet the partner and confirm vehicle handover details."
  },
  vehicle_loaded: {
    title: "Vehicle loaded",
    subtitle: "Your vehicle is secured and ready for towing."
  },
  enroute_drop: {
    title: "Tow in progress",
    subtitle: "Your vehicle is being moved to the drop location."
  },
  arrived_drop: {
    title: "Reached drop location",
    subtitle: "The tow has arrived. Final service confirmation is next."
  },
  service_completed: {
    title: "Service completed",
    subtitle: "Complete payment to close this towing request."
  },
  "en-route": {
    title: "Technician is on the way",
    subtitle: "Keep your phone available. Live location is now active."
  },
  arrived: {
    title: "Technician has arrived",
    subtitle: "Please meet the partner and confirm your vehicle details."
  },
  "in-progress": {
    title: "Service in progress",
    subtitle: "Repair work has started. You can track progress from this screen."
  },
  payment_pending: {
    title: "Service done, payment pending",
    subtitle: "Complete payment to close this request and get your receipt."
  },
  completed: {
    title: "Service completed",
    subtitle: "Final payment is pending before we close this request."
  },
  paid: {
    title: "Payment completed",
    subtitle: "Your request is fully completed. Thank you for choosing ResQNow."
  },
  closed: {
    title: "Request closed",
    subtitle: "This towing request is closed. Thank you for choosing ResQNow."
  },
  cancelled: {
    title: "Request cancelled",
    subtitle: "This request is cancelled. You can create a new request anytime."
  }
};

const formatDisplayLabel = (value: string | null | undefined) =>
  String(value || "")
    .trim()
    .replace(/[_-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const normalizeRequestStatus = (value: unknown) => {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "technician_assigned") return "assigned";
  if (raw === "on_the_way" || raw === "on-the-way" || raw === "en_route") return "en-route";
  if (raw === "service_started" || raw === "service-started" || raw === "service started") return "in-progress";
  if (raw === "processing") return "in-progress";
  if (raw === "awaiting_payment") return "payment_pending";
  if (raw === "in_progress") return "in-progress";
  if (raw === "en-route-pickup" || raw === "en route pickup") return "en_route_pickup";
  if (raw === "arrived-pickup" || raw === "arrived pickup") return "arrived_pickup";
  if (raw === "vehicle-loaded" || raw === "vehicle loaded") return "vehicle_loaded";
  if (raw === "tow_started" || raw === "tow-started" || raw === "tow started" || raw === "start_tow" || raw === "start tow") return "enroute_drop";
  if (raw === "en_route_drop" || raw === "en-route-drop" || raw === "en route drop") return "enroute_drop";
  if (raw === "arrived-drop" || raw === "arrived drop") return "arrived_drop";
  if (raw === "service-completed" || raw === "service completed") return "service_completed";
  if (raw === "job_closed" || raw === "job-closed") return "closed";
  return raw || "pending";
};

const normalizeRequestPaymentStatus = (value: unknown) => {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "completed" || raw === "paid") return "paid";
  return raw || "pending";
};

type PaymentQuoteResponse = {
  success?: boolean;
  breakdown?: {
    currency?: string;
    payment_mode?: "cash" | "upi" | null;
    base_amount?: number;
    tax_amount?: number;
    platform_fee_percent?: number;
    original_platform_fee?: number;
    discount_amount?: number;
    platform_fee?: number;
    payment_fee_percent?: number;
    payment_fee?: number;
    razorpay_fee?: number;
    total_amount?: number;
    final_amount?: number;
  };
  coupon?: {
    active?: boolean;
    configured_code?: string;
    entered_code?: string;
    applied_coupon_code?: string | null;
    is_applied?: boolean;
    reason?: string | null;
    discount_percent?: number;
    max_uses_per_user?: number;
    completed_services_count?: number;
    reserved_coupon_count?: number;
    remaining_eligible_uses?: number;
  };
};

type CouponMessageState = {
  tone: "success" | "error" | "info";
  text: string;
};

/** Why a code was refused, in plain words. */
const couponRefusal = (code: string, coupon?: PaymentQuoteResponse["coupon"]) => {
  if (coupon?.active === false) return "Coupons are not available right now. Your bill has not changed.";
  if (coupon?.configured_code && coupon.configured_code.toUpperCase() !== code) {
    return `${code} is not a valid code. Check it and try again.`;
  }
  if (coupon?.remaining_eligible_uses === 0 && coupon.max_uses_per_user) {
    return `${code} is only for your first ${coupon.max_uses_per_user} services, so it can’t be used on this bill.`;
  }
  return coupon?.reason || "This code could not be applied.";
};

const RequestTracking = () => {
  const params = useParams<{ requestId?: string; serviceId?: string }>();
  const requestId = params.requestId || params.serviceId || "";
  const navigate = useNavigate();
  const location = useLocation();
  // Straight from the request form: the request-sent moment plays once, over the page while it loads.
  const [showRequestSent, setShowRequestSent] = useState(
    () => Boolean((location.state as { requestSent?: boolean } | null)?.requestSent) && !hasSeenRequestSent(requestId),
  );
  useEffect(() => {
    if (showRequestSent) markRequestSentSeen(requestId);
  }, [showRequestSent, requestId]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showPayment, setShowPayment] = useState(false);
  const [showPaymentSummary, setShowPaymentSummary] = useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<"online" | "cash">("online");
  const [paymentQuote, setPaymentQuote] = useState<PaymentQuoteResponse | null>(null);
  const [isEmergencyDialogOpen, setIsEmergencyDialogOpen] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [isFetchingQuote, setIsFetchingQuote] = useState(false);
  const [couponCodeInput, setCouponCodeInput] = useState("");
  const [appliedCouponCode, setAppliedCouponCode] = useState<string | null>(null);
  const [couponMessage, setCouponMessage] = useState<CouponMessageState | null>(null);
  const [isUpdatingCoupon, setIsUpdatingCoupon] = useState(false);
  const [finalAmount, setFinalAmount] = useState<number | null>(null);
  const [viewportHeight, setViewportHeight] = useState(0);
  const reduceMotion = useReducedMotion();

  const isMobile = useIsMobile();
  const { data: pricingConfig } = usePricingConfig();
  const currency = String(pricingConfig?.currency || "INR").toUpperCase();

  const realtimeOptions = useMemo(
    () => ({
      onStatusChange: (oldStatus: string | null, newStatus: string | null) => {
        console.log(`Status changed from ${oldStatus} to ${newStatus}`);
      },
      onTechnicianAssigned: () => {
        console.log("Technician assigned");
      }
    }),
    []
  );

  const { request, technician, isLoading, loadError, isConnected, trackingFreshness, refresh } = useRealtimeServiceRequest(
    requestId,
    realtimeOptions
  );
  const effectiveTrackingFreshness = trackingFreshness ?? (isConnected ? "LIVE" : "RECONNECTING");

  useEffect(() => {
    function compute() {
      if (!request?.started_at) {
        setElapsedSeconds(0);
        return;
      }
      const start = new Date(request.started_at).getTime();
      const end = request.completed_at ? new Date(request.completed_at).getTime() : Date.now();
      const secs = Math.max(0, Math.floor((end - start) / 1000));
      setElapsedSeconds(secs);
    }

    compute();
    const id = setInterval(compute, 1000);
    return () => clearInterval(id);
  }, [request?.started_at, request?.completed_at, request?.status]);

  useEffect(() => {
    const status = normalizeRequestStatus(request?.status);
    const paymentStatus = normalizeRequestPaymentStatus(request?.payment_status);
    // Payment is asked for only while the job awaits it. "completed" means settled (the server refuses
    // to take payment for it), and a live update can bring that status before the payment status.
    if (status === "payment_pending" && paymentStatus === "pending") {
      setShowPayment(true);
      return;
    }
    setShowPayment(false);
  }, [request?.status, request?.payment_status]);

  useEffect(() => {
    setPaymentQuote(null);
    setCouponCodeInput("");
    setAppliedCouponCode(null);
    setCouponMessage(null);
  }, [request?.id]);

  useEffect(() => {
    if (!isMobile) return;

    const updateViewportHeight = () => {
      const nextHeight = Math.round(window.visualViewport?.height || window.innerHeight);
      setViewportHeight(nextHeight);
    };

    const visualViewport = window.visualViewport;
    updateViewportHeight();
    window.addEventListener("resize", updateViewportHeight);
    visualViewport?.addEventListener("resize", updateViewportHeight);
    visualViewport?.addEventListener("scroll", updateViewportHeight);
    return () => {
      window.removeEventListener("resize", updateViewportHeight);
      visualViewport?.removeEventListener("resize", updateViewportHeight);
      visualViewport?.removeEventListener("scroll", updateViewportHeight);
    };
  }, [isMobile]);

  const selectedBackendPaymentMode = selectedPaymentMethod === "cash" ? "cash" : "upi";
  // Cash the customer has chosen and the technician has not confirmed yet. The request carries it, so it
  // survives a reload; until the request is read again, the answer to the choice itself stands in.
  const [justChosenCash, setJustChosenCash] = useState<CashReceiptIntent | null>(null);
  useEffect(() => setJustChosenCash(null), [request]);
  const cashIntent = readCashReceiptIntent(request) ?? justChosenCash;
  const cashChosen = Boolean(cashIntent);
  /** The way of paying the card itself is about, when no bill is open. */
  const cardPaymentMethod = cashChosen ? "cash" : "online";
  useEffect(() => {
    if (!showPaymentSummary) setSelectedPaymentMethod(cardPaymentMethod);
    // Only a change of the choice moves the card; opening a bill picks its own method.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardPaymentMethod]);
  // Only the newest answer counts: switching between online and cash can leave an older one on its way.
  const latestQuoteRef = useRef(0);

  const fetchPaymentQuote = async (
    couponCode: string | null = null,
    {
      showFeedback = false,
      preserveExistingApplied = true,
      paymentMode = selectedBackendPaymentMode,
    }: { showFeedback?: boolean; preserveExistingApplied?: boolean; paymentMode?: "cash" | "upi" } = {}
  ) => {
    if (!request?.id) return null;
    const quoteNumber = ++latestQuoteRef.current;
    const isLatest = () => quoteNumber === latestQuoteRef.current;
    setIsFetchingQuote(true);

    try {
      const payload: Record<string, unknown> = {
        requestId: request.id,
        preserveExistingApplied,
        paymentMode,
      };
      const normalizedCoupon = String(couponCode || "").trim().toUpperCase();
      if (normalizedCoupon) {
        payload.couponCode = normalizedCoupon;
      }

      const res = await apiFetch(`/api/payments/quote`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => ({}))) as PaymentQuoteResponse & { error?: string };

      if (res.status === 409 && /already paid/i.test(String(body?.error || ""))) {
        // Settled meanwhile (cash confirmed, or the payment went through): show where things stand.
        setShowPayment(false);
        refresh();
        return null;
      }
      if (!res.ok) {
        throw new Error(body?.error || "Failed to fetch payment quote");
      }

      if (!isLatest()) return body;
      setPaymentQuote(body);

      const backendAppliedCode = String(body?.coupon?.applied_coupon_code || "")
        .trim()
        .toUpperCase();
      if (backendAppliedCode) {
        setAppliedCouponCode(backendAppliedCode);
        setCouponCodeInput(backendAppliedCode);
      } else if (!preserveExistingApplied) {
        setAppliedCouponCode(null);
      }

      if (showFeedback) {
        if (normalizedCoupon && backendAppliedCode) {
          setCouponMessage({
            tone: "success",
            text: `${backendAppliedCode} applied. Platform fee discount added.`,
          });
        } else if (normalizedCoupon && !backendAppliedCode) {
          setCouponMessage({
            tone: "error",
            text: couponRefusal(normalizedCoupon, body?.coupon),
          });
        } else if (!normalizedCoupon) {
          setCouponMessage({
            tone: "info",
            text: "Coupon removed. Pricing updated.",
          });
        }
      }

      return body;
    } catch (error) {
      console.error("Payment quote error:", error);
      if (showFeedback && isLatest()) {
        setCouponMessage({ tone: "error", text: "We could not update the bill. Check your connection and try again." });
      }
      return null;
    } finally {
      if (isLatest()) setIsFetchingQuote(false);
    }
  };

  useEffect(() => {
    if (!showPayment || !request?.id) return;
    void fetchPaymentQuote(appliedCouponCode, {
      showFeedback: false,
      preserveExistingApplied: true,
      paymentMode: selectedBackendPaymentMode,
    });
    // Deliberately excluding appliedCouponCode to avoid repeated background refetch loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPayment, request?.id, selectedBackendPaymentMode]);

  useEffect(() => {
    if (!showPaymentSummary || !request?.id) return;
    void fetchPaymentQuote(appliedCouponCode, {
      showFeedback: false,
      preserveExistingApplied: true,
      paymentMode: selectedBackendPaymentMode,
    });
    // Deliberately excluding appliedCouponCode to avoid repeated dialog refetch loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPaymentSummary, request?.id, selectedBackendPaymentMode]);

  const handleOnlinePaymentClick = () => {
    setSelectedPaymentMethod("online");
    setCouponMessage(null);
    setShowPaymentSummary(true);
  };

  const handleCashPaymentClick = () => {
    setSelectedPaymentMethod("cash");
    setCouponMessage(null);
    setShowPaymentSummary(true);
  };

  // Closing a bill puts the card back on its own price: online, or cash once that has been chosen.
  const closePaymentSummary = () => {
    setShowPaymentSummary(false);
    setSelectedPaymentMethod(cardPaymentMethod);
    setCouponMessage(null);
  };

  const handleApplyCoupon = async (enteredCode: string) => {
    const code = enteredCode.trim().toUpperCase();
    if (!code) return;
    setCouponCodeInput(code);
    setCouponMessage(null);
    setIsUpdatingCoupon(true);
    await fetchPaymentQuote(code, { showFeedback: true, preserveExistingApplied: false });
    setIsUpdatingCoupon(false);
  };

  const handleRemoveCoupon = async () => {
    setCouponCodeInput("");
    setAppliedCouponCode(null);
    setIsUpdatingCoupon(true);
    await fetchPaymentQuote(null, { showFeedback: true, preserveExistingApplied: false });
    setIsUpdatingCoupon(false);
  };

  const handleConfirmPayment = async () => {
    if (selectedPaymentMethod === "online") {
      await proceedWithOnlinePayment();
    } else {
      await proceedWithCashPayment();
    }
  };

  const ensureRazorpayLoaded = async () => {
    if ((window as any).Razorpay) return true;
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Failed to load Razorpay SDK"));
      document.body.appendChild(script);
    });
    return !!(window as any).Razorpay;
  };

  const proceedWithOnlinePayment = async () => {
    if (!request) return;
    setIsProcessingPayment(true);
    let choiceReplaced = false;

    const pollPaymentStatus = async (targetRequestId: string) => {
      const maxAttempts = 40;
      const pollIntervalMs = 3000;

      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        try {
          const statusRes = await apiFetch(`/api/service-requests/${targetRequestId}`, {
            method: "GET",
            cache: "no-store",
          });
          const statusBody = await statusRes.json().catch(() => ({}));
          if (isServicePaymentFinalized(statusBody)) {
            return true;
          }
        } catch (pollError) {
          console.error("Payment status polling error:", pollError);
        }

        await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      }

      return false;
    };

    try {
      const normalizedCouponCode = String(appliedCouponCode || "").trim().toUpperCase();
      const orderRes = await apiFetch(`/api/payments/create-order`, {
        method: "POST",
        body: JSON.stringify({
          requestId: request.id,
          couponCode: normalizedCouponCode || undefined,
        })
      });

      if (!orderRes.ok) {
        const errBody = await orderRes.json().catch(() => ({}));
        if (errBody?.coupon?.reason) {
          setCouponMessage({ tone: "error", text: couponRefusal(normalizedCouponCode, errBody.coupon) });
        }
        if (normalizedCouponCode) {
          await fetchPaymentQuote(normalizedCouponCode, {
            showFeedback: false,
            preserveExistingApplied: false,
          });
        }
        throw new Error(errBody?.error || "Failed to create payment order");
      }
      const orderData = await orderRes.json();
      // The server has now moved the request to online payment, even if Razorpay is closed without paying.
      choiceReplaced = cashChosen;
      setJustChosenCash(null);
      const keyId = orderData.key_id || import.meta.env.VITE_RAZORPAY_KEY_ID;
      if (!keyId) {
        throw new Error("Razorpay key is not configured");
      }

      const sdkReady = await ensureRazorpayLoaded();
      if (!sdkReady) {
        throw new Error("Razorpay SDK not available");
      }

      const options = {
        key: keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "ResQNow",
        description: `Payment for Service #${shortId(request.id)}`,
        order_id: orderData.id,
        handler: async (response: any) => {
          try {
            const verifyRes = await apiFetch(`/api/payments/confirm`, {
              method: "POST",
              cache: "no-store",
              body: JSON.stringify({
                requestId: request.id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature
              })
            });

            const verifyBody = await verifyRes.json().catch(() => ({}));

            if (verifyRes.ok) {
              const isImmediatelyConfirmed = isServicePaymentFinalized(verifyBody);

              if (!isImmediatelyConfirmed) {
                toast.info("Payment received. Verifying final status...");
              }

              const isConfirmed = isImmediatelyConfirmed || (await pollPaymentStatus(String(request.id)));

              if (isConfirmed) {
                const formattedTotal =
                  Number(orderData.total_amount || Number(orderData.amount || 0) / 100).toFixed(2);
                toast.success("Payment successful", {
                  description: `${currency} ${formattedTotal}`
                });
                setShowPayment(false);
                setShowPaymentSummary(false);
                refresh();
              } else {
                toast.warning("Payment is processing. Please refresh in a few seconds.");
              }
            } else {
              console.error("Payment confirmation failed:", verifyBody);
              toast.error(verifyBody?.error || "Payment verification failed.");
            }
          } catch (err) {
            const errMsg = (err as any).message || "Error verifying payment.";
            console.error("Payment verification failed:", err);
            toast.error(errMsg);
          } finally {
            setIsProcessingPayment(false);
          }
        },
        theme: { color: "#ea580c" },
        modal: {
          ondismiss: () => {
            setIsProcessingPayment(false);
            if (choiceReplaced) refresh();
          }
        }
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.open();
      setShowPaymentSummary(false);
    } catch (error: any) {
      console.error("Online payment error:", error);
      toast.error(error.message || "Payment initialization failed.");
      setIsProcessingPayment(false);
      if (choiceReplaced) refresh();
    }
  };

  const proceedWithCashPayment = async () => {
    if (!request) return;
    setIsProcessingPayment(true);

    try {
      const normalizedCouponCode = String(appliedCouponCode || "").trim().toUpperCase();
      const res = await apiFetch(`/api/payments/cash`, {
        method: "POST",
        body: JSON.stringify({
          requestId: request.id,
          couponCode: normalizedCouponCode || undefined,
        })
      });

      const body = await res.json().catch(() => ({}));

      if (res.ok) {
        if (body.pendingReceipt) {
          // Still unpaid, so the card stays on payment and says what is left to do.
          toast.info("Cash selected. Your technician must confirm receipt.");
          setJustChosenCash(body.cash_intent ?? null);
        } else if (body.alreadyPaid) {
          toast.success("Cash payment already confirmed");
          setShowPayment(false);
        } else { toast.error("Cash receipt is still pending. Refresh the request."); return; }
        setShowPaymentSummary(false);
        refresh();
      } else {
        console.error("Cash payment backend failure:", body);
        if (body?.coupon?.reason) {
          setCouponMessage({ tone: "error", text: couponRefusal(normalizedCouponCode, body.coupon) });
        }
        if (normalizedCouponCode) {
          await fetchPaymentQuote(normalizedCouponCode, {
            showFeedback: false,
            preserveExistingApplied: false,
          });
        }
        toast.error(body?.error || "Failed to record cash payment");
      }
    } catch (error: any) {
      console.error("Cash payment error:", error);
      toast.error(error.message || "Cash payment failed");
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const status = normalizeRequestStatus(request?.status || "pending");
  const paymentStatus = normalizeRequestPaymentStatus(request?.payment_status);
  const paymentCompleted = paymentStatus === "paid" || status === "paid";
  const requestServiceType = request?.service_type ?? request?.serviceType ?? "";
  const isTowingRequest = Boolean(request?.isTowing);
  const statusMeta = STATUS_COPY[status] || {
    title: "Request status updated",
    subtitle: "Your request is being processed."
  };

  const technicianRating = Number(technician?.rating);
  const technicianRatingLabel =
    Number.isFinite(technicianRating) && technicianRating > 0 ? technicianRating.toFixed(1) : "N/A";
  const technicianJobs = Number(technician?.completedJobs || 0);
  const technicianMapLocation = useMemo(
    () => buildMapLocation(technician?.location_lat, technician?.location_lng),
    [technician?.location_lat, technician?.location_lng]
  );
  const requestMapLocation = useMemo(
    () => buildMapLocation(request?.location_lat, request?.location_lng),
    [request?.location_lat, request?.location_lng]
  );
  const dropLat = Number(request?.dropLocation?.lat ?? request?.drop_latitude);
  const dropLng = Number(request?.dropLocation?.lng ?? request?.drop_longitude);
  const dropLocation =
    Number.isFinite(dropLat) && Number.isFinite(dropLng)
      ? { lat: dropLat, lng: dropLng }
      : null;
  const isTowingDropLeg =
    isTowingRequest &&
    [
      "vehicle_loaded",
      "enroute_drop",
      "arrived_drop",
      "service_completed",
      "payment_pending",
      "paid",
      "completed",
      "closed",
    ].includes(status);
  const liveTrackingDestination =
    isTowingDropLeg && dropLocation ? dropLocation : requestMapLocation;
  const liveEta = useMemo(
    () => usableLiveEta(technician?.liveEta, { requestId: String(requestId), destination: liveTrackingDestination }),
    [liveTrackingDestination, requestId, technician?.liveEta]
  );
  const liveTrackingMetrics = useMemo(() => {
    const statusLabel =
      status === "arrived"
        ? "Arrived"
        : status === "en-route"
          ? "On the way"
          : status === "in-progress"
            ? "Live"
            : undefined;

    let distanceKm: number | null = null;
    let distanceLabel: string | null = null;
    let etaLabel = statusLabel;
    if (liveEta) {
      distanceKm = liveEta.distanceMeters / 1000;
      distanceLabel = `${distanceKm.toFixed(1)} km away`;
      if (status === "en-route") etaLabel = formatEtaDuration(liveEta.etaSeconds);
    } else if (technicianMapLocation && liveTrackingDestination) {
      // Without a road ETA, show only an approximate straight-line distance;
      // minutes guessed from it would jump against the road ETA.
      distanceKm = Number((distanceMeters(technicianMapLocation, liveTrackingDestination) / 1000).toFixed(1));
      distanceLabel = `≈ ${distanceKm.toFixed(1)} km away`;
    }

    if (status === "arrived" && distanceKm !== null) {
      distanceLabel = "At your location";
    }

    return {
      eta: etaLabel,
      etaDisplay: etaLabel,
      etaBasis: liveEta && status === "en-route" ? etaBasisLabel(liveEta) : null,
      distanceKm,
      distanceLabel,
    };
  }, [liveEta, liveTrackingDestination, status, technicianMapLocation]);
  const eta = liveTrackingMetrics.eta;
  const distanceLabel = liveTrackingMetrics.distanceLabel;
  const shouldShowLiveRoute = Boolean(liveTrackingDestination);
  const routeDistanceKm = Number(request?.routeDistanceKm ?? request?.route_distance_km);
  const routeSummaryVisible = isTowingRequest && Boolean(request?.drop_address || request?.dropLocation?.address || Number.isFinite(routeDistanceKm));
  const routePolyline = useMemo(
    () => {
      if (!isTowingRequest) return [];
      return routePolylineFromMetadata(
        request?.routePolyline
          ? { polyline: request.routePolyline }
          : request?.route_polyline
            ? { polyline: request.route_polyline }
            : request?.routeMetadata || request?.route_metadata || request?.routeGeometry || request?.route_geometry
      );
    },
    [
      isTowingRequest,
      request?.routePolyline,
      request?.route_polyline,
      request?.routeMetadata,
      request?.route_metadata,
      request?.routeGeometry,
      request?.route_geometry,
    ]
  );
  const trackingDropLocation = isTowingRequest ? dropLocation : null;
  const trackingRoutePolyline = isTowingRequest ? routePolyline : null;
  const mapDistanceLabel =
    isTowingRequest && Number.isFinite(routeDistanceKm)
      ? `${routeDistanceKm.toFixed(1)} km towing route`
      : distanceLabel || undefined;

  const quoteBreakdown = paymentQuote?.breakdown;
  const quoteCoupon = paymentQuote?.coupon;
  const requestPaymentDetails = useMemo(
    () => resolveServiceRequestPaymentDetails(request, showPayment ? selectedBackendPaymentMode : null),
    [request, showPayment, selectedBackendPaymentMode]
  );
  // Until the server's quote arrives, work out the unpaid bill for the method being shown: the totals
  // stored on the request may be for the other one, and only online payment carries the fixed fee.
  const selectedMethodPaymentDetails = useMemo(
    () => resolveServiceRequestPaymentDetails(
      request && showPayment
        ? {
            ...request,
            paymentMode: selectedBackendPaymentMode,
            razorpayFee: selectedBackendPaymentMode === "upi" ? SERVICE_REQUEST_RAZORPAY_FEE : 0,
            finalAmount: null,
            final_amount: null,
            totalAmount: null,
            total_amount: null,
          }
        : request,
      selectedBackendPaymentMode
    ),
    [request, showPayment, selectedBackendPaymentMode]
  );
  const quotePaymentDetails = useMemo(() => {
    if (!quoteBreakdown) return null;

    const paymentMode =
      normalizeServiceRequestPaymentMode(quoteBreakdown.payment_mode, selectedBackendPaymentMode) ??
      selectedBackendPaymentMode;
    if (showPayment && paymentMode !== selectedBackendPaymentMode) return null;

    return resolveServiceRequestPaymentDetails(
      {
        paymentMode,
        baseAmount: quoteBreakdown.base_amount ?? selectedMethodPaymentDetails.baseAmount,
        taxAmount: quoteBreakdown.tax_amount ?? selectedMethodPaymentDetails.taxAmount,
        platformFee: quoteBreakdown.platform_fee,
        razorpayFee: quoteBreakdown.razorpay_fee ?? quoteBreakdown.payment_fee,
        finalAmount: quoteBreakdown.final_amount ?? quoteBreakdown.total_amount,
        discountAmount: quoteBreakdown.discount_amount,
        originalPlatformFee: quoteBreakdown.original_platform_fee,
      },
      paymentMode
    );
  }, [quoteBreakdown, showPayment, selectedBackendPaymentMode, selectedMethodPaymentDetails.baseAmount, selectedMethodPaymentDetails.taxAmount]);
  const amountCardDetails = quotePaymentDetails ?? requestPaymentDetails;
  const summaryPaymentDetails = quotePaymentDetails ?? selectedMethodPaymentDetails;

  useEffect(() => {
    const nextFinalAmount = Number(
      amountCardDetails.finalAmount ?? amountCardDetails.totalAmount ?? Number.NaN
    );
    if (Number.isFinite(nextFinalAmount) && nextFinalAmount > 0) {
      setFinalAmount(nextFinalAmount);
      return;
    }
    setFinalAmount(null);
  }, [amountCardDetails.finalAmount, amountCardDetails.totalAmount]);

  const requestAmount =
    Number.isFinite(Number(requestPaymentDetails.baseAmount)) && requestPaymentDetails.baseAmount > 0
      ? requestPaymentDetails.baseAmount
      : finalAmount ?? 0;
  const amountDueLabel =
    Number.isFinite(Number(summaryPaymentDetails.finalAmount)) && Number(summaryPaymentDetails.finalAmount) > 0
      ? Number(summaryPaymentDetails.finalAmount).toFixed(2)
      : requestAmount.toFixed(2);
  const shouldShowAmount =
    Boolean(amountCardDetails.hasPricing) && finalAmount !== null && !paymentCompleted && status !== "cancelled";

  const couponConfiguredCode = String(
    quoteCoupon?.configured_code || pricingConfig?.welcome_coupon_code || ""
  )
    .trim()
    .toUpperCase();
  const couponDiscountPercent = Number(
    quoteCoupon?.discount_percent ?? pricingConfig?.welcome_coupon_discount_percent ?? 0
  );
  const couponMaxUses = Number(
    quoteCoupon?.max_uses_per_user ?? pricingConfig?.welcome_coupon_max_uses_per_user ?? 2
  );
  const couponActive =
    quoteCoupon?.active ?? Boolean(pricingConfig?.welcome_coupon_active ?? true);
  const remainingCouponUses = Number(quoteCoupon?.remaining_eligible_uses);
  // Offered only while it can still be used, so a tap never ends in a refusal.
  const couponOffer: PaymentCouponOffer | null =
    couponActive && couponConfiguredCode && couponDiscountPercent > 0 && !(remainingCouponUses <= 0)
      ? {
          code: couponConfiguredCode,
          discountPercent: couponDiscountPercent,
          maxUses: couponMaxUses,
          usesLeft: Number.isFinite(remainingCouponUses) ? remainingCouponUses : null,
        }
      : null;
  const technicianMotionProps = {
    technicianSpeed: technician?.speed,
    technicianHeading: technician?.heading,
    technicianAccuracy: technician?.accuracy,
    technicianRecordedAt: technician?.locationUpdatedAt,
    technicianSequenceId: technician?.sequenceId,
    trackingFreshness: effectiveTrackingFreshness,
  };

  const handleShareTracking = async () => {
    const trackingUrl = window.location.href;
    const shareData = {
      title: "ResQNow live tracking",
      text: "Follow the live progress of this ResQNow request.",
      url: trackingUrl,
    };

    try {
      if (typeof navigator.share === "function") {
        await navigator.share(shareData);
        return;
      }

      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(trackingUrl);
        toast.success("Tracking link copied");
        return;
      }

      toast.error("Sharing is not available in this browser");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error("Unable to share the tracking link");
    }
  };

  const phase = trackingPhase({ status, paymentDue: showPayment, paymentCompleted });
  const canResize = canResizeTrackingSheet(phase);

  // While a technician is being found: the words for this service, and who is nearby and available for it.
  const finding = findingCopy(requestServiceType);
  const isSearching = Boolean(request) && phase === "search";
  // The search ran out of technicians: the request is still "pending" but the server
  // stopped looking. Say so and offer to search again (launch checklist #10).
  const noTechnicianFree = isSearching && Boolean(request?.dispatch_exhausted_at);
  const [isRetryingDispatch, setIsRetryingDispatch] = useState(false);
  const retryDispatch = async () => {
    setIsRetryingDispatch(true);
    try {
      const res = await apiFetch(`/api/service-requests/${requestId}/retry-dispatch`, { method: "POST" });
      if (res.ok) {
        toast.success("Searching for a technician again");
      } else {
        const body = await res.json().catch(() => ({}));
        toast.error(body?.error || "Could not search again. Please try once more.");
      }
      refresh();
    } catch {
      toast.error("Could not reach ResQNow. Check your connection and try again.");
    } finally {
      setIsRetryingDispatch(false);
    }
  };
  const nearbyTechnicians = useNearbySearchTechnicians({
    enabled: isSearching,
    location: requestMapLocation,
    serviceType: requestServiceType,
    vehicleType: request?.vehicle_type,
    vehicleSubtype: request?.vehicle_subtype,
    vehicleBrand: request?.vehicle_brand,
    details: request?.details,
  });
  const sheet = useTrackingSheet({
    enabled: isMobile,
    viewportHeight,
    canResize,
    reduceMotion: Boolean(reduceMotion),
  });

  // A customer may cancel only until the technician sets off; the server holds the same rule.
  const canCancel = canCustomerCancel(status) && !paymentCompleted;
  useEffect(() => {
    if (!canCancel) setIsCancelOpen(false);
  }, [canCancel]);

  const cancelRequest = async (reason: string) => {
    try {
      const res = await apiFetch(`/api/service-requests/${requestId}/cancel`, {
        method: "PATCH",
        body: JSON.stringify({ reason }),
      });
      if (res.ok) {
        refresh();
        setIsCancelOpen(false);
        toast.success("Request cancelled");
        return;
      }
      if (res.status === 409) {
        // The technician set off before this tap reached the server.
        const body = await res.json().catch(() => ({}));
        refresh();
        setIsCancelOpen(false);
        toast.error(body?.error || "This request can no longer be cancelled.");
        return;
      }
      toast.error("Unable to cancel request");
    } catch {
      toast.error("Error cancelling request");
    }
  };

  const goHome = () => navigate("/");
  const requestExtras = request as (typeof request & { price_locked?: boolean; vehicle_name?: string }) | null;
  const serviceLocationLabel = request?.address?.trim() || "Location is being updated";
  const dropAddress = request?.dropLocation?.address || request?.drop_address || null;
  const technicianFirst = firstName(technician?.name);
  const money = (amount: number, whole = false) => formatTrackingMoney(amount, currency, { whole });
  const amountDue = cashIntent ? cashIntent.amountPaise / 100 : Number(amountDueLabel);
  const amountLabel = Number.isFinite(amountDue) && amountDue > 0 ? money(amountDue) : null;
  const sentAt = Number.isFinite(Date.parse(String(request?.created_at ?? "")))
    ? formatClockTime(Date.parse(String(request?.created_at)))
    : null;

  const headlineInput = {
    phase,
    isTowing: isTowingRequest,
    technicianName: technician?.name,
    createdAt: request?.created_at,
    startedAt: request?.started_at,
    elapsedSeconds,
    liveEta,
    distanceLabel,
    amountLabel,
    cashChosen,
    dropAddress,
    fallback: statusMeta,
  };
  const headline = trackingHeadline(headlineInput);
  // In the Android app, the same stage and minutes stay at the top of the phone (Live Update).
  useTripLiveUpdate(
    request
      ? {
          requestId: String(request.id ?? requestId),
          phase,
          isTowing: isTowingRequest,
          technicianName: technician?.name,
          technicianPhone: technician?.phone,
          serviceType: requestServiceType,
          liveEta,
          distanceLabel,
          amountLabel,
          cashChosen,
          startedAt: request.started_at,
          dropAddress,
        }
      : null,
  );
  const findingTitle = noTechnicianFree ? NO_TECHNICIAN_TITLE : finding.title;
  const findingText: [string, string] = noTechnicianFree ? NO_TECHNICIAN_LINES : findingLines(finding);
  const stripHeadline =
    phase === "search"
      ? { ...trackingStripHeadline({ ...headlineInput, freshness: effectiveTrackingFreshness }), big: findingTitle, sub: findingText[0] }
      : trackingStripHeadline({ ...headlineInput, freshness: effectiveTrackingFreshness });
  const steps = trackingSteps(phase, isTowingRequest);
  // The technician's marker carries the same minutes as the card, on a tow as well.
  const mapEta =
    liveEta && (phase === "accepted" || phase === "way" || phase === "towing")
      ? formatEtaDuration(liveEta.etaSeconds)
      : eta;

  // The live chip is about the technician's position, so it shows only while that matters.
  const followsTechnician = Boolean(technician) && ["accepted", "way", "loaded", "towing"].includes(phase);
  const liveChip: TrackingLiveChip | null = followsTechnician
    ? {
        text: freshnessText(effectiveTrackingFreshness),
        tone:
          effectiveTrackingFreshness === "LIVE"
            ? "ok"
            : effectiveTrackingFreshness === "DELAYED" || effectiveTrackingFreshness === "RECONNECTING"
              ? "warn"
              : "off",
      }
    : null;
  const staleNotice =
    technician && (phase === "way" || phase === "towing")
      ? staleLocationNotice(effectiveTrackingFreshness, technician.name)
      : null;

  const technicianView = technician
    ? {
        name: technician.name || "Technician",
        first: technicianFirst,
        initials: technicianInitials(technician.name),
        avatarUrl: technician.avatar_url,
        phone: technician.phone || null,
        meta: technician.fleet?.vehicleNumber
          ? [technician.fleet.vehicleNumber, technician.fleet.company].filter(Boolean).join(" · ")
          : [
          technicianRatingLabel === "N/A" ? "New" : technicianRatingLabel,
          `${Number.isFinite(technicianJobs) ? technicianJobs : 0} ${technicianJobs === 1 ? "job" : "jobs"}`,
          "Verified",
        ].join(" · "),
      }
    : null;

  const billTotal = Number(amountCardDetails.finalAmount ?? finalAmount);
  const hasBillTotal = hasAcceptedCustomerPricing(request) && Boolean(amountCardDetails.hasPricing) && Number.isFinite(billTotal) && billTotal > 0;
  const requestRow = {
    title: serviceOf(requestServiceType) ? serviceName(requestServiceType) : formatDisplayLabel(requestServiceType) || "Service request",
    line:
      [requestExtras?.vehicle_model || requestExtras?.vehicle_name, formatDisplayLabel(request?.vehicle_type)]
        .filter(Boolean)
        .join(" · ") || "Request details",
    art: vehicleArt(request?.vehicle_type),
    fare: hasBillTotal && status !== "cancelled" ? money(billTotal, true) : null,
  };

  const bill: TrackingBill | null =
    shouldShowAmount && hasBillTotal
      ? {
          rows: [
            { label: "Technician charge", value: money(amountCardDetails.technicianCharge) },
            ...(amountCardDetails.taxAmount > 0 ? [{ label: "Taxes", value: money(amountCardDetails.taxAmount) }] : []),
            { label: "Platform fee", value: money(amountCardDetails.platformFee) },
            ...(amountCardDetails.paymentMode === "upi" && amountCardDetails.razorpayFee > 0
              ? [{ label: "Payment fee", value: money(amountCardDetails.razorpayFee) }]
              : []),
          ],
          total: money(billTotal),
          note: [
            requestExtras?.price_locked ? "Price locked." : null,
            phase === "pay" && cashChosen
              ? `Waiting for ${technicianFirst} to confirm the cash.`
              : phase === "pay" ? "Pay online or in cash." : "You pay after the work is done.",
          ]
            .filter(Boolean)
            .join(" "),
        }
      : null;

  const cardProps: TrackingCardProps = {
    phase,
    headline,
    steps,
    live: liveChip,
    notice: staleNotice,
    onRefresh: refresh,
    technician: technicianView,
    request: requestRow,
    pay:
      phase === "pay"
        ? {
            amountLabel,
            technicianFirst,
            cashChosen,
            onPayOnline: handleOnlinePaymentClick,
            onPayCash: handleCashPaymentClick,
          }
        : null,
    rating:
      phase === "rate"
        ? {
            onSubmit: async (stars: number, comment: string) => {
              try {
                toast.success(await sendReview({ technicianId: technician?.id, requestId: request?.id ?? requestId, rating: stars, comment }));
                navigate("/");
              } catch (error) {
                toast.error(error instanceof Error ? error.message : "Your rating was not sent. Please try again.");
              }
            },
          }
        : null,
    onHome: goHome,
    onCancel: canCancel && phase === "search" ? () => setIsCancelOpen(true) : undefined,
  };

  const detailsProps = {
    place: {
      title: isTowingRequest ? "Towing route" : "Help is coming to",
      pickupLabel: isTowingRequest ? "Pickup" : "Your location",
      address: serviceLocationLabel,
      drop: routeSummaryVisible
        ? {
            label: Number.isFinite(routeDistanceKm) ? `Drop · ${routeDistanceKm.toFixed(1)} km` : "Drop",
            address: dropAddress || "Drop selected",
          }
        : null,
    },
    bill,
    onShare: () => void handleShareTracking(),
    onHelp: () => setIsEmergencyDialogOpen(true),
    onCancel: canCancel && phase !== "search" ? () => setIsCancelOpen(true) : undefined,
    cancelClosedNote: isCancelClosed(status)
      ? "Cancelling closed when your technician set off. If something is wrong, contact support."
      : null,
    requestLine: [`Request #${shortId(request?.id ?? requestId)}`, sentAt ? `sent at ${sentAt}` : null].filter(Boolean).join(" · "),
  };
  if (phase === "search") {
    cardProps.finding = {
      title: findingTitle,
      lines: findingText,
      noTechnician: noTechnicianFree ? { onRetry: () => void retryDispatch(), retrying: isRetryingDispatch } : undefined,
      // Beside the map on a wide screen the details are always open and already say where help is going.
      place: isMobile
        ? { pickupLabel: detailsProps.place.pickupLabel, address: detailsProps.place.address, drop: detailsProps.place.drop }
        : undefined,
    };
  }

  // The request-sent moment sits over whatever the page is showing; it ends early once the search is over.
  const requestSent = showRequestSent ? (
    <RequestSentOverlay
      nextLine={sentNextLine(finding)}
      art={findingArt(requestServiceType)}
      glyph={finding.glyph}
      card={request ? { title: requestRow.title, line: requestRow.line, art: requestRow.art, fare: requestRow.fare } : null}
      cutShort={!isLoading && !isSearching}
      reduceMotion={Boolean(reduceMotion)}
      onDone={() => setShowRequestSent(false)}
    />
  ) : null;
  // It keeps the same place beside the page whatever the page is showing, so loading does not start it again.
  const withRequestSent = (page: ReactNode) => (
    <>
      {page}
      {requestSent}
    </>
  );

  const summaryBreakdown = summaryPaymentDetails.hasPricing
    ? {
        currency: String(quoteBreakdown?.currency || currency).toUpperCase(),
        paymentMode: summaryPaymentDetails.paymentMode ?? selectedBackendPaymentMode,
        baseAmount: summaryPaymentDetails.baseAmount,
        technicianCharge: summaryPaymentDetails.technicianCharge,
        taxAmount: summaryPaymentDetails.taxAmount,
        platformFeePercent: Number(
          quoteBreakdown?.platform_fee_percent ?? SERVICE_REQUEST_PLATFORM_FEE_PERCENT
        ),
        originalPlatformFee: Number(
          quoteBreakdown?.original_platform_fee ?? summaryPaymentDetails.originalPlatformFee
        ),
        discountAmount: Number(
          quoteBreakdown?.discount_amount ?? summaryPaymentDetails.discountAmount
        ),
        platformFee: summaryPaymentDetails.platformFee,
        paymentFeePercent: 0,
        paymentFee: summaryPaymentDetails.razorpayFee,
        totalAmount: Number(
          summaryPaymentDetails.finalAmount ?? summaryPaymentDetails.totalAmount ?? requestAmount
        ),
      }
    : null;

  if (isLoading) {
    return withRequestSent(
      <PageLoading shape="tracking" label="Opening your request" />,
    );
  }

  if (!request) {
    return withRequestSent(
      <RequestUnavailable reason={loadError === "failed" ? "failed" : "not_found"} onRetry={refresh} />,
    );
  }

  const dialogs = (
    <>
      <TrackingHelpDialog
        open={isEmergencyDialogOpen}
        onOpenChange={setIsEmergencyDialogOpen}
        onShare={() => void handleShareTracking()}
      />

      <TrackingCancelDialog
        open={isCancelOpen && canCancel}
        onOpenChange={setIsCancelOpen}
        text={
          phase === "search"
            ? "We are still finding a technician for you."
            : `${technicianFirst} has accepted and is getting ready. You can cancel until they set off.`
        }
        onConfirm={cancelRequest}
      />

      <PaymentSummaryDialog
        isOpen={showPaymentSummary}
        onClose={closePaymentSummary}
        onConfirm={handleConfirmPayment}
        baseAmount={requestAmount}
        isProcessing={isProcessingPayment}
        isLoadingBill={isFetchingQuote && !quotePaymentDetails}
        paymentMethod={selectedPaymentMethod}
        platformFeePercent={SERVICE_REQUEST_PLATFORM_FEE_PERCENT}
        paymentFeePercent={0}
        currency={currency}
        breakdown={summaryBreakdown}
        technicianFirst={technician?.name ? technicianFirst : "your technician"}
        job={{
          title: requestRow.title,
          line: [technician?.name, requestExtras?.vehicle_model || requestExtras?.vehicle_name || formatDisplayLabel(request?.vehicle_type)]
            .filter(Boolean)
            .join(" · "),
          art: requestRow.art,
          priceLocked: Boolean(requestExtras?.price_locked),
        }}
        showCouponSection={true}
        couponCodeInput={couponCodeInput}
        onCouponCodeInputChange={(value) => {
          setCouponCodeInput(value);
          if (couponMessage) setCouponMessage(null);
        }}
        onApplyCoupon={handleApplyCoupon}
        onRemoveCoupon={handleRemoveCoupon}
        isApplyingCoupon={isUpdatingCoupon}
        couponAppliedCode={appliedCouponCode}
        couponOffer={couponOffer}
        couponMessage={couponMessage}
      />
    </>
  );

  if (isMobile) {
    return withRequestSent(
      <div className="lt lt-screen">
        {/* The map fills the screen down to the card */}
        <motion.div className="lt-mapwrap" style={{ height: sheet.mapHeight }}>
          <LiveTrackingMap
            techLocation={technicianMapLocation}
            {...technicianMotionProps}
            userLocation={requestMapLocation}
            dropLocation={trackingDropLocation}
            routePolyline={trackingRoutePolyline}
            routeDestination={liveTrackingDestination}
            trackingSessionId={request.id}
            eta={mapEta}
            variant="fullscreen"
            status={status}
            distanceLabel={mapDistanceLabel}
            mapMode={trackingMapModeFromSheetSnap(sheet.snap)}
            onInteract={() => sheet.snapTo("collapsed")}
            showRoutePath={shouldShowLiveRoute}
            technicianVehicle={isTowingRequest ? "tow" : "bike"}
            userLabel={isTowingRequest ? "Pickup" : "You"}
            nearbyTechnicians={nearbyTechnicians}
            nearbyGlyph={finding.glyph}
            showStatusOverlay={false}
            className="h-full w-full"
          />
        </motion.div>

        <div className="lt-top" ref={sheet.topBarRef}>
          <button type="button" className="lt-round lt-press" aria-label="Back to home" onClick={goHome}>
            <MaterialSymbol name="arrow_back" />
          </button>
          <button
            type="button"
            className="lt-sos lt-press"
            aria-label="Open safety and help"
            onClick={() => setIsEmergencyDialogOpen(true)}
          >
            <MaterialSymbol name="emergency" />
            SOS
          </button>
        </div>

        {/* The card: a strip over the map, the card itself, or opened for details */}
        <motion.div
          className="lt-dock"
          style={{ y: sheet.sheetY }}
          drag={canResize ? "y" : false}
          dragControls={sheet.dragControls}
          dragListener={false}
          dragConstraints={sheet.dragConstraints}
          dragElastic={0.08}
          onDragStart={sheet.onDragStart}
          onDragEnd={sheet.onDragEnd}
        >
          <section
            className="lt-sheet"
            data-testid="tracking-sheet"
            data-size={sheet.snap}
            aria-label="Live tracking"
            style={{ height: sheet.sheetHeight }}
          >
            {canResize ? (
              <button
                type="button"
                className="lt-grab"
                aria-label={
                  sheet.snap === "collapsed"
                    ? "Open the card"
                    : sheet.snap === "expanded"
                      ? "Close details"
                      : "Open details"
                }
                onPointerDown={sheet.startDrag}
                onClick={sheet.stepFromHandle}
              >
                <span />
              </button>
            ) : (
              <div className="lt-grab is-still" aria-hidden="true" />
            )}
            <div className={cn("lt-scroll", sheet.scrollable && "is-open")} ref={sheet.scrollRef}>
              <motion.div className="lt-peek" ref={sheet.cardRef} style={{ opacity: sheet.cardOpacity }}>
                <TrackingCard
                  {...cardProps}
                  details={canResize ? { open: sheet.snap === "expanded", onToggle: sheet.toggleDetails } : undefined}
                  drag={canResize ? { onPointerDown: sheet.startDrag } : undefined}
                />
              </motion.div>
              {canResize ? (
                <div ref={sheet.detailsRef}>
                  <TrackingDetails {...detailsProps} />
                </div>
              ) : null}
            </div>
            {canResize ? (
              <motion.div className="lt-mini" ref={sheet.stripRef} style={{ opacity: sheet.stripOpacity }}>
                <TrackingStrip
                  headline={stripHeadline}
                  steps={steps}
                  dot={liveChip ? (liveChip.tone === "ok" ? "ok" : "warn") : null}
                  call={technician?.phone ? { phone: technician.phone, first: technicianFirst } : null}
                  pay={phase === "pay" && !cashChosen ? { onPayOnline: handleOnlinePaymentClick } : null}
                  onExpand={sheet.showCard}
                  drag={{ onPointerDown: sheet.startDrag }}
                />
              </motion.div>
            ) : null}
          </section>
        </motion.div>

        {dialogs}
      </div>,
    );
  }

  return withRequestSent(
    <div className="lt lt-desk container mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <div className="lt-desk-bar">
        <button type="button" className="lt-back lt-press" onClick={goHome}>
          <MaterialSymbol name="arrow_back" />
          Back to home
        </button>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.35fr_1fr]">
        <Card className="lt-desk-map overflow-hidden rounded-2xl border-border/80 shadow-md">
          <CardContent className="p-0">
            <LiveTrackingMap
              techLocation={technicianMapLocation}
              {...technicianMotionProps}
              userLocation={requestMapLocation}
              dropLocation={trackingDropLocation}
              routePolyline={trackingRoutePolyline}
              routeDestination={liveTrackingDestination}
              trackingSessionId={request.id}
              eta={mapEta}
              status={status}
              distanceLabel={mapDistanceLabel}
              showRoutePath={shouldShowLiveRoute}
            technicianVehicle={isTowingRequest ? "tow" : "bike"}
            userLabel={isTowingRequest ? "Pickup" : "You"}
              nearbyTechnicians={nearbyTechnicians}
              nearbyGlyph={finding.glyph}
              className="w-full mb-0"
            />
          </CardContent>
        </Card>

        {/* Beside the map the card does not move, so its details are always open */}
        <section className="lt-panel" data-testid="tracking-sheet" data-size="open" aria-label="Live tracking">
          <div className="lt-peek">
            <TrackingCard {...cardProps} />
          </div>
          {canResize ? <TrackingDetails {...detailsProps} /> : null}
        </section>
      </div>

      {dialogs}
    </div>,
  );
};

export default RequestTracking;
