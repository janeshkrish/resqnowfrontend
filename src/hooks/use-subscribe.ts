import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { SubscriptionPlanConfig, usePricingConfig } from "@/hooks/usePricingConfig";
import { apiFetch, getUserToken } from "@/lib/api";
import { loadRazorpay } from "@/lib/razorpayLoader";

/** The plans on sale and paying for one. Shared by the phone page and the desktop page. */
export function useSubscribe() {
  const { user, loading, refreshUser } = useAuth();
  const navigate = useNavigate();
  const { data: pricingConfig, dataUpdatedAt, isError, refetch } = usePricingConfig();
  const [selectedPlan, setSelectedPlan] = useState<string | null>(
    user?.subscription && user.subscription !== "none" ? user.subscription : "basic"
  );
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    setSelectedPlan(user?.subscription && user.subscription !== "none" ? user.subscription : "basic");
  }, [user?.id, user?.subscription]);

  const subscriptionPlans = useMemo(
    () => (pricingConfig?.subscription_plans || []).filter((plan) => plan.active !== false),
    [pricingConfig]
  );

  const handleSubscribe = async (plan: SubscriptionPlanConfig) => {
    const planId = String(plan.id || "").toLowerCase();
    const amount = Number(plan.amount || 0);

    if (amount <= 0 || planId === "free") {
      return;
    }

    const checkoutToken = getUserToken();
    if (!checkoutToken) { toast.error("Sign in before purchasing a plan."); return; }

    setIsProcessing(true);

    try {
      await loadRazorpay();
      const orderRes = await apiFetch("/api/payments/create-subscription-order", {
        method: "POST",
        body: JSON.stringify({ planId }),
      });
      const orderData = await orderRes.json();

      if (getUserToken() !== checkoutToken) { setIsProcessing(false); return; }

      if (!orderRes.ok || !orderData.success) {
        throw new Error(orderData.error || "Failed to create order");
      }

      const options = {
        key: orderData.key_id,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "ResQNow",
        description: `Subscription for ${plan.name}`,
        order_id: orderData.order_id,
        handler: async (response: any) => {
          try {
            if (getUserToken() !== checkoutToken) return;
            const verifyRes = await apiFetch("/api/payments/verify-subscription-payment", {
              method: "POST",
              cache: "no-store",
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                planId,
              }),
            });
            const verifyData = await verifyRes.json();

            if (getUserToken() !== checkoutToken) return;

            if (!verifyRes.ok || !verifyData.success) {
              toast.error("Payment verification failed. Please contact support.");
              return;
            }

            try {
              const currentProfile = await refreshUser();
              if (!currentProfile || getUserToken() !== checkoutToken) return;
              toast.success("Subscription confirmed. Your current plan is up to date.");
              navigate("/");
            } catch {
              toast.info("Payment verified. Unable to refresh your plan yet. Refresh this page to check it; you do not need to pay again.");
            }
          } catch (verifyErr) {
            console.error("Verification error:", verifyErr);
            toast.error("Failed to verify payment.");
          } finally {
            setIsProcessing(false);
          }
        },
        prefill: {
          name: user?.name,
          email: user?.email,
          contact: user?.phone || "",
        },
        theme: { color: "#dc2626" },
        modal: {
          ondismiss: () => {
            setIsProcessing(false);
            toast.info("Payment cancelled.");
          },
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (error: any) {
      console.error("Payment initialization error:", error);
      toast.error(error.message || "Failed to initialize payment.");
      setIsProcessing(false);
    }
  };

  /** The plan the customer is on now; nobody has chosen one on "free". */
  const isOwnPlan = (plan: SubscriptionPlanConfig) =>
    !!user && (user.subscription === plan.id || (plan.id === "free" && (!user.subscription || user.subscription === "none")));

  /** The plans came from the server; until then they are only the built-in stand-ins. */
  const plansAreLive = dataUpdatedAt > 0;

  return { user, loading, pricingConfig, plansAreLive, plansFailed: isError && !plansAreLive, askAgain: () => void refetch(), selectedPlan, setSelectedPlan, isProcessing, subscriptionPlans, handleSubscribe, isOwnPlan };
}
