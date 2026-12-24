// "Stay signed in" on the desktop website. Off means the customer is logged out once the browser has been closed, for a
// shared computer. A phone never sets it, so nothing changes there.
import { setUserProfile, setUserToken } from "@/lib/api";
import { clearRequestDrafts } from "@/lib/requestDrafts";

const CHOICE_KEY = "resqnow_stay_signed_in";
/** Lives as long as the browser is open: every tab sees it, and closing the browser ends it. */
const VISIT_COOKIE = "resqnow_visit";

const visitIsOpen = () => document.cookie.split("; ").some((each) => each.startsWith(`${VISIT_COOKIE}=`));
const openVisit = () => { document.cookie = `${VISIT_COOKIE}=1; path=/; SameSite=Lax`; };

export const staysSignedIn = () => localStorage.getItem(CHOICE_KEY) !== "no";

export function setStaySignedIn(on: boolean) {
  if (on) localStorage.removeItem(CHOICE_KEY);
  else {
    localStorage.setItem(CHOICE_KEY, "no");
    openVisit();
  }
}

/** Called before the app starts: forgets the customer when they asked for that and the browser was closed since. */
export function endFinishedVisit() {
  if (staysSignedIn()) return;
  if (!visitIsOpen()) {
    setUserToken(null);
    setUserProfile(null);
    localStorage.removeItem("isAuthenticated");
    clearRequestDrafts();
  }
  openVisit();
}
