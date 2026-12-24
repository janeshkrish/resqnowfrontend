import { beforeEach, describe, expect, it } from "vitest";

import { endFinishedVisit, setStaySignedIn, staysSignedIn } from "./staySignedIn";

const TOKEN = "resqnow_user_token";
const closeBrowser = () => { document.cookie = "resqnow_visit=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT"; };

describe("Stay signed in", () => {
  beforeEach(() => {
    localStorage.clear();
    closeBrowser();
    localStorage.setItem(TOKEN, "a-token");
    localStorage.setItem("isAuthenticated", "true");
  });

  it("is on for everyone who has not chosen, and nothing is ever forgotten", () => {
    expect(staysSignedIn()).toBe(true);
    endFinishedVisit();
    expect(localStorage.getItem(TOKEN)).toBe("a-token");
    expect(document.cookie).not.toContain("resqnow_visit");
  });

  it("turned off, the customer stays signed in while the browser is open and is forgotten once it was closed", () => {
    setStaySignedIn(false);
    endFinishedVisit(); // another tab, or the page loaded again
    expect(localStorage.getItem(TOKEN)).toBe("a-token");
    closeBrowser();
    endFinishedVisit();
    expect(localStorage.getItem(TOKEN)).toBeNull();
    expect(localStorage.getItem("isAuthenticated")).toBeNull();
    // The choice itself is kept for the next person at this computer.
    expect(staysSignedIn()).toBe(false);
  });

  it("turned on again, closing the browser changes nothing", () => {
    setStaySignedIn(false);
    setStaySignedIn(true);
    closeBrowser();
    endFinishedVisit();
    expect(localStorage.getItem(TOKEN)).toBe("a-token");
  });
});
