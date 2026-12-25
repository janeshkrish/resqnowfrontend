import { expect, test, type Locator, type Page } from "@playwright/test";

import { TECHNICIAN, fakeSocketServer, openInAndroidApp, slideToAccept, stripValue } from "./fixtures/technicianPortal";

// A technician who allowed location; the test browser blocks it unless told otherwise.
test.use({ permissions: ["geolocation"], geolocation: { latitude: 11.0168, longitude: 76.9558 } });

// A job offer as resqnowbackend/services/dispatchQueueService.js sends it on the socket.
const offer = {
  id: "6101",
  requestId: "6101",
  jobId: "6101",
  offerId: "7101",
  isTowing: false,
  customerName: "Asha",
  serviceType: "flat-tyre",
  vehicleType: "car",
  location: { lat: 11.0168, lng: 76.9558, address: "21, Race Course Road, Coimbatore" },
  address: "21, Race Course Road, Coimbatore",
  distance: "2.4 km",
  eta: "8 min",
  amount: 350,
  technicianEstimatedEarning: 350,
  landmark: "Opposite the petrol bunk",
};

// What resqnowbackend/services/notificationService.js pushes for the same offer.
const offerPush = {
  event: "job_offer",
  type: "EMERGENCY_JOB",
  requestId: "6101",
  jobId: "6101",
  offerId: "7101",
  serviceType: "flat-tyre",
  customerName: "Asha",
  locationDistance: "2.4 km",
  priceAmount: "350",
  deepLinkPath: "/job/6101",
};

type Call = { method: string; path: string; body: unknown };

// Shaped like a real technician login token: accepting a job reads the technician id from it.
const TECHNICIAN_TOKEN = ["e30", Buffer.from(JSON.stringify({ type: "technician", id: 7 })).toString("base64url"), "e2e"].join(".");

async function signInTechnician(page: Page, options: { onJob?: boolean; openOffer?: boolean } = {}) {
  const errors: string[] = [];
  const calls: Call[] = [];
  let accepted = false;
  page.on("pageerror", (error) => errors.push(error.message));
  // A signed-in technician: the test token only ever reaches the mocked API below.
  await page.addInitScript((token) => localStorage.setItem("resqnow_technician_token", token), TECHNICIAN_TOKEN);
  await page.route((url) => url.hostname === "api.e2e.test", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const reply = (status: number, body: unknown) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (request.method() !== "GET") calls.push({ method: request.method(), path, body: request.postDataJSON() });

    if (path === "/api/technicians/me") {
      return reply(200, TECHNICIAN);
    }
    if (path === "/api/technicians/me/active-job" || path === "/api/technician/active-job/7") {
      if (accepted) return reply(200, { id: "6101", requestId: "6101", status: "accepted", serviceType: "flat-tyre", customerName: "Asha", address: offer.address, amount: 350 });
      if (options.onJob) return reply(200, { id: "5900", requestId: "5900", status: "arrived", serviceType: "battery", customerName: "Ravi", address: "Gandhipuram" });
      return reply(200, null);
    }
    // The offers this technician can still take: one was sent while the app was closed.
    if (path === "/api/technicians/me/offers") return reply(200, { offers: options.openOffer && !accepted ? [{ requestId: "6101", offerId: "7101", serviceType: "flat-tyre", sentAt: new Date().toISOString(), expiresIn: 24 }] : [] });
    if (path === "/api/service-requests/6101/technician-offer") {
      // The offer lookup measures the distance itself and carries no travel time (routes/service_requests.js).
      return reply(200, { available: true, request: { ...offer, eta: undefined, distance: 2.4, locationDistance: "2.4 km", status: "pending", offer_status: "pending" } });
    }
    if (path === "/api/jobs/accept") {
      if (request.method() !== "POST" || request.postDataJSON().jobId !== offer.requestId || request.postDataJSON().offerId !== offer.offerId) {
        return reply(409, { code: "stale_offer", error: "The acceptance must identify the current offer." });
      }
      accepted = true;
      return reply(200, { success: true, request: { id: "6101", status: "accepted" } });
    }
    if (path === "/api/service-requests/6101/technician-status") return reply(200, { success: true, status: "rejected" });
    if (path === "/api/technicians/requests" || path === "/api/technicians/me/notifications") return reply(200, []);
    return reply(404, {});
  });
  return { errors, calls };
}

/** The browser's notification permission; the prompt answers with `window.__notificationAnswer`. */
async function fakeNotificationPermission(page: Page, initial: NotificationPermission) {
  await page.addInitScript((start) => {
    let state: NotificationPermission = start;
    Object.defineProperty(Notification, "permission", { configurable: true, get: () => state });
    Notification.requestPermission = async () => {
      const answer = (window as unknown as { __notificationAnswer?: NotificationPermission }).__notificationAnswer;
      if (answer) state = answer;
      return state;
    };
  }, initial);
}

/** The page is on screen and the app listens for pushes, as when a technician has it open. */
async function pushReady(page: Page, pageContent: Locator) {
  await expect(pageContent).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __android: { pushListeners(): number } }).__android.pushListeners()))
    .toBeGreaterThan(0);
}

test.describe("web app", () => {
  test("dashboard: a new request pops up the request card, and sliding accepts it", async ({ page }) => {
    const socket = await fakeSocketServer(page);
    const { errors, calls } = await signInTechnician(page);
    await page.goto("/technician/dashboard");
    await socket.joined(2);

    // The backend sends each offer twice on the socket: still one card.
    socket.send("JOB_ALERT", offer);
    socket.send("job_offer", offer);

    const card = page.getByRole("dialog");
    await expect(card).toBeVisible();
    await expect(card.getByRole("heading", { name: /flat tyre/i })).toBeVisible();
    // Every figure on the card is the offer's own: nothing is filled in by the page.
    await expect(stripValue(card, "You earn")).toHaveText("₹350");
    await expect(stripValue(card, "Distance")).toHaveText("2.4 km");
    await expect(stripValue(card, "Reach in")).toHaveText("8 min");
    await expect(card.getByTestId("job-location")).toContainText("21, Race Course Road, Coimbatore");
    await expect(card.getByTestId("job-location")).toContainText("Opposite the petrol bunk");
    await expect(card.getByRole("timer")).toContainText("sec");
    await expect(page.getByRole("dialog")).toHaveCount(1);

    await slideToAccept(card);
    await expect(page).toHaveURL(/\/technician\/active-job\/6101$/);
    expect(calls).toContainEqual({ method: "POST", path: "/api/jobs/accept", body: { jobId: "6101", offerId: "7101" } });
    expect(errors).toEqual([]);
  });

  for (const path of ["/technician/dashboard", "/technician/earnings"]) {
    test(`a request sent while the app was closed shows its card when the app opens: ${path}`, async ({ page }) => {
      await fakeSocketServer(page);
      const { errors, calls } = await signInTechnician(page, { openOffer: true });
      await page.goto(path);
      const card = page.getByRole("dialog");
      await expect(card.getByRole("heading", { name: /flat tyre/i })).toBeVisible();
      await expect(stripValue(card, "You earn")).toHaveText("₹350");
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await slideToAccept(card);
      await expect(page).toHaveURL(/\/technician\/active-job\/6101$/);
      expect(calls).toContainEqual({ method: "POST", path: "/api/jobs/accept", body: { jobId: "6101", offerId: "7101" } });
      expect(errors).toEqual([]);
    });
  }

  test("the request card rings the landline ring that ships with the app", async ({ page }) => {
    // Records what the page plays; a headless browser may refuse to make the sound itself.
    await page.addInitScript(() => {
      const played: string[] = [];
      Object.assign(window, { __played: played });
      HTMLMediaElement.prototype.play = function play(this: HTMLMediaElement) {
        played.push(this.currentSrc || this.src);
        return Promise.resolve();
      };
    });
    const socket = await fakeSocketServer(page);
    const { errors } = await signInTechnician(page);
    await page.goto("/technician/dashboard");
    await socket.joined(2);

    socket.send("JOB_ALERT", offer);
    await expect(page.getByRole("dialog")).toBeVisible();
    const played = () => page.evaluate(() => (window as unknown as { __played: string[] }).__played);
    await expect.poll(played).toContainEqual(expect.stringMatching(/\/sounds\/job-ring\.wav$/));
    // Only the ring: nothing streams from another website any more.
    for (const src of await played()) expect(src).toMatch(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/sounds\/job-ring\.wav$/);

    // The file is part of the app: a 3-second WAV, one cycle of the double ring.
    const file = await page.request.get("/sounds/job-ring.wav");
    expect(file.status()).toBe(200);
    const bytes = await file.body();
    expect(bytes.subarray(0, 4).toString("latin1")).toBe("RIFF");
    expect(bytes.subarray(8, 12).toString("latin1")).toBe("WAVE");
    const rate = bytes.readUInt32LE(24);
    const dataBytes = bytes.length - 44;
    expect(dataBytes / (rate * 2)).toBeCloseTo(3, 2);
    expect(errors).toEqual([]);
  });

  test("other technician pages: a new request pops up the same card (it used to show only on the dashboard)", async ({ page }) => {
    const socket = await fakeSocketServer(page);
    const { errors, calls } = await signInTechnician(page);
    await page.goto("/technician/history");
    await socket.joined();

    socket.send("JOB_ALERT", offer);
    socket.send("job_offer", offer);

    const card = page.getByRole("dialog");
    await expect(card).toBeVisible();
    await expect(card).toContainText(/flat tyre/i);
    await expect(stripValue(card, "You earn")).toHaveText("₹350");
    await expect(page.getByRole("dialog")).toHaveCount(1);
    if (process.env.REQUEST_SHOTS_DIR) await page.screenshot({ path: `${process.env.REQUEST_SHOTS_DIR}/${test.info().project.name}-job-alert-history.png` });

    // Rejecting hands the job to the next technician straight away.
    await card.getByRole("button", { name: "Reject" }).click();
    await expect(card).toBeHidden();
    await expect.poll(() => calls).toContainEqual({
      method: "PATCH",
      path: "/api/service-requests/6101/technician-status",
      body: { status: "rejected" },
    });
    expect(errors).toEqual([]);
  });

  test("the card says the job is gone when another technician takes it first", async ({ page }) => {
    const socket = await fakeSocketServer(page);
    const { errors } = await signInTechnician(page);
    await page.goto("/technician/earnings");
    await socket.joined();

    socket.send("job_offer", offer);
    const card = page.getByRole("dialog");
    await expect(card).toBeVisible();

    socket.send("job:revoked", { requestId: "6101" });
    await expect(card).toContainText("Offer closed");
    await expect(card).toContainText("This job has already been taken by another technician.");
    await card.getByRole("button", { name: "Dismiss" }).click();
    await expect(card).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("a technician already on a job does not get new request cards", async ({ page }) => {
    const socket = await fakeSocketServer(page);
    const { errors } = await signInTechnician(page, { onJob: true });
    await page.goto("/technician/history");
    await socket.joined();

    socket.send("job_offer", offer);
    await page.waitForTimeout(2000);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("the dashboard asks the technician to turn on notifications, then gets out of the way", async ({ page }) => {
    // The technician closed the browser's own prompt at sign-in without answering it.
    await fakeNotificationPermission(page, "default");
    const { errors } = await signInTechnician(page);
    await page.goto("/technician/dashboard");

    const banner = page.getByTestId("job-alerts-banner");
    await expect(banner).toContainText("Don’t miss a job");
    await expect(banner).toContainText("Turn on notifications");
    // This time they answer Allow.
    await page.evaluate(() => Object.assign(window, { __notificationAnswer: "granted" }));
    await banner.getByRole("button", { name: "Turn on" }).click();
    await expect(banner).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("the dashboard says when a blocked location keeps nearby jobs away", async ({ page }) => {
    await page.addInitScript(() => {
      const ask = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = async (what) => (what.name === "geolocation" ? ({ state: "denied" } as PermissionStatus) : ask(what));
    });
    await fakeNotificationPermission(page, "granted");
    const { errors } = await signInTechnician(page);
    await page.goto("/technician/dashboard");

    const banner = page.getByTestId("job-alerts-banner");
    await expect(banner).toContainText("Location is blocked, so nearby jobs can’t reach you.");
    await expect(banner.getByRole("listitem")).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test("the dashboard explains how to unblock notifications when the site is blocked", async ({ page }) => {
    await fakeNotificationPermission(page, "denied");
    const { errors } = await signInTechnician(page);
    await page.goto("/technician/dashboard");

    const banner = page.getByTestId("job-alerts-banner");
    await expect(banner).toContainText("Notifications are blocked. Allow them from the lock icon next to the address, then reload.");
    await expect(banner.getByRole("button", { name: "Turn on" })).toHaveCount(0);
    await banner.getByRole("button", { name: "Hide for now" }).click();
    await expect(banner).toBeHidden();
    expect(errors).toEqual([]);
  });
});

test.describe("Android app", () => {
  test("a new request pops up the request card while the app is open (it used to be skipped)", async ({ page }) => {
    await openInAndroidApp(page);
    const socket = await fakeSocketServer(page);
    const { errors } = await signInTechnician(page);
    await page.goto("/technician/dashboard");
    await socket.joined(2);

    socket.send("JOB_ALERT", offer);
    const card = page.getByRole("dialog");
    await expect(card).toBeVisible();
    await expect(card).toContainText(/flat tyre/i);
    expect(errors).toEqual([]);
  });

  test("a request that arrives as a push notification while the app is open pops up the card", async ({ page }) => {
    await openInAndroidApp(page);
    const { errors } = await signInTechnician(page);
    await page.goto("/technician/dashboard");
    await pushReady(page, page.getByRole("heading", { name: /Arun Kumar/ }));

    // No socket here: the push alone brings the card, with the details read from the backend.
    await page.evaluate((data) => (window as unknown as { __android: { push(d: unknown): void } }).__android.push(data), offerPush);
    const card = page.getByRole("dialog");
    await expect(card).toBeVisible();
    await expect(card).toContainText(/flat tyre/i);
    await expect(card.getByTestId("job-location")).toContainText("Opposite the petrol bunk");
    // The lookup carries no travel time, so the card shows a dash instead of inventing one.
    await expect(stripValue(card, "Reach in")).toHaveText("—");

    // The same offer pushed again, or closed by a push, does not stack up cards.
    await page.evaluate((data) => (window as unknown as { __android: { push(d: unknown): void } }).__android.push(data), offerPush);
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await page.evaluate(() =>
      (window as unknown as { __android: { push(d: unknown): void } }).__android.push({ event: "job:revoked", type: "JOB_REVOKED", requestId: "6101" }),
    );
    await expect(card).toContainText("This job has already been taken by another technician.");
    expect(errors).toEqual([]);
  });

  test("a pushed request also pops up on the other technician pages", async ({ page }) => {
    await openInAndroidApp(page);
    const { errors } = await signInTechnician(page);
    await page.goto("/technician/profile");
    await pushReady(page, page.getByTestId("technician-me"));

    await page.evaluate((data) => (window as unknown as { __android: { push(d: unknown): void } }).__android.push(data), offerPush);
    const card = page.getByRole("dialog");
    await expect(card).toBeVisible();
    await expect(card).toContainText(/flat tyre/i);
    await expect(page).toHaveURL(/\/technician\/profile$/);
    expect(errors).toEqual([]);
  });

  test("the dashboard points to the phone settings that keep alerts coming with the screen off", async ({ page }) => {
    await openInAndroidApp(page, { notificationsEnabled: true, fullScreenAllowed: false, ignoringBatteryOptimizations: false });
    const { errors } = await signInTechnician(page);
    await page.goto("/technician/dashboard");

    const banner = page.getByTestId("job-alerts-banner");
    await expect(banner).toContainText("Show new jobs on the lock screen");
    await expect(banner).toContainText("Let ResQNow work when the screen is off");
    await expect(banner).toContainText("Battery → Unrestricted");
    if (process.env.REQUEST_SHOTS_DIR) {
      await page.waitForTimeout(3500); // The app's splash screen (SplashWrapper) plays first.
      await page.screenshot({ path: `${process.env.REQUEST_SHOTS_DIR}/${test.info().project.name}-job-alerts-banner.png` });
    }
    await banner.getByRole("button", { name: "Allow" }).click();
    await banner.getByRole("button", { name: "Open", exact: true }).click();
    const opened = await page.evaluate(() =>
      (window as unknown as { __android: { calls: Array<{ plugin: string; method: string; options: { target?: string } }> } }).__android.calls
        .filter((call) => call.plugin === "JobAlerts" && call.method === "openSettings")
        .map((call) => call.options.target),
    );
    expect(opened).toEqual(["fullScreen", "battery"]);
    expect(errors).toEqual([]);
  });
});
