
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { TechnicianAuthProvider } from "@/contexts/TechnicianAuthContext";
import { AppAnalyticsBridge } from '@/components/AppAnalyticsBridge';
import { AppAnalyticsConsent } from '@/components/AppAnalyticsConsent';
import { PageVisitTracker } from '@/components/PageVisitTracker';
import { AppUpdateProvider } from '@/components/AppUpdateProvider';
import { AdminAuthProvider } from "@/contexts/AdminAuthContext";
import { ThemeProvider } from "@/components/item-providers/ThemeProvider";
import { SocketProvider } from "@/contexts/SocketContext";
import { TechnicianJobProvider } from "@/contexts/TechnicianJobContext";
import { FCMWrapper } from "@/components/FCMWrapper";
import TechnicianProtectedRoute from "@/components/routing/TechnicianProtectedRoute";
import { useIsLeaving } from "@/components/routing/useIsLeaving";
import { APP_NAVIGATE_EVENT } from "@/lib/appNavigation";
import { lazyWithReload } from "@/lib/lazyWithReload";
import { tripTokenFromPath } from "@/lib/fleetTrips";
import { FleetJobsGoToBoard } from "@/components/technician/app/FleetJobsGoToBoard";

import PageLoading from "@/components/loading/PageLoading";
import { WhilePlansAreSold } from "@/components/routing/WhilePlansAreSold";
import ErrorBoundary from "@/components/ErrorBoundary";
import ScrollToTop from "@/components/ScrollToTop";
import ThozhanVisits from "@/components/voice/ThozhanVisits";
import { App as CapacitorApp } from '@capacitor/app';
import { Suspense, useEffect } from "react";
import { setupGlobalErrorHandlers } from "./lib/globalErrors"; // install once at startup
import { adminPortalRoutes } from "./pages/adminPortal/adminPortalRoutes";
import NotFound from "./pages/NotFound";
import { ByScreen, SiteAccount, SiteCities, SiteComingSoon, SiteContact, SiteDeleteAccount, SiteEmailCode, SiteInsuranceAndBrands, SiteLogin, SiteMeetThozhan, SitePassword, SitePlatform, SitePrivacy, SiteRegister, SiteRequest, SiteServices, SiteSolutions, SiteStory, SiteTechnicians, SiteTerms } from "@/company/pages";

const queryClient = new QueryClient();
type AppNavigateEventDetail = { path?: string; replace?: boolean; state?: unknown };


const routeFallback = <PageLoading />;

// The customer's screens. Technicians and the office do not load them (LOAD-017); for a customer they start loading
// right away, not only once the page is drawn.
const loadAppLayout = () => import("./components/AppLayout");
const loadHome = () => import("./pages/Index");
if (!/^\/(technician|admin|d)(\/|$)/.test(window.location.pathname)) {
  void loadAppLayout().catch(() => {}); // the page itself reports it and tries again
  if (window.location.pathname === "/") void loadHome().catch(() => {});
}
const AppLayout = lazyWithReload(loadAppLayout);
const Index = lazyWithReload(loadHome);
const Login = lazyWithReload(() => import("./pages/Login"));
const PasswordRecovery = lazyWithReload(() => import('./pages/PasswordRecovery'));
const Register = lazyWithReload(() => import("./pages/Register"));
const OTPVerify = lazyWithReload(() => import("./pages/OTPVerify"));
const ConfirmEmail = lazyWithReload(() => import("./pages/ConfirmEmail"));
const AuthSuccess = lazyWithReload(() => import("./pages/AuthSuccess"));
const ServicesPage = lazyWithReload(() => import("./pages/ServicesPage"));
const About = lazyWithReload(() => import("./pages/About"));
const CitiesPage = lazyWithReload(() => import("./pages/CitiesPage"));
const WhyResQNow = lazyWithReload(() => import("./pages/WhyResQNow"));
const Contact = lazyWithReload(() => import("./pages/Contact"));
const Emergency = lazyWithReload(() => import("./pages/Emergency"));
const PrivacyPolicy = lazyWithReload(() => import("./pages/PrivacyPolicy"));
const DeleteAccount = lazyWithReload(() => import("./pages/DeleteAccount"));
const TermsOfService = lazyWithReload(() => import("./pages/TermsOfService"));
const VehicleServiceSelector = lazyWithReload(() => import("./components/VehicleServiceSelector"));
const CarServiceRequest = lazyWithReload(() => import("./components/vehicle-services/CarServiceRequest"));
const BikeServiceRequest = lazyWithReload(() => import("./components/vehicle-services/BikeServiceRequest"));
const CommercialServiceRequest = lazyWithReload(() => import("./components/vehicle-services/CommercialServiceRequest"));
const EVServiceRequest = lazyWithReload(() => import("./components/vehicle-services/EVServiceRequest"));
const RequestTracking = lazyWithReload(() => import("./components/RequestTracking"));
const Settings = lazyWithReload(() => import("./pages/Settings"));
const Subscription = lazyWithReload(() => import("./pages/Subscription"));
const MyRequests = lazyWithReload(() => import("./pages/MyRequests"));
const Marketplace = lazyWithReload(() => import("./pages/Marketplace"));
const MyGaragePage = lazyWithReload(() => import("./pages/MyGaragePage"));
const VoiceThozhanPage = lazyWithReload(() => import("./pages/VoiceThozhanPage"));
const HeyResQNow = lazyWithReload(() => import("./components/voice/HeyResQNow"));
const MapPage = lazyWithReload(() => import("./pages/MapPage"));
const TechnicianLayout = lazyWithReload(() => import("./components/technician/TechnicianLayout"));
const TechnicianLanding = lazyWithReload(() => import("./pages/technician/TechnicianLanding"));
const TechnicianLogin = lazyWithReload(() => import("./pages/technician/TechnicianLogin"));
const TechnicianPasswordHelp = lazyWithReload(() => import("./pages/technician/TechnicianPasswordHelp"));
const TechnicianJoin = lazyWithReload(() => import("./pages/technician/TechnicianJoin"));
const TechnicianNewPassword = lazyWithReload(() => import("./pages/technician/TechnicianNewPassword"));
const TechnicianRegister = lazyWithReload(() => import("./pages/technician/TechnicianRegister"));
const TechnicianVerification = lazyWithReload(() => import("./pages/technician/TechnicianVerification"));
const TechnicianDashboard = lazyWithReload(() => import("./pages/technician/TechnicianDashboard"));
const ActiveJob = lazyWithReload(() => import("./pages/technician/ActiveJob"));
const DriverTrip = lazyWithReload(() => import("./pages/DriverTrip"));
const TechnicianHistoryPage = lazyWithReload(() => import("./pages/technician/TechnicianHistoryPage"));
const TechnicianEarningsPage = lazyWithReload(() => import("./pages/technician/TechnicianEarningsPage"));
const TechnicianReviewsPage = lazyWithReload(() => import("./pages/technician/TechnicianReviewsPage"));
const TechnicianProfile = lazyWithReload(() => import("./pages/technician/TechnicianProfile"));
const TechnicianSettings = lazyWithReload(() => import("./pages/technician/TechnicianSettings"));
const JobDeepLink = lazyWithReload(() => import("./pages/technician/JobDeepLink"));

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, loading } = useAuth();
  const location = window.location.pathname;
  const leaving = useIsLeaving();

  if (loading || (!isAuthenticated && leaving)) {
    return <PageLoading />;
  }

  if (!isAuthenticated) {
    sessionStorage.setItem('returnUrl', location);
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

const resolveRouteFromCustomUrl = (rawUrl: string): string | null => {
  if (!rawUrl) return null;

  try {
    const parsed = new URL(rawUrl);
    const protocol = String(parsed.protocol || "").toLowerCase();
    // A fleet driver's trip link, opened from WhatsApp straight into the app.
    if (protocol === "https:" && /(^|\.)resqnow\.org$/i.test(parsed.hostname) && tripTokenFromPath(parsed.pathname)) {
      return parsed.pathname;
    }
    if (!protocol.startsWith("resqnow")) return null;

    const hostAndPath = `/${parsed.host}${parsed.pathname}`.replace(/\/{2,}/g, "/");
    let routePath = `${hostAndPath}${parsed.search}`;

    if (routePath.includes("auth/callback")) {
      routePath = routePath.replace("auth/callback", "auth/success");
      return routePath;
    }

    if (routePath.includes("auth/failed")) {
      const errorParam = parsed.searchParams.get("error") || "google_auth_failed";
      return `/login?error=${encodeURIComponent(errorParam)}`;
    }

    if (routePath === "/auth") {
      return "/";
    }

    if (routePath.startsWith("/auth/")) {
      routePath = routePath.replace(/^\/auth/, "");
    }

    if (!routePath.startsWith("/")) {
      routePath = `/${routePath}`;
    }

    return routePath;
  } catch {
    return null;
  }
};

const AppRuntimeBridge = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const navigateToPath = (path: string, options?: { replace?: boolean; state?: unknown }) => {
      const normalizedPath = String(path || "").trim();
      if (!normalizedPath) return;
      navigate(normalizedPath, {
        replace: options?.replace !== false,
        state: options?.state,
      });
    };

    const handleCustomUrl = (rawUrl?: string | null) => {
      const routePath = resolveRouteFromCustomUrl(String(rawUrl || "").trim());
      if (!routePath) return;
      navigateToPath(routePath, { replace: true });
    };

    const handleAppNavigate = (event: Event) => {
      const customEvent = event as CustomEvent<AppNavigateEventDetail>;
      const path = String(customEvent.detail?.path || "").trim();
      if (!path) return;
      navigateToPath(path, {
        replace: customEvent.detail?.replace,
        state: customEvent.detail?.state,
      });
    };

    const urlListener = CapacitorApp.addListener("appUrlOpen", (data) => {
      handleCustomUrl(data?.url);
    });

    CapacitorApp.getLaunchUrl()
      .then((launchData) => {
        handleCustomUrl(launchData?.url);
      })
      .catch((error) => {
        console.warn("Failed to resolve launch URL", error);
      });

    if (typeof window !== "undefined") {
      window.addEventListener(APP_NAVIGATE_EVENT, handleAppNavigate as EventListener);
    }

    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener(APP_NAVIGATE_EVENT, handleAppNavigate as EventListener);
      }
      urlListener.then(listener => listener.remove());
    };
  }, [navigate]);

  return null;
};

const App = () => {

  useEffect(() => {
    // set up a global error listener so unhandled promise rejections
    // or runtime errors do not crash the webview and are logged to console
    setupGlobalErrorHandlers();
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider defaultTheme="light" storageKey="vite-ui-theme">
          <BrowserRouter>
            <AppRuntimeBridge />
            <ScrollToTop />
            <PageVisitTracker />
            <AdminAuthProvider>
              <AuthProvider>
                <TechnicianAuthProvider>
                  <AppAnalyticsBridge />
                  <AppAnalyticsConsent mode="prompt" />
                  <SocketProvider>
                    <TechnicianJobProvider>
                      <AppUpdateProvider>
                      <FCMWrapper>
                        <TooltipProvider>
                          <Sonner />
                          <Suspense fallback={null}><HeyResQNow /></Suspense>
                          {/* ResQNow-Thozhan opens over the page the customer is on, and fades off the one they go to. */}
                          <ThozhanVisits thozhan={<ProtectedRoute><VoiceThozhanPage /></ProtectedRoute>}>
                          <Suspense fallback={routeFallback}>
                            <Routes>
                            {/* Auth routes */}
                            <Route path="/login" element={<ByScreen desktop={<SiteLogin />} phone={<Login />} />} />
                            <Route path='/forgot-password' element={<ByScreen desktop={<SitePassword mode='request' />} phone={<PasswordRecovery role='user' mode='request' />} />} />
                            <Route path='/reset-password' element={<ByScreen desktop={<SitePassword mode='reset' />} phone={<PasswordRecovery role='user' mode='reset' />} />} />
                            <Route path='/verify-recovery-email' element={<ByScreen desktop={<SitePassword mode='verify' />} phone={<PasswordRecovery role='user' mode='verify' />} />} />
                            {/* Technicians: the office calls back and gives a temporary password; email stays for those who set it up. */}
                            <Route path='/technician/forgot-password' element={<TechnicianPasswordHelp />} />
                            <Route path='/technician/forgot-password/email' element={<PasswordRecovery role='technician' mode='request' />} />
                            <Route path='/technician/new-password' element={<TechnicianNewPassword />} />
                            <Route path='/technician/reset-password' element={<PasswordRecovery role='technician' mode='reset' />} />
                            <Route path='/technician/verify-recovery-email' element={<PasswordRecovery role='technician' mode='verify' />} />
                            <Route path="/register" element={<ByScreen desktop={<SiteRegister />} phone={<Register />} />} />
                            <Route path="/otp-verify" element={<ByScreen desktop={<SiteEmailCode />} phone={<OTPVerify />} />} />
                            <Route path="/confirm-email" element={<ConfirmEmail />} />
                            <Route path="/auth/success" element={<AuthSuccess />} />
                            {/* ResQNow-Thozhan, a full-screen conversation that fills the request form, is drawn by ThozhanVisits */}
                            <Route path="/thozhan" element={null} />
                            {/* A fleet driver's job, opened from the link the owner sent. No login. */}
                            <Route path="/d/:token" element={<DriverTrip />} />

                            {/* Main app routes with AppLayout */}
                            <Route path="/" element={<AppLayout />}>
                              <Route index element={<Index />} />
                              {/* The company website on a computer. A phone keeps the app's own page, or its home where the app has none. */}
                              <Route path="platform" element={<ByScreen desktop={<SitePlatform />} />} />
                              <Route path="meet-thozhan" element={<ByScreen desktop={<SiteMeetThozhan />} />} />
                              <Route path="coming-soon" element={<ByScreen desktop={<SiteComingSoon />} />} />
                              <Route path="services" element={<ByScreen desktop={<SiteServices />} phone={<ServicesPage />} />} />
                              <Route path="solutions" element={<ByScreen desktop={<SiteSolutions />} />} />
                              <Route path="insurance-and-brands" element={<ByScreen desktop={<SiteInsuranceAndBrands />} />} />
                              <Route path="technicians" element={<ByScreen desktop={<SiteTechnicians />} phone={<Navigate to="/technician/landing" replace />} />} />
                              <Route path="about" element={<ByScreen desktop={<SiteStory />} phone={<About />} />} />
                              <Route path="cities" element={<ByScreen desktop={<SiteCities />} phone={<CitiesPage />} />} />
                              <Route path="why-resqnow" element={<ByScreen desktop={<SitePlatform />} phone={<WhyResQNow />} />} />
                              <Route path="contact" element={<ByScreen desktop={<SiteContact />} phone={<Contact />} />} />
                              <Route path="emergency" element={<ByScreen desktop={<Navigate to="/request-service/emergency" replace />} phone={<Emergency />} />} />
                              <Route path="privacy-policy" element={<ByScreen desktop={<SitePrivacy />} phone={<PrivacyPolicy />} />} />
                              {/* Google Play links here, so it opens without signing in. */}
                              <Route path="delete-account" element={<ByScreen desktop={<SiteDeleteAccount />} phone={<DeleteAccount />} />} />
                              <Route path="terms-of-service" element={<ByScreen desktop={<SiteTerms />} phone={<TermsOfService />} />} />

                              <Route path="request-service" element={<ByScreen desktop={<SiteRequest />} phone={<Navigate to="/services" replace />} />} />
                              <Route path="request-service/:serviceId" element={<ByScreen desktop={<SiteRequest />} phone={<VehicleServiceSelector />} />} />
                              <Route path="request-service/:serviceId/car" element={<ProtectedRoute><ByScreen desktop={<SiteRequest family="car" />} phone={<CarServiceRequest />} /></ProtectedRoute>} />
                              <Route path="request-service/:serviceId/bike" element={<ProtectedRoute><ByScreen desktop={<SiteRequest family="bike" />} phone={<BikeServiceRequest />} /></ProtectedRoute>} />
                              <Route path="request-service/:serviceId/commercial" element={<ProtectedRoute><ByScreen desktop={<SiteRequest family="commercial" />} phone={<CommercialServiceRequest />} /></ProtectedRoute>} />
                              <Route path="request-service/:serviceId/ev" element={<ProtectedRoute><ByScreen desktop={<SiteRequest family="ev" />} phone={<EVServiceRequest />} /></ProtectedRoute>} />
                              <Route path="request-service-tracking/:requestId" element={<ProtectedRoute><RequestTracking /></ProtectedRoute>} />
                              <Route path="service-tracking/:serviceId" element={<ProtectedRoute><RequestTracking /></ProtectedRoute>} />
                              <Route path="payment/:serviceId" element={<ProtectedRoute><RequestTracking /></ProtectedRoute>} />
                              <Route path="service-summary/:serviceId" element={<ProtectedRoute><RequestTracking /></ProtectedRoute>} />
                              <Route path="settings" element={<ProtectedRoute><ByScreen desktop={<SiteAccount pane="settings" />} phone={<Settings />} /></ProtectedRoute>} />
                              <Route path="profile" element={<ProtectedRoute><ByScreen desktop={<SiteAccount pane="profile" />} phone={<Settings />} /></ProtectedRoute>} />
                              <Route path="subscription" element={<ProtectedRoute><WhilePlansAreSold><ByScreen desktop={<SiteAccount pane="plans" />} phone={<Subscription />} /></WhilePlansAreSold></ProtectedRoute>} />
                              <Route path="my-requests" element={<ProtectedRoute><ByScreen desktop={<SiteAccount pane="requests" />} phone={<MyRequests />} /></ProtectedRoute>} />
                              {/* Checklist #21: these addresses showed made-up updates and a "sent" message that went nowhere. */}
                              <Route path="notifications" element={<Navigate to="/my-requests" replace />} />
                              <Route path="my-garage" element={<ProtectedRoute><ByScreen desktop={<SiteAccount pane="garage" />} phone={<MyGaragePage />} /></ProtectedRoute>} />
                              <Route path="my-garage/add" element={<ProtectedRoute><ByScreen desktop={<SiteAccount pane="garage" />} phone={<MyGaragePage />} /></ProtectedRoute>} />
                              <Route path="marketplace" element={<Marketplace />} />
                              {/* Checklist #30: the parts store is coming later; both addresses show its coming-soon page. */}
                              <Route path="marketplace/product/:id" element={<Marketplace />} />
                              <Route path="service-communication/:serviceId" element={<Navigate to="/my-requests" replace />} />
                              <Route path="map" element={<MapPage />} />
                              <Route path="job/:jobId" element={<JobDeepLink />} />
                            </Route>

                            {/* Technician portal routes */}
                            <Route path="/technician" element={<TechnicianLayout />}>
                              <Route path="landing" element={<ByScreen desktop={<Navigate to="/technicians" replace />} phone={<TechnicianLanding />} />} />
                              <Route path="login" element={<TechnicianLogin />} />
                              <Route path="register" element={<TechnicianJoin />} />
                              {/* The full form: the office sends this link after they have spoken. */}
                              <Route path="register/form" element={<TechnicianRegister />} />
                              <Route path="verification" element={<TechnicianProtectedRoute><TechnicianVerification /></TechnicianProtectedRoute>} />
                              <Route path="dashboard" element={<TechnicianProtectedRoute><TechnicianDashboard /></TechnicianProtectedRoute>} />
                              <Route path="active-job" element={<TechnicianProtectedRoute><FleetJobsGoToBoard><ActiveJob /></FleetJobsGoToBoard></TechnicianProtectedRoute>} />
                              <Route path="active-job/:requestId" element={<TechnicianProtectedRoute><FleetJobsGoToBoard><ActiveJob /></FleetJobsGoToBoard></TechnicianProtectedRoute>} />
                              <Route path="history" element={<TechnicianProtectedRoute><TechnicianHistoryPage /></TechnicianProtectedRoute>} />
                              <Route path="earnings" element={<TechnicianProtectedRoute><TechnicianEarningsPage /></TechnicianProtectedRoute>} />
                              <Route path="reviews" element={<TechnicianProtectedRoute><TechnicianReviewsPage /></TechnicianProtectedRoute>} />
                              <Route path="profile" element={<TechnicianProtectedRoute><TechnicianProfile /></TechnicianProtectedRoute>} />
                              <Route path="settings" element={<TechnicianProtectedRoute><TechnicianSettings /></TechnicianProtectedRoute>} />
                            </Route>

                            {/* Admin portal: one side bar for everything; old addresses redirect */}
                            {adminPortalRoutes}

                            {/* 404 page */}
                            <Route path="*" element={<NotFound />} />
                            </Routes>
                          </Suspense>
                          </ThozhanVisits>
                        </TooltipProvider>
                      </FCMWrapper>
                      </AppUpdateProvider>
                    </TechnicianJobProvider>
                  </SocketProvider>
                </TechnicianAuthProvider>
              </AuthProvider>
            </AdminAuthProvider>
          </BrowserRouter>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
};

export default App;
