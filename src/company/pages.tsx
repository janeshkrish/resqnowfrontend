import type { ReactElement } from "react";
import { Navigate } from "react-router-dom";

import { useIsPhone } from "@/hooks/use-mobile";
import { lazyWithReload } from "@/lib/lazyWithReload";

// Each page of the desktop website is fetched when it is opened, and never on a phone.
export const SiteShell = lazyWithReload(() => import("./Shell"));
export const SiteHome = lazyWithReload(() => import("./pages/Home"));
export const SiteServices = lazyWithReload(() => import("./pages/Services"));
export const SitePlatform = lazyWithReload(() => import("./pages/Platform"));
export const SiteComingSoon = lazyWithReload(() => import("./pages/ComingSoon"));
export const SiteMeetThozhan = lazyWithReload(() => import("./pages/MeetThozhan"));
export const SiteSolutions = lazyWithReload(() => import("./pages/Solutions"));
export const SiteInsuranceAndBrands = lazyWithReload(() => import("./pages/InsuranceAndBrands"));
export const SiteTechnicians = lazyWithReload(() => import("./pages/Technicians"));
export const SiteStory = lazyWithReload(() => import("./pages/Story"));
export const SiteCities = lazyWithReload(() => import("./pages/Cities"));
export const SiteLogin = lazyWithReload(() => import("./pages/Login"));
export const SiteRegister = lazyWithReload(() => import("./pages/Register"));
export const SiteEmailCode = lazyWithReload(() => import("./pages/EmailCode"));
export const SitePassword = lazyWithReload(() => import("./pages/Password"));
export const SitePrivacy = lazyWithReload(() => import("./pages/Legal").then((page) => ({ default: page.PrivacyPolicy })));
export const SiteTerms = lazyWithReload(() => import("./pages/Legal").then((page) => ({ default: page.TermsOfService })));
export const SiteDeleteAccount = lazyWithReload(() => import("./pages/DeleteAccount"));
export const SiteRequest = lazyWithReload(() => import("./pages/Request"));
export const SiteAccount = lazyWithReload(() => import("./pages/Account"));
export const SiteContact = lazyWithReload(() => import("./pages/Contact"));

/** The website's page on a computer, the app's own page on a phone. A page the app does not have opens its home there. */
export function ByScreen({ desktop, phone = <Navigate to="/" replace /> }: { desktop: ReactElement; phone?: ReactElement }) {
  return useIsPhone() ? phone : desktop;
}
