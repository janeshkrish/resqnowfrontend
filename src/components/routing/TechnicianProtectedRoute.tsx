import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import PageLoading from "@/components/loading/PageLoading";
import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";
import { useIsLeaving } from "./useIsLeaving";

const TechnicianProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { technician, isAuthenticated, isLoading } = useTechnicianAuth();
  const location = useLocation();
  const leaving = useIsLeaving();

  if (isLoading || (!isAuthenticated && leaving)) {
    return <PageLoading shape="plain" />;
  }

  if (!isAuthenticated) {
    const returnPath = `${location.pathname}${location.search}`;
    sessionStorage.setItem("technicianReturnUrl", returnPath);
    return <Navigate to="/technician/login" replace />;
  }

  return <>{children}</>;
};

export default TechnicianProtectedRoute;
