import { useLocation } from "react-router-dom";

/**
 * True while the app is already on its way to another page. The router keeps the old page until the code of the new
 * one is here; someone who has just logged out must not be sent to the login page by the page they are leaving.
 */
export function useIsLeaving(): boolean {
  return useLocation().pathname !== window.location.pathname;
}
