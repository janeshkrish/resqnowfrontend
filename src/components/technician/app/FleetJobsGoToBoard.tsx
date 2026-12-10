import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";

import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";

/** A fleet owner's jobs are driven by their drivers: they follow them on the board, not on the one-job screen. */
export function FleetJobsGoToBoard({ children }: { children: ReactNode }) {
  const { technician, isLoading } = useTechnicianAuth();
  // Until the profile is in, it is not known which screen this owner uses.
  if (isLoading) return null;
  if (technician?.fleet_dispatch) return <Navigate to="/technician/dashboard?view=road" replace />;
  return <>{children}</>;
}
