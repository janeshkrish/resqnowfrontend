
import React from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import TechnicianHeader from "./TechnicianHeader";
import JobNotificationModal from "./JobNotificationModal";

const TECHNICIAN_APP_ROUTES = [
  "/technician/login",
  "/technician/register",
  "/technician/dashboard",
  "/technician/earnings",
  "/technician/history",
  "/technician/reviews",
  "/technician/profile",
  "/technician/settings",
  "/technician/verification",
];

const TechnicianLayout = () => {
  const location = useLocation();
  // The technician app's own pages bring their heading and the bar at the bottom,
  // so the site header and footer are left to the landing page, the full sign-up form and a job in progress.
  const isDashboardRoute = TECHNICIAN_APP_ROUTES.includes(location.pathname.replace(/\/+$/, ""));

  return (
    <div className="flex flex-col min-h-screen">
      {!isDashboardRoute ? <TechnicianHeader /> : null}
      <JobNotificationModal />
      <main className="flex-grow">
        <Outlet />
      </main>
      {!isDashboardRoute ? (
        <footer className="border-t py-6 md:py-0">
          <div className="container flex flex-col md:h-16 items-center md:flex-row md:justify-between">
            <p className="text-sm text-muted-foreground">
              &copy; {new Date().getFullYear()} ResQNow Technician Portal. All rights reserved.
            </p>
            <div className="flex items-center gap-4 mt-4 md:mt-0">
              <Link to="/terms-of-service" className="text-sm text-muted-foreground hover:text-foreground">
                Terms
              </Link>
              <Link to="/privacy-policy" className="text-sm text-muted-foreground hover:text-foreground">
                Privacy
              </Link>
              <Link to="/contact" className="text-sm text-muted-foreground hover:text-foreground">
                Contact
              </Link>
            </div>
          </div>
        </footer>
      ) : null}
    </div>
  );
};

export default TechnicianLayout;
