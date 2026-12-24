import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { SiteShell } from "@/company/pages";
import PageLoading from "@/components/loading/PageLoading";
import MobileBottomNav from "./MobileBottomNav"; // Use new Nav
import MobileAppHeader from "./MobileAppHeader";
import Chatbot from "./Chatbot";
import { useIsPhone } from "@/hooks/use-mobile";
import { isTrackingExperiencePath, shouldHideSupportSurfaces } from "@/lib/appShellRoutes";

const AppLayout = () => {
  const isMobile = useIsPhone();
  const location = useLocation();
  const shouldHideShellSupport = shouldHideSupportSurfaces(location.pathname);
  const isTrackingExperience = isTrackingExperiencePath(location.pathname);

  const chatbot = shouldHideShellSupport ? null : <Chatbot />;

  // On a computer every page opens inside the company website: its glass header, its footer.
  if (!isMobile) return <Suspense fallback={<PageLoading />}><SiteShell />{chatbot}</Suspense>;

  return (
    <div className="flex flex-col min-h-screen mobile-app-layout bg-background">
      {!isTrackingExperience && <MobileAppHeader />}

      {/* pb-20 keeps the page above the bottom bar */}
      <main className={`flex-grow mobile-main ${isTrackingExperience ? "" : "pb-20"}`}>
        <Outlet />
      </main>

      {!isTrackingExperience && <MobileBottomNav />}
      {chatbot && <div className="mobile-chatbot bottom-20">{chatbot}</div>}
    </div>
  );
};

export default AppLayout;
