/** Where each part of the website lives. */
export const to = {
  home: "/", platform: "/platform", thozhan: "/meet-thozhan", services: "/services", solutions: "/solutions", connect: "/insurance-and-brands",
  technicians: "/technicians", story: "/about", next: "/coming-soon", cities: "/cities", contact: "/contact",
  ask: "/request-service", sos: "/request-service/emergency", login: "/login", register: "/register", forgot: "/forgot-password", requests: "/my-requests", garage: "/my-garage", profile: "/profile", plans: "/subscription", settings: "/settings", privacy: "/privacy-policy", terms: "/terms-of-service", leave: "/delete-account",
  join: "/technician/register", technicianLogin: "/technician/login", technicianHome: "/technician/dashboard",
} as const;
/** The pages that exist only on the desktop website; a phone opens the app's home instead. */
export const DESKTOP_ONLY = [to.platform, to.thozhan, to.solutions, to.connect, to.technicians, to.next] as const;
export const requestPath = (service: string) => `/request-service/${service}`;
