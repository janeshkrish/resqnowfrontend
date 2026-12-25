import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";

import PageLoading from "@/components/loading/PageLoading";
import { usePlansOnSale } from "@/hooks/usePricingConfig";

/** The plans page opens only while the office sells a paid plan. Old links and bookmarks go to Settings instead (T-06). */
export function WhilePlansAreSold({ children }: { children: ReactNode }) {
  const { plans, settled } = usePlansOnSale();
  if (plans.length) return <>{children}</>;
  return settled ? <Navigate to="/settings" replace /> : <PageLoading />;
}
