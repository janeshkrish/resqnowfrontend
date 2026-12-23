import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { openInAndroidApp } from "./fixtures/technicianPortal";
import { centredMoves, framedBounds, followMoves, pinTrack, serveTestMap } from "./fixtures/testMap";

const SHOTS = process.env.TRACKING_SHOTS_DIR;

const CUSTOMER_SPOT = { lat: 11.0168, lng: 76.9558 };
const DROP_SPOT = { lat: 11.0401, lng: 76.9903 };

test("a map that cannot load keeps tracking usable and can retry", async ({ page }) => {
  // No map pictures arrive until the test lets them.
  let tilesWork = false;
  const { seen } = await openTracking(page, request(), { tilesWork: () => tilesWork });
  await expect(page.getByText("Map is temporarily unavailable", { exact: true })).toBeVisible();
  await expect(page.getByTestId("tracking-card")).toBeVisible();
  await expect(page.getByText("Something went wrong", { exact: true })).toHaveCount(0);
  tilesWork = true;
  await page.getByRole("button", { name: "Retry map" }).click();
  await expect(page.getByText("Map is temporarily unavailable", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("application")).toBeVisible();
  await expect(technicianMarker(page)).toBeVisible();
  expect(seen.errors).toEqual([]);
});

type TrackedRequest = Record<string, unknown> & { status: string; payment_status: string };

/** A lockout request for a pickup truck, with Arun on the way: what the backend returns for it. */
const request = (overrides: Record<string, unknown> = {}): TrackedRequest => ({
  id: 5502,
  _id: "5502",
  user_id: 41,
  status: "en-route",
  payment_status: "pending",
  service_type: "lockout",
  vehicle_type: "commercial",
  vehicle_model: "Tata Yodha",
  address: "Bharathi Nagar, Ward 41, North Zone, Coimbatore 641001",
  location_lat: CUSTOMER_SPOT.lat,
  location_lng: CUSTOMER_SPOT.lng,
  created_at: new Date(Date.now() - 10 * 60_000).toISOString(),
  isTowing: false,
  price_locked: true,
  amount: 100,
  baseAmount: 100,
  platformFee: 10,
  razorpayFee: 0,
  finalAmount: 110,
  technician: {
    id: 7,
    name: "Arun Kumar",
    phone: "9876500000",
    rating: 4.8,
    completedJobs: 38,
    avatar_url: null,
    location: { lat: 11.0268, lng: 76.9458 },
  },
  ...overrides,
});

/** Stands in for the backend's socket server: acknowledges joins and sends events to every socket. */
async function fakeSocket(page: Page) {
  const sockets = new Set<WebSocketRoute>();
  await page.routeWebSocket(/\/socket\.io\//, (ws) => {
    sockets.add(ws);
    ws.send(`0${JSON.stringify({ sid: `e2e-${sockets.size}`, upgrades: [], pingInterval: 25000, pingTimeout: 20000, maxPayload: 1e6 })}`);
    ws.onClose(() => sockets.delete(ws));
    ws.onMessage((message) => {
      const text = String(message);
      if (text === "2") return ws.send("3");
      if (text.startsWith("40")) return ws.send(`40${JSON.stringify({ sid: `e2e-socket-${sockets.size}` })}`);
      const match = /^42(\d+)\[/.exec(text);
      if (match) ws.send(`43${match[1]}${JSON.stringify([{ ok: true }])}`);
    });
  });
  return { send: (event: string, data: unknown) => sockets.forEach((ws) => ws.send(`42${JSON.stringify([event, data])}`)) };
}

async function openTracking(page: Page, initial: TrackedRequest = request(), map: Parameters<typeof serveTestMap>[1] = {}) {
  const state = {
    request: initial,
    /** What the server says to a cancellation; "late" is the technician setting off first. */
    cancelAnswer: "ok" as "ok" | "late",
    /** The status the request has moved to by the time a late cancellation is refused. */
    statusAfterLate: "en-route",
    /** The server's coupon: how many uses this customer has left, or none on offer at all. */
    coupon: null as null | { left: number },
    /** Holds back the answer to a cash choice, so the waiting state can be seen. */
    cashGate: Promise.resolve(),
    /** Holds back quotes for one way of paying. */
    quoteGate: { cash: Promise.resolve(), upi: Promise.resolve() } as Record<string, Promise<void>>,
  };
  const seen = { cancels: [] as Array<Record<string, unknown>>, fetches: 0, quotes: 0, cash: [] as Array<Record<string, unknown>>, orders: [] as Array<Record<string, unknown>>, reviews: [] as Array<Record<string, unknown>>, errors: [] as string[] };
  page.on("pageerror", (error) => seen.errors.push(error.message));

  // A signed-in customer: the test token only ever reaches the mocked API below.
  await page.addInitScript(() => localStorage.setItem("resqnow_user_token", "e2e-customer-token"));
  const socket = await fakeSocket(page);
  await page.route((url) => url.hostname === "api.e2e.test", async (route) => {
    const call = route.request();
    const url = new URL(call.url());
    const method = call.method();
    const reply = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const json = () => { try { return JSON.parse(call.postData() || "{}"); } catch { return {}; } };

    if (url.pathname === "/api/auth/me") return reply(200, { id: 41, name: "Asha", email: "asha@example.test", phone: "9876543210", isVerified: true });
    if (url.pathname === "/api/payments/config") return reply(200, { currency: "INR" });
    if (url.pathname === "/api/service-requests/5502" && method === "GET") { seen.fetches += 1; return reply(200, state.request); }
    if (url.pathname === "/api/service-requests/5502/cancel" && method === "PATCH") {
      seen.cancels.push(json());
      if (state.cancelAnswer === "late") {
        state.request = { ...state.request, status: state.statusAfterLate };
        return reply(409, { error: "This request can no longer be cancelled. Cancelling closes once your technician is on the way.", code: "CANCEL_NOT_ALLOWED" });
      }
      state.request = { ...state.request, status: "cancelled", technician: null };
      return reply(200, { success: true, request: state.request });
    }
    if (url.pathname === "/api/payments/quote" && method === "POST") {
      seen.quotes += 1;
      const { paymentMode, couponCode } = json();
      const online = paymentMode !== "cash";
      await state.quoteGate[online ? "upi" : "cash"];
      const fee = online ? 2 : 0;
      const applied = couponCode === "RESQ10" && Boolean(state.coupon?.left);
      const off = applied ? 1 : 0;
      return reply(200, {
        success: true,
        breakdown: { currency: "INR", payment_mode: online ? "upi" : "cash", base_amount: 100, platform_fee_percent: 0.1, original_platform_fee: 10, discount_amount: off, platform_fee: 10 - off, payment_fee_percent: 0, razorpay_fee: fee, final_amount: 110 + fee - off },
        coupon: state.coupon
          ? { active: true, configured_code: "RESQ10", applied_coupon_code: applied ? "RESQ10" : null, is_applied: applied, reason: couponCode && !applied ? "Coupon refused." : null, discount_percent: 0.1, max_uses_per_user: 2, remaining_eligible_uses: state.coupon.left }
          : { active: false },
      });
    }
    if (url.pathname === "/api/payments/cash" && method === "POST") {
      seen.cash.push(json());
      await state.cashGate;
      const off = json().couponCode === "RESQ10" ? 1 : 0;
      const intent = { version: 1, intentId: "intent-1", technicianId: "tech-1", amountPaise: 11000 - off * 100, currency: "INR" };
      state.request = { ...state.request, payment_method: "cash", cash_payment_intent: intent };
      return reply(200, { success: true, pendingReceipt: true, cash_intent: intent });
    }
    if (url.pathname === "/api/users/reviews" && method === "POST") {
      seen.reviews.push(json());
      return reply(201, { success: true });
    }
    if (url.pathname === "/api/payments/create-order" && method === "POST") {
      seen.orders.push(json());
      // As the server does: the request is now to be paid online, whether or not Razorpay is finished.
      state.request = { ...state.request, payment_method: "razorpay" };
      return reply(200, { id: "order_e2e", key_id: "rzp_test_e2e", amount: 11200, total_amount: 112, currency: "INR" });
    }
    return reply(404, {});
  });
  await serveTestMap(page, map);

  await page.goto("/request-service-tracking/5502");
  await expect(page.getByTestId("tracking-card")).toBeVisible();
  // Coordinate input must wait for the opening, if any, to leave.
  await expect(page.getByTestId("app-splash")).toHaveCount(0);
  return { state, seen, socket };
}

/** The technician's position reaching the customer, with the backend's ETA attached. */
const fix = (overrides: Record<string, unknown> = {}) => {
  const now = new Date().toISOString();
  return {
    requestId: "5502",
    technicianId: 7,
    lat: 11.0251,
    lng: 76.9481,
    sequenceId: 12,
    recordedAt: now,
    receivedAt: now,
    eta: {
      requestId: "5502",
      etaSeconds: 300,
      distanceMeters: 1600,
      trafficAware: true,
      provider: "tomtom",
      calculatedAt: now,
      destinationLat: CUSTOMER_SPOT.lat,
      destinationLng: CUSTOMER_SPOT.lng,
    },
    ...overrides,
  };
};

/**
 * Sends the technician's position every two seconds until the page closes, as their phone does.
 * After 8 seconds without a new one the card adds its "Location is delayed" line and grows.
 * A position counts as new only when its sequence number is higher than the last.
 */
function keepReporting(page: Page, socket: Awaited<ReturnType<typeof fakeSocket>>) {
  let sequenceId = 100;
  const timer = setInterval(() => socket.send("tracking:location:v1", fix({ sequenceId: sequenceId += 1 })), 2_000);
  page.once("close", () => clearInterval(timer));
}

const isPhone = () => test.info().project.name === "phone";
const technicianMarker = (page: Page) => page.locator('[data-tracking-marker="technician"]');
const placeLabel = (page: Page, kind: "customer" | "drop") => page.locator(`[data-tracking-place="${kind}"] .tracking-place-marker__label`);
const card = (page: Page) => page.getByTestId("tracking-card");
const sheet = (page: Page) => page.getByTestId("tracking-sheet");
const cancelButton = (page: Page) => page.getByRole("button", { name: "Cancel request" });
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  // Let the app's opening splash and any sheet that is still rising finish first.
  await expect(page.getByTestId("app-splash")).toHaveCount(0);
  await page.evaluate(() => Promise.all(
    document.getAnimations()
      .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
      .map((animation) => animation.finished.catch(() => undefined)),
  ));
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
};

/** How much of the sheet shows above the bottom edge of the screen, once it has stopped moving. */
async function showing(page: Page) {
  const height = page.viewportSize()!.height;
  let last = -1;
  await expect.poll(async () => {
    const now = Math.round(height - (await sheet(page).boundingBox())!.y);
    const steady = now === last;
    last = now;
    return steady;
  }, { intervals: [150] }).toBe(true);
  return last;
}

/** Drags the card by its handle the way a thumb would. */
async function dragHandle(page: Page, dy: number) {
  const box = (await page.locator(".lt-grab").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy, { steps: 10 });
  await page.mouse.up();
}

/** On a phone the details sit behind the card; beside the map on a wide screen they are always open. */
async function openDetails(page: Page) {
  if (!isPhone()) return;
  await page.getByTestId("tracking-request").click();
  await expect(sheet(page)).toHaveAttribute("data-size", "expanded");
}

test.describe("technician on the way", () => {
  test("shows minutes left, the arrival time, who is coming and the fare", async ({ page }) => {
    const { socket, seen } = await openTracking(page);

    // Before the backend has sent an ETA nothing is guessed.
    await expect(card(page).locator(".lt-say")).toHaveText("Arun is on the way");
    await expect(page.getByTestId("tracking-big")).toHaveText("On the way");
    await expect(technicianMarker(page).locator(".tracking-tech-marker__badge")).toBeVisible();
    await expect(technicianMarker(page).locator(".tracking-tech-marker__eta")).toHaveCount(0);

    await expect.poll(async () => { socket.send("tracking:location:v1", fix()); return page.getByTestId("tracking-big").textContent(); }).toBe("5 min");
    await expect(card(page).locator(".lt-side")).toHaveText(/^Arrives by \d{1,2}:\d{2} (am|pm)$/);
    await expect(card(page).locator(".lt-sub")).toHaveText("1.6 km away · live traffic");
    socket.send("tracking:location:v1", fix({ sequenceId: 13 }));
    await expect(page.getByTestId("tracking-freshness")).toHaveText("Live");

    const who = page.getByTestId("tracking-technician");
    await expect(who).toContainText("Arun Kumar");
    await expect(who).toContainText("4.8 · 38 jobs · Verified");
    await expect(who.getByRole("link", { name: "Call Arun" })).toHaveAttribute("href", "tel:9876500000");
    await expect(who.getByRole("link", { name: "Message Arun" })).toHaveAttribute("href", "sms:9876500000");

    const row = page.getByTestId("tracking-request");
    await expect(row).toContainText("Lockout");
    await expect(row).toContainText("Tata Yodha · Commercial");
    await expect(row).toContainText("₹110");

    const steps = card(page).getByRole("list", { name: "Progress" }).getByRole("listitem");
    await expect(steps).toHaveText(["Found", "On the way", "At vehicle", "Done"]);
    await expect(steps.nth(1)).toHaveAttribute("aria-current", "step");

    // On the map: the technician's bike in a disc with the minutes over it, and the customer's own spot.
    const marker = technicianMarker(page);
    await expect(marker.locator(".tracking-tech-marker__eta")).toHaveText("5 min");
    await expect(marker.locator(".tracking-tech-marker__badge .rq-symbol")).toHaveText("two_wheeler");
    await expect(marker).not.toHaveClass(/is-stale/);
    await expect(placeLabel(page, "customer")).toHaveText("You");
    await expect(page.locator(".tracking-live-map")).not.toContainText("Technician");
    // The disc is a 44px circle whose middle is the map point: 18px below the middle of the marker's box.
    const placed = await marker.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const disc = el.querySelector(".tracking-tech-marker__badge")!.getBoundingClientRect();
      return {
        width: Math.round(disc.width),
        height: Math.round(disc.height),
        right: Math.round(disc.x + disc.width / 2 - (box.x + box.width / 2)),
        down: Math.round(disc.y + disc.height / 2 - (box.y + box.height / 2)),
      };
    });
    expect(placed).toEqual({ width: 44, height: 44, right: 0, down: 18 });
    const spot = (await page.locator('[data-tracking-place="customer"]').boundingBox())!;
    const dot = (await page.locator('[data-tracking-place="customer"] .tracking-place-marker__dot').boundingBox())!;
    expect(Math.round(dot.x + dot.width / 2 - (spot.x + spot.width / 2))).toBe(0);
    expect(Math.round(dot.y + dot.height / 2 - (spot.y + spot.height / 2))).toBe(18);
    await shot(page, "on-the-way");

    await openDetails(page);
    const details = page.getByTestId("tracking-details");
    await expect(details).toContainText("Help is coming to");
    await expect(details).toContainText("Bharathi Nagar, Ward 41, North Zone, Coimbatore 641001");
    const bill = page.getByTestId("tracking-bill");
    await expect(bill).toContainText("Technician charge₹100.00");
    await expect(bill).toContainText("Platform fee₹10.00");
    await expect(bill).toContainText("Total₹110.00");
    await expect(bill).toContainText("Price locked. You pay after the work is done.");
    await expect(details).toContainText(/Request #5502 · sent at \d{1,2}:\d{2} (am|pm)/);
    await shot(page, "details");

    expect(await noSideScroll(page)).toBe(true);
    expect(seen.errors).toEqual([]);
  });

  test("says when the technician's position is old and lets the customer refresh", async ({ page }) => {
    const { socket, seen } = await openTracking(page);
    const old = new Date(Date.now() - 12_000).toISOString();
    await expect.poll(async () => { socket.send("tracking:location:v1", fix({ recordedAt: old, receivedAt: old })); return page.getByTestId("tracking-freshness").textContent(); }).toBe("Delayed");

    const notice = card(page).getByRole("status");
    await expect(notice).toContainText("Location is delayed. Showing where Arun was last seen.");
    await expect(technicianMarker(page)).toHaveClass(/is-stale/);
    await shot(page, "delayed");
    const before = seen.fetches;
    await notice.getByRole("button", { name: "Refresh" }).click();
    await expect.poll(() => seen.fetches).toBeGreaterThan(before);
    await expect(card(page)).toBeVisible();
  });

  test("opens safety and help", async ({ page }) => {
    await openTracking(page);
    // On a phone SOS floats over the map; on a wide screen the site header has its own SOS,
    // so this request's help is opened from the details.
    if (isPhone()) await page.getByRole("button", { name: "Open safety and help" }).click();
    else await page.getByTestId("tracking-details").getByRole("button", { name: "Safety and emergency help" }).click();

    const help = page.getByRole("dialog", { name: "Safety and help" });
    await expect(help.getByRole("link", { name: "Open emergency assistance" })).toHaveAttribute("href", "/emergency");
    await expect(help.getByRole("link", { name: "Contact ResQNow support" })).toHaveAttribute("href", "/contact");
    await expect(help.getByRole("button", { name: "Share live tracking" })).toBeVisible();
    await shot(page, "sos");
    await page.keyboard.press("Escape");
    await expect(help).toBeHidden();
  });
});

test.describe("the card changes size on a phone", () => {
  test.beforeEach(() => { test.skip(!isPhone(), "On a wide screen the card sits beside the map and does not move."); });

  test("shrinks to a strip for the map, comes back, and opens for details", async ({ page }) => {
    const { socket, seen } = await openTracking(page);
    await expect.poll(async () => { socket.send("tracking:location:v1", fix()); return page.getByTestId("tracking-big").textContent(); }).toBe("5 min");
    keepReporting(page, socket);
    const screen = page.viewportSize()!.height;

    // As it opens: the whole card, ending exactly on the bottom edge.
    await expect(sheet(page)).toHaveAttribute("data-size", "half");
    const cardHeight = await showing(page);
    const peek = (await page.locator(".lt-peek").boundingBox())!;
    expect(Math.abs(peek.y + peek.height - screen)).toBeLessThanOrEqual(2);
    const mapBefore = (await page.locator(".lt-mapwrap").boundingBox())!.height;

    // Dragged down: a strip with the time and Call; the map takes the room.
    await dragHandle(page, 150);
    await expect(sheet(page)).toHaveAttribute("data-size", "collapsed");
    const stripHeight = await showing(page);
    expect(stripHeight).toBeGreaterThan(90);
    expect(stripHeight).toBeLessThan(150);
    expect(stripHeight).toBeLessThan(cardHeight - 120);
    const strip = page.locator(".lt-mini");
    await expect(strip).toHaveCSS("opacity", "1");
    await expect(strip.locator(".lt-mini-big")).toHaveText("5 min");
    await expect(strip.locator(".lt-mini-side")).toHaveText(/^Arrives by /);
    await expect(strip.locator(".lt-mini-sub")).toHaveText("Arun is on the way · 1.6 km away");
    await expect(strip.getByRole("link", { name: "Call Arun" })).toHaveAttribute("href", "tel:9876500000");
    await expect(page.locator(".lt-peek")).toHaveCSS("opacity", "0");
    expect((await page.locator(".lt-mapwrap").boundingBox())!.height).toBeGreaterThan(mapBefore + 120);
    await shot(page, "map-view");

    // A tap on the strip brings the card back.
    await strip.getByRole("button", { name: "Show the full card" }).click();
    await expect(sheet(page)).toHaveAttribute("data-size", "half");
    expect(await showing(page)).toBe(cardHeight);
    await expect(page.locator(".lt-peek")).toHaveCSS("opacity", "1");

    // Dragged up: details, stopping under Back and SOS.
    await dragHandle(page, -260);
    await expect(sheet(page)).toHaveAttribute("data-size", "expanded");
    const openHeight = await showing(page);
    expect(openHeight).toBeGreaterThan(cardHeight + 150);
    const sos = (await page.getByRole("button", { name: "Open safety and help" }).boundingBox())!;
    expect(screen - openHeight).toBeGreaterThanOrEqual(Math.round(sos.y + sos.height));
    await expect(page.getByTestId("tracking-bill")).toBeVisible();

    // The handle steps back down, and a small nudge does not change the size.
    await page.locator(".lt-grab").click();
    await expect(sheet(page)).toHaveAttribute("data-size", "half");
    expect(await showing(page)).toBe(cardHeight);
    await dragHandle(page, 12);
    await expect(sheet(page)).toHaveAttribute("data-size", "half");
    expect(await showing(page)).toBe(cardHeight);
    expect(seen.errors).toEqual([]);
  });

  test("keeps Pay in the strip when payment is due", async ({ page }) => {
    await openTracking(page, request({ status: "payment_pending" }));
    await expect(page.getByTestId("tracking-big")).toHaveText("₹112.00");
    await showing(page);
    await dragHandle(page, 320);
    await expect(sheet(page)).toHaveAttribute("data-size", "collapsed");

    const strip = page.locator(".lt-mini");
    await expect(strip.locator(".lt-mini-big")).toHaveText("₹112.00");
    await expect(strip.locator(".lt-mini-side")).toHaveText("to pay");
    await shot(page, "map-view-pay");
    await strip.getByRole("button", { name: "Pay" }).click();
    await expect(page.getByRole("dialog", { name: "Review and pay" })).toBeVisible();
  });

  test("fits the payment card on a small phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await openTracking(page, request({ status: "payment_pending" }));
    await showing(page);
    for (const name of [/^Pay ₹112\.00 online$/, "Pay cash to Arun"]) {
      const box = (await page.getByRole("button", { name }).boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(640);
    }
    expect(await noSideScroll(page)).toBe(true);
    await shot(page, "small-phone-pay");
  });
});

test.describe("cancelling", () => {
  test("is on the card while a technician is being found", async ({ page }) => {
    const { seen } = await openTracking(page, request({ status: "pending", technician: null }));
    await expect(page.getByTestId("tracking-big")).toHaveText("Finding a locksmith nearby");
    await expect(page.getByTestId(isPhone() ? "tracking-trip" : "tracking-details")).toContainText("Bharathi Nagar, Ward 41, North Zone, Coimbatore 641001");
    await shot(page, "searching");

    await card(page).getByRole("button", { name: "Cancel request" }).click();
    const dialog = page.getByRole("dialog", { name: "Cancel this request?" });
    await expect(dialog).toContainText("We are still finding a technician for you.");
    const confirm = dialog.getByRole("button", { name: "Cancel request" });
    await expect(confirm).toBeDisabled();
    await shot(page, "cancel-dialog");

    // Keeping the request is the easy way out.
    await dialog.getByRole("button", { name: "Keep my request" }).click();
    await expect(dialog).toBeHidden();
    expect(seen.cancels).toEqual([]);

    await card(page).getByRole("button", { name: "Cancel request" }).click();
    await dialog.getByRole("button", { name: "Taking too long" }).click();
    await expect(dialog.getByRole("button", { name: "Taking too long" })).toHaveAttribute("aria-pressed", "true");
    await confirm.click();

    await expect(page.getByTestId("tracking-big")).toHaveText("Request cancelled");
    expect(seen.cancels).toEqual([{ reason: "Taking too long" }]);
    await expect(cancelButton(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Back to home" }).last()).toBeVisible();
    await shot(page, "cancelled");
    expect(seen.errors).toEqual([]);
  });

  test("is in the details after a technician accepts, until they set off", async ({ page }) => {
    const { seen } = await openTracking(page, request({ status: "accepted" }));
    await expect(card(page).locator(".lt-say")).toHaveText("Arun accepted your request");
    await expect(card(page).getByRole("button", { name: "Cancel request" })).toHaveCount(0);

    await openDetails(page);
    await page.getByTestId("tracking-details").getByRole("button", { name: "Cancel request" }).click();
    const dialog = page.getByRole("dialog", { name: "Cancel this request?" });
    await expect(dialog).toContainText("Arun has accepted and is getting ready. You can cancel until they set off.");

    // "Another reason" needs the reason itself.
    await dialog.getByRole("button", { name: "Another reason" }).click();
    const confirm = dialog.getByRole("button", { name: "Cancel request" });
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel("Tell us why").fill("  My friend is bringing a spare key  ");
    await confirm.click();

    await expect(page.getByTestId("tracking-big")).toHaveText("Request cancelled");
    expect(seen.cancels).toEqual([{ reason: "My friend is bringing a spare key" }]);
  });

  for (const [status, towing] of [["en-route", false], ["arrived", false], ["in-progress", false], ["en_route_pickup", true], ["enroute_drop", true]] as const) {
    test(`is closed once the request is ${status}`, async ({ page }) => {
      const { seen } = await openTracking(page, request(towing
        ? { status, isTowing: true, service_type: "towing", vehicle_type: "car", vehicle_model: "Maruti Suzuki Swift", drop_address: "Ganapathy workshop, Sathy Road", drop_latitude: DROP_SPOT.lat, drop_longitude: DROP_SPOT.lng, route_distance_km: 4.2 }
        : { status }));
      await expect(cancelButton(page)).toHaveCount(0);

      await openDetails(page);
      await expect(cancelButton(page)).toHaveCount(0);
      await expect(page.getByTestId("tracking-cancel-closed")).toHaveText("Cancelling closed when your technician set off. If something is wrong, contact support.");
      await expect(page.getByTestId("tracking-details").getByRole("link", { name: "Contact ResQNow support" })).toHaveAttribute("href", "/contact");
      expect(seen.cancels).toEqual([]);
    });
  }

  test("is refused when the technician sets off just before the tap", async ({ page }) => {
    const world = await openTracking(page, request({ status: "accepted" }));
    await openDetails(page);
    await page.getByTestId("tracking-details").getByRole("button", { name: "Cancel request" }).click();
    const dialog = page.getByRole("dialog", { name: "Cancel this request?" });
    await dialog.getByRole("button", { name: "Found other help" }).click();

    world.state.cancelAnswer = "late";
    await dialog.getByRole("button", { name: "Cancel request" }).click();

    await expect(page.getByText("This request can no longer be cancelled. Cancelling closes once your technician is on the way.")).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(card(page).locator(".lt-say")).toHaveText("Arun is on the way");
    await expect(cancelButton(page)).toHaveCount(0);
    expect(world.seen.cancels).toEqual([{ reason: "Found other help" }]);
  });

  test("closes the question when the technician sets off while it is open", async ({ page }) => {
    const world = await openTracking(page, request({ status: "accepted" }));
    await openDetails(page);
    await page.getByTestId("tracking-details").getByRole("button", { name: "Cancel request" }).click();
    const dialog = page.getByRole("dialog", { name: "Cancel this request?" });
    await expect(dialog).toBeVisible();

    world.state.request = { ...world.state.request, status: "en-route" };
    world.socket.send("job:status_update", { requestId: "5502", status: "en-route" });

    await expect(dialog).toBeHidden();
    await expect(card(page).locator(".lt-say")).toHaveText("Arun is on the way");
    await expect(cancelButton(page)).toHaveCount(0);
    expect(world.seen.cancels).toEqual([]);
  });
});

test.describe("after the work", () => {
  test("asks for payment online or in cash", async ({ page }) => {
    const { seen } = await openTracking(page, request({ status: "payment_pending" }));
    await expect(card(page).locator(".lt-say")).toHaveText("Work finished");
    await expect(page.getByTestId("tracking-big")).toHaveText("₹112.00");
    await expect(card(page).locator(".lt-side")).toHaveText("to pay");
    await expect(card(page).locator(".lt-sub")).toHaveText("Pay online, or give cash to Arun.");
    await expect(cancelButton(page)).toHaveCount(0);
    await shot(page, "pay");

    const pay = page.getByTestId("tracking-pay");
    await pay.getByRole("button", { name: "Pay ₹112.00 online" }).click();
    const online = page.getByRole("dialog", { name: "Review and pay" });
    await expect(online).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(online).toBeHidden();

    await pay.getByRole("button", { name: "Pay cash to Arun" }).click();
    await expect(page.getByRole("dialog", { name: "Pay Arun in cash" })).toBeVisible();
    expect(seen.quotes).toBeGreaterThan(0);
    expect(seen.errors).toEqual([]);
  });

  test.describe("the bill", () => {
    const bill = (page: Page) => page.getByTestId("payment-bill");
    const line = (page: Page, label: string) => page.getByTestId("payment-rows").locator("div", { hasText: label });

    test("shows the online fee on its own line and opens Razorpay for that amount", async ({ page }) => {
      await page.addInitScript(() => {
        (window as any).Razorpay = function (options: any) { (window as any).__razorpay = options; this.open = () => { (window as any).__opened = true; }; };
      });
      const { seen } = await openTracking(page, request({ status: "payment_pending" }));
      await page.getByRole("button", { name: "Pay ₹112.00 online" }).click();
      await expect(page.getByTestId("payment-job")).toContainText("Arun Kumar · Tata Yodha");
      await expect(page.getByTestId("payment-job")).toContainText("Price locked");
      await expect(line(page, "Technician charge")).toContainText("₹100.00");
      await expect(line(page, "Platform fee")).toContainText("₹10.00");
      await expect(line(page, "Online payment fee")).toContainText("₹2.00");
      await expect(line(page, "To pay")).toContainText("₹112.00");
      await expect(page.getByTestId("payment-total")).toContainText("₹112.00");
      // Every icon is a drawn glyph: a name missing from the app's icon font would be as wide as its letters.
      for (const width of await bill(page).locator(".rq-symbol").evaluateAll((icons) => icons.map((icon) => icon.getBoundingClientRect().width / parseFloat(getComputedStyle(icon).fontSize)))) {
        expect(width).toBeLessThan(1.2);
      }
      await shot(page, "bill-online");
      await bill(page).getByRole("button", { name: "Pay securely" }).click();
      await expect.poll(() => page.evaluate(() => (window as any).__opened)).toBe(true);
      expect(await page.evaluate(() => (window as any).__razorpay.amount)).toBe(11200);
      await expect(bill(page)).toBeHidden();
      expect(seen.orders).toEqual([{ requestId: 5502 }]);
      expect(seen.errors).toEqual([]);
    });

    test("takes a cash choice once and says the technician confirms it", async ({ page }) => {
      const { seen, state } = await openTracking(page, request({ status: "payment_pending" }));
      await page.getByRole("button", { name: "Pay cash to Arun" }).click();
      await expect(line(page, "To pay")).toContainText("₹110.00");
      await expect(bill(page)).not.toContainText("Online payment fee");
      await expect(bill(page)).toContainText("Hand ₹110.00 to Arun. The payment is complete once Arun confirms getting it.");
      await shot(page, "bill-cash");

      let answer = () => {};
      state.cashGate = new Promise<void>((resolve) => { answer = resolve; });
      await bill(page).getByRole("button", { name: "Pay cash to Arun" }).click();
      await expect(bill(page).getByRole("button", { name: "Please wait…" })).toBeDisabled();
      await expect(bill(page).getByRole("button", { name: "Close bill" })).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(bill(page)).toBeVisible();
      await shot(page, "bill-waiting");
      answer();
      await expect(page.getByText("Cash selected. Your technician must confirm receipt.")).toBeVisible();
      await expect(bill(page)).toBeHidden();
      // The card says what is left to do, and still does after a reload.
      for (const reload of [false, true]) {
        if (reload) await page.reload();
        await expect(page.getByTestId("tracking-big")).toHaveText("Give Arun ₹110.00");
        await expect(page.getByTestId("tracking-card")).toContainText("Waiting for Arun to confirm the cash.");
        await expect(page.getByTestId("tracking-request")).toContainText("₹110");
        await expect(page.getByRole("button", { name: "Pay online instead" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Pay cash to Arun" })).toHaveCount(0);
      }
      await expect(page.getByTestId("app-splash")).toHaveCount(0);
      expect(await noSideScroll(page)).toBe(true);
      await shot(page, "after-cash");
      expect(seen.cash).toEqual([{ requestId: 5502 }]);
      expect(seen.errors).toEqual([]);
    });

    test("moves on to the rating when the technician confirms the cash", async ({ page }) => {
      const { state, socket } = await openTracking(page, request({ status: "payment_pending" }));
      await page.getByRole("button", { name: "Pay cash to Arun" }).click();
      await bill(page).getByRole("button", { name: "Pay cash to Arun" }).click();
      await expect(page.getByTestId("tracking-big")).toHaveText("Give Arun ₹110.00");
      state.request = { ...state.request, status: "completed", payment_status: "paid", final_price: 110 };
      socket.send("job:status_update", { requestId: 5502, status: "completed" });
      await expect(page.getByTestId("tracking-big")).toHaveText("How was Arun?");
    });

    test("lets the customer change from cash to online, and back out of it", async ({ page }) => {
      await page.addInitScript(() => {
        (window as any).Razorpay = function (options: any) { (window as any).__razorpay = options; this.open = () => {}; };
      });
      const { seen } = await openTracking(page, request({ status: "payment_pending" }));
      await page.getByRole("button", { name: "Pay cash to Arun" }).click();
      await bill(page).getByRole("button", { name: "Pay cash to Arun" }).click();
      await page.getByRole("button", { name: "Pay online instead" }).click();
      await expect(line(page, "To pay")).toContainText("₹112.00");

      // Only looking changes nothing: the cash choice stands.
      await bill(page).getByRole("button", { name: "Close bill" }).click();
      await expect(page.getByTestId("tracking-big")).toHaveText("Give Arun ₹110.00");
      await expect(page.getByTestId("tracking-request")).toContainText("₹110");
      expect(seen.orders).toEqual([]);

      // Leaving Razorpay unpaid: the server has dropped the cash choice, so both ways are offered again.
      await page.getByRole("button", { name: "Pay online instead" }).click();
      await bill(page).getByRole("button", { name: "Pay securely" }).click();
      await expect.poll(() => page.evaluate(() => Boolean((window as any).__razorpay))).toBe(true);
      await page.evaluate(() => (window as any).__razorpay.modal.ondismiss());
      await expect(page.getByRole("button", { name: "Pay ₹112.00 online" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Pay cash to Arun" })).toBeVisible();
      expect(seen.errors).toEqual([]);
    });

    test("uses the offered coupon in two taps, pays with it, and takes it off again", async ({ page }) => {
      const world = await openTracking(page, request({ status: "payment_pending" }));
      world.state.coupon = { left: 2 };
      await page.getByRole("button", { name: "Pay cash to Arun" }).click();
      await bill(page).getByRole("button", { name: /Apply a coupon.*RESQ10 · 10% off the platform fee · 2 uses left/ }).click();
      await shot(page, "bill-coupon-open");
      await bill(page).getByRole("button", { name: "Use RESQ10" }).click();
      await expect(bill(page)).toContainText("You save ₹1.00 on this bill");
      await expect(line(page, "Coupon RESQ10")).toContainText("−₹1.00");
      await expect(line(page, "To pay")).toContainText("₹109.00");
      await shot(page, "bill-coupon-applied");

      await bill(page).getByRole("button", { name: "Remove coupon RESQ10" }).click();
      await expect(line(page, "To pay")).toContainText("₹110.00");
      await bill(page).getByRole("button", { name: /Apply a coupon/ }).click();
      await bill(page).getByLabel("Coupon code").fill("resq10");
      await page.keyboard.press("Enter");
      await expect(line(page, "To pay")).toContainText("₹109.00");
      await bill(page).getByRole("button", { name: "Pay cash to Arun" }).click();
      await expect(bill(page)).toBeHidden();
      expect(world.seen.cash).toEqual([{ requestId: 5502, couponCode: "RESQ10" }]);
      await expect(page.getByTestId("tracking-big")).toHaveText("Give Arun ₹109.00");
    });

    test("says plainly why a code is refused and leaves the bill alone", async ({ page }) => {
      const world = await openTracking(page, request({ status: "payment_pending" }));
      world.state.coupon = { left: 0 };
      await page.getByRole("button", { name: "Pay cash to Arun" }).click();
      // A coupon with no uses left is not offered.
      await bill(page).getByRole("button", { name: /Apply a coupon.*Have a code/ }).click();
      await expect(bill(page).getByRole("button", { name: "Use RESQ10" })).toHaveCount(0);
      const code = bill(page).getByLabel("Coupon code");
      await code.fill("hello");
      await bill(page).getByRole("button", { name: "Apply coupon" }).click();
      await expect(bill(page).getByRole("alert")).toHaveText("HELLO is not a valid code. Check it and try again.");
      await code.fill("resq10");
      await expect(bill(page).getByRole("alert")).toHaveCount(0);
      await bill(page).getByRole("button", { name: "Apply coupon" }).click();
      await expect(bill(page).getByRole("alert")).toHaveText("RESQ10 is only for your first 2 services, so it can’t be used on this bill.");
      await expect(line(page, "To pay")).toContainText("₹110.00");
      await expect(bill(page).getByRole("button", { name: "Pay cash to Arun" })).toBeEnabled();
      await shot(page, "bill-coupon-refused");
    });

    test("never shows one way of paying with the other's total", async ({ page }) => {
      const { state } = await openTracking(page, request({ status: "payment_pending" }));
      await expect(page.getByTestId("tracking-big")).toHaveText("₹112.00");
      let answer = () => {};
      state.quoteGate.cash = new Promise<void>((resolve) => { answer = resolve; });
      await page.getByRole("button", { name: "Pay cash to Arun" }).click();
      await expect(page.getByTestId("payment-total")).toContainText("…");
      await expect(bill(page).getByRole("button", { name: "Pay cash to Arun" })).toBeDisabled();

      // Closed before the cash amounts arrive: the card goes back to the online price, and the late answer changes nothing.
      await bill(page).getByRole("button", { name: "Close bill" }).click();
      await expect(page.getByRole("button", { name: "Pay ₹112.00 online" })).toBeVisible();
      const late = page.waitForResponse((response) => response.url().endsWith("/api/payments/quote"));
      answer();
      await late;
      await page.getByRole("button", { name: "Pay ₹112.00 online" }).click();
      await expect(line(page, "To pay")).toContainText("₹112.00");
    });

    test("fits a small phone with the button always in reach", async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 560 });
      const world = await openTracking(page, request({ status: "payment_pending" }));
      world.state.coupon = { left: 2 };
      await page.getByRole("button", { name: /^Pay ₹112\.00 online$/ }).click();
      await expect(bill(page).getByRole("button", { name: /Apply a coupon/ })).toBeVisible();
      for (const name of ["Pay securely", "Close bill"]) {
        const box = (await bill(page).getByRole("button", { name }).boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(560);
        expect(box.x + box.width).toBeLessThanOrEqual(360);
      }
      expect(await bill(page).evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
      expect(await noSideScroll(page)).toBe(true);
      await shot(page, "small-phone-bill");
    });
  });

  test("asks for a rating once paid, and goes home", async ({ page }) => {
    const { seen } = await openTracking(page, request({ status: "paid", payment_status: "completed" }));
    await expect(page.getByTestId("tracking-big")).toHaveText("How was Arun?");
    await expect(card(page).locator(".lt-say")).toHaveText("Payment received · ₹110.00");
    // This screen needs an answer: it stays one size and has nothing to drag.
    await expect(page.locator("button.lt-grab")).toHaveCount(0);
    await expect(page.locator(".lt-mini")).toHaveCount(0);
    await expect(page.getByTestId("tracking-details")).toHaveCount(0);
    await shot(page, "rate");

    const rating = page.getByTestId("tracking-rating");
    await rating.getByRole("button", { name: "Send rating" }).click();
    await expect(page.getByText("Please rate the service quality")).toBeVisible();
    await expect(page).toHaveURL(/request-service-tracking\/5502$/);

    await rating.getByRole("button", { name: "4 stars" }).click();
    await expect(rating.getByRole("button", { name: "4 stars" })).toHaveAttribute("aria-pressed", "true");
    await expect(rating.getByRole("button", { name: "5 stars" })).toHaveAttribute("aria-pressed", "false");
    await rating.getByLabel("Anything to add? (optional)").fill("Quick and careful");
    await rating.getByRole("button", { name: "Send rating" }).click();
    await expect(page.getByText("Thank you for your feedback")).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    expect(seen.reviews).toHaveLength(1);
    expect(seen.reviews[0]).toMatchObject({ rating: 4, comment: "Quick and careful" });
  });
});

test.describe("the map", () => {
  /** The frames drawn around two points: [[west, south], [east, north]], as the real map was asked for them. */
  const frames = framedBounds;
  // Arun starts at 11.0268, 76.9458 and the customer is at 11.0168, 76.9558.
  const BOTH_ENDS = [[76.9458, CUSTOMER_SPOT.lat], [CUSTOMER_SPOT.lng, 11.0268]];
  const assignTechnician = (world: Awaited<ReturnType<typeof openTracking>>) => {
    world.state.request = request({ status: "accepted" });
    world.socket.send("job:status_update", { requestId: "5502", status: "accepted" });
  };

  test("frames the technician and the customer together as the page opens", async ({ page }) => {
    await openTracking(page);
    await expect.poll(async () => (await frames(page)).at(-1)).toEqual(BOTH_ENDS);
  });

  test("frames both when a technician is assigned after the page was opened", async ({ page }) => {
    const world = await openTracking(page, request({ status: "pending", technician: null }));
    // Still searching: the map is centred on the customer alone.
    await expect.poll(async () => (await centredMoves(page)).at(-1)?.center).toEqual([CUSTOMER_SPOT.lng, CUSTOMER_SPOT.lat]);
    expect(await frames(page)).toEqual([]);

    assignTechnician(world);

    await expect(technicianMarker(page)).toBeVisible();
    await expect.poll(async () => (await frames(page)).at(-1)).toEqual(BOTH_ENDS);
    // Once is enough: the technician moving does not draw the frame again.
    const drawn = (await frames(page)).length;
    world.socket.send("tracking:location:v1", fix());
    await expect(technicianMarker(page).locator(".tracking-tech-marker__eta")).toHaveText("5 min");
    expect((await frames(page)).length).toBe(drawn);
  });

  test("glides the technician between positions and turns the pointer the way they travel", async ({ page }) => {
    const { socket, seen } = await openTracking(page);
    // Where the technician's pin points on the map; its map point is 18px below the middle of its box.
    const pin = (ms = 0) => pinTrack(page, '[data-tracking-marker="technician"]', { ms, drop: 18 });
    const lngNow = async () => (await pin()).points.at(-1)?.lng ?? NaN;
    await expect(technicianMarker(page)).toBeVisible();
    socket.send("tracking:location:v1", fix({ sequenceId: 30 }));
    // The same tolerances this test always had, in map degrees: the old stand-in map drew 6,000
    // pixels to a degree, so one of its pixels is 1/6000 of a degree (about 18 m).
    const step = 1 / 6000;
    // Wait for the pin to come to rest on that position. The map draws pins on whole pixels, so one
    // that is exactly right can measure up to half a pixel away.
    await expect.poll(async () => {
      const { points, degreesPerPixel } = await pin();
      return Math.abs((points.at(-1)?.lng ?? NaN) - 76.9481) / degreesPerPixel;
    }, { intervals: [100] }).toBeLessThan(0.6);
    const from = await lngNow();

    // 300 metres due east: 0.0027 degrees.
    socket.send("tracking:location:v1", fix({ lng: 76.9481 + 0.0027, sequenceId: 31, heading: 90, speed: 12 }));
    const seenAt = (await pin(2200)).points.map((point) => point.lng);

    const to = 76.9481 + 0.0027;
    expect(Math.abs(seenAt.at(-1)! - to) / step).toBeLessThan(1);
    // Not one jump: the pin was drawn at several places on the way.
    const onTheWay = new Set(seenAt.filter((x) => x > from + step / 2 && x < to - step / 2).map((x) => (x / step).toFixed(1)));
    expect(onTheWay.size).toBeGreaterThanOrEqual(4);
    // Never backwards, and never past where the technician really is.
    expect(seenAt.every((x, index) => index === 0 || x >= seenAt[index - 1] - step / 20)).toBe(true);
    expect(Math.max(...seenAt)).toBeLessThan(to + step);

    await expect(technicianMarker(page)).toHaveClass(/has-heading/);
    const pointsTo = await technicianMarker(page).locator(".tracking-tech-marker__vehicle").evaluate((el) => {
      const [a, b] = getComputedStyle(el).transform.replace("matrix(", "").replace(")", "").split(",").map(Number);
      return Math.round((Math.atan2(b, a) * 180) / Math.PI);
    });
    expect(pointsTo).toBeGreaterThanOrEqual(80);
    expect(pointsTo).toBeLessThanOrEqual(100);
    expect(seen.errors).toEqual([]);
  });

  test.describe("on a phone", () => {
    test.beforeEach(() => { test.skip(!isPhone(), "The map beside the card on a wide screen is not moved by the card."); });

    test("leaves the map where the customer put it, until they tap Recentre", async ({ page }) => {
      const world = await openTracking(page, request({ status: "pending", technician: null }));
      await showing(page);
      // The customer touches the map: the card makes room and the map is theirs.
      await page.mouse.click(40, 200);
      await expect(sheet(page)).toHaveAttribute("data-size", "collapsed");

      assignTechnician(world);
      await expect(technicianMarker(page)).toBeVisible();
      await page.waitForTimeout(1000);
      expect(await frames(page)).toEqual([]);
      expect(await followMoves(page)).toEqual([]);

      await page.locator(".lt-mini").getByRole("button", { name: "Show the full card" }).click();
      await expect(sheet(page)).toHaveAttribute("data-size", "half");
      await showing(page);
      expect(await frames(page)).toEqual([]);

      await page.getByTestId("live-tracking-recenter").click();
      await expect.poll(async () => (await frames(page)).at(-1)).toEqual(BOTH_ENDS);
    });

    test("Recentre takes the tap even when the technician is right under it", async ({ page }) => {
      const { socket, seen } = await openTracking(page);
      await expect(technicianMarker(page)).toBeVisible();
      await showing(page);
      // The customer touches the map, so it stays where it is from here on.
      await page.mouse.click(40, 200);
      await expect(sheet(page)).toHaveAttribute("data-size", "collapsed");
      await showing(page);

      // The technician drives to the very spot the button is drawn on.
      const button = page.getByTestId("live-tracking-recenter");
      const box = (await button.boundingBox())!;
      const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      const spot = await page.evaluate(({ x, y }) => {
        type TestMap = { getContainer(): HTMLElement; unproject(point: [number, number]): { lng: number; lat: number } };
        const map = (window as unknown as { __testMaps: TestMap[] }).__testMaps.find((one) => one.getContainer().querySelector('[data-tracking-marker="technician"]'))!;
        const frame = map.getContainer().getBoundingClientRect();
        // The place a pin points at is 18px below the middle of its picture.
        const at = map.unproject([x - frame.left, y + 18 - frame.top]);
        return { lng: at.lng, lat: at.lat };
      }, middle);
      socket.send("tracking:location:v1", fix({ ...spot, sequenceId: 50 }));
      await expect.poll(async () => {
        // The picture is drawn again as it moves, so for an instant there may be none to measure.
        const pin = await technicianMarker(page).boundingBox();
        return pin === null ? Infinity : Math.hypot(pin.x + pin.width / 2 - middle.x, pin.y + pin.height / 2 - middle.y);
      }).toBeLessThan(20);
      await shot(page, "recentre-under-technician");

      const moves = (await followMoves(page)).length + (await frames(page)).length;
      await button.click({ timeout: 5_000 });
      await expect.poll(async () => (await followMoves(page)).length + (await frames(page)).length).toBeGreaterThan(moves);
      expect(seen.errors).toEqual([]);
    });

    test("follows the technician in map view, stops when the customer touches the map, and resumes on Recentre", async ({ page }) => {
      const { socket, seen } = await openTracking(page);
      let step = 0;
      /** The technician moves about 130 metres east. */
      const drive = async () => {
        step += 1;
        const lng = 76.9481 + step * 0.0012;
        socket.send("tracking:location:v1", fix({ lng, sequenceId: 40 + step, heading: 90, speed: 12 }));
        await page.waitForTimeout(1500);
        return lng;
      };
      await drive();
      await showing(page);
      expect(await followMoves(page)).toEqual([]);

      // The card is dragged down to the strip: the map now keeps the technician in the middle.
      await dragHandle(page, 150);
      await expect(sheet(page)).toHaveAttribute("data-size", "collapsed");
      await expect.poll(async () => (await followMoves(page)).length).toBeGreaterThan(0);
      const second = await drive();
      const third = await drive();
      const followed = await followMoves(page);
      expect(followed.at(-1)!.zoom).toBe(15);
      expect(Math.abs(followed.at(-1)!.center[0] - third)).toBeLessThan(0.0002);
      expect(followed.some((move) => Math.abs(move.center[0] - second) < 0.0006)).toBe(true);

      // The customer touches the map: following stops, and the map is not pulled anywhere else.
      const framesBefore = (await frames(page)).length;
      await page.mouse.click(40, 200);
      const movesAtTouch = (await followMoves(page)).length;
      await drive();
      await drive();
      expect((await followMoves(page)).length).toBe(movesAtTouch);
      expect((await frames(page)).length).toBe(framesBefore);
      await expect(sheet(page)).toHaveAttribute("data-size", "collapsed");

      // Recentre hands the map back: it follows the technician again.
      await page.getByTestId("live-tracking-recenter").click();
      await expect.poll(async () => (await followMoves(page)).length).toBeGreaterThan(movesAtTouch);
      const resumed = await drive();
      await expect.poll(async () => Math.abs((await followMoves(page)).at(-1)!.center[0] - resumed)).toBeLessThan(0.0002);
      expect(seen.errors).toEqual([]);
    });
  });
});

test("towing shows the pickup, the drop and the tow's own steps", async ({ page }) => {
  const { socket } = await openTracking(page, request({
    status: "enroute_drop", isTowing: true, service_type: "towing", vehicle_type: "car", vehicle_model: "Maruti Suzuki Swift",
    address: "21, Race Course Road, Coimbatore", drop_address: "Ganapathy workshop, Sathy Road",
    drop_latitude: DROP_SPOT.lat, drop_longitude: DROP_SPOT.lng, route_distance_km: 4.2,
    amount: 820, baseAmount: 820, platformFee: 82, finalAmount: 902,
    technician: { id: 7, name: "Selvam R", phone: "9876511111", rating: 4.9, completedJobs: 212, avatar_url: null, location: { lat: 11.03, lng: 76.975 } },
  }));
  await expect(card(page).locator(".lt-say")).toHaveText("Towing to the drop point");

  const toDrop = fix({ eta: { ...fix().eta, etaSeconds: 360, distanceMeters: 1700, destinationLat: DROP_SPOT.lat, destinationLng: DROP_SPOT.lng } });
  await expect.poll(async () => { socket.send("tracking:location:v1", toDrop); return page.getByTestId("tracking-big").textContent(); }).toBe("6 min");
  await expect(card(page).locator(".lt-sub")).toHaveText("1.7 km away · Ganapathy workshop, Sathy Road");
  await expect(card(page).getByRole("list", { name: "Progress" }).getByRole("listitem")).toHaveText(["Found", "To pickup", "Towing", "Done"]);
  await expect(page.getByTestId("tracking-request")).toContainText("₹902");
  await expect(technicianMarker(page).locator(".tracking-tech-marker__badge .rq-symbol")).toHaveText("auto_towing");
  await expect(technicianMarker(page).locator(".tracking-tech-marker__eta")).toHaveText("6 min");
  await expect(placeLabel(page, "customer")).toHaveText("Pickup");
  await expect(placeLabel(page, "drop")).toHaveText("Drop");
  await shot(page, "towing");

  await openDetails(page);
  const details = page.getByTestId("tracking-details");
  await expect(details).toContainText("Towing route");
  await expect(details).toContainText("21, Race Course Road, Coimbatore");
  await expect(details).toContainText("Drop · 4.2 km");
  await expect(details).toContainText("Ganapathy workshop, Sathy Road");
  await shot(page, "towing-details");
});

/** What the tracking page asked the Android app's TripUpdatesPlugin to show, oldest first. */
const liveUpdates = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __android: { calls: Array<{ plugin: string; method: string; options: Record<string, unknown> }> } }).__android.calls
      .filter((call) => call.plugin === "TripUpdates" && call.method === "update")
      .map((call) => call.options),
  );
const lastLiveUpdate = async (page: Page) => (await liveUpdates(page)).at(-1);

test.describe("the Android app keeps the request at the top of the phone (Live Update)", () => {
  test("follows the request from accepted to arrived, with the minutes in the chip", async ({ page }) => {
    await openInAndroidApp(page);
    const { state, seen, socket } = await openTracking(page, request({ status: "accepted" }));

    await expect.poll(async () => (await lastLiveUpdate(page))?.title).toBe("Arun accepted your request");
    expect(await lastLiveUpdate(page)).toMatchObject({
      requestId: "5502",
      phase: "accepted",
      chip: "Found",
      progress: 25,
      tracker: "bike",
      technicianName: "Arun Kumar",
      technicianPhone: "9876500000",
      service: "lockout",
      alertTitle: "Arun accepted your request",
      deepLinkPath: "/service-tracking/5502",
    });

    state.request = { ...state.request, status: "en-route" };
    socket.send("job:status_update", { requestId: "5502", status: "en-route" });
    await expect.poll(async () => (await lastLiveUpdate(page))?.phase).toBe("way");

    // The backend's ETA reaches the card, and the same minutes reach the notification.
    await expect.poll(async () => { socket.send("tracking:location:v1", fix()); return (await lastLiveUpdate(page))?.chip; }).toBe("5 min");
    const onTheWay = await lastLiveUpdate(page);
    expect(onTheWay).toMatchObject({ title: "Arun arrives in 5 min", tone: "", tracker: "bike" });
    expect(String(onTheWay?.text)).toMatch(/^Arrives by \d{1,2}:\d{2} [ap]m · 1\.6 km away$/);
    expect(Number(onTheWay?.arrivalAt)).toBeGreaterThan(Date.now());

    // The same position again says nothing new, so nothing more is sent.
    const sent = (await liveUpdates(page)).length;
    socket.send("tracking:location:v1", fix({ sequenceId: 13 }));
    await page.waitForTimeout(600);
    expect((await liveUpdates(page)).length).toBe(sent);

    state.request = { ...state.request, status: "arrived" };
    socket.send("job:status_update", { requestId: "5502", status: "arrived" });
    await expect.poll(async () => (await lastLiveUpdate(page))?.title).toBe("Arun is here");
    expect(await lastLiveUpdate(page)).toMatchObject({ phase: "arrived", chip: "Here", tone: "ok", progress: 50, tracker: "check", alertTitle: "Arun is here" });

    // One update for each change, not one for every render.
    const phases = (await liveUpdates(page)).map((update) => update.phase);
    expect(phases.filter((phase) => phase === "accepted")).toHaveLength(1);
    expect(phases.filter((phase) => phase === "arrived")).toHaveLength(1);
    expect(seen.errors).toEqual([]);
  });

  test("asks for the amount due, and thanks the customer once it is paid", async ({ page }) => {
    await openInAndroidApp(page);
    const { state, seen, socket } = await openTracking(page, request({ status: "payment_pending" }));

    await expect.poll(async () => (await lastLiveUpdate(page))?.phase).toBe("pay");
    const pay = await lastLiveUpdate(page);
    expect(pay).toMatchObject({ tone: "hot", text: "Pay online, or give cash to Arun." });
    expect(String(pay?.title)).toMatch(/^Work done · ₹11\d(\.\d\d)? to pay$/);
    expect(pay?.chip).toBe(pay?.amountLabel);

    state.request = { ...state.request, status: "paid", payment_status: "completed" };
    socket.send("job:status_update", { requestId: "5502", status: "paid" });
    await expect.poll(async () => (await lastLiveUpdate(page))?.title).toBe("Paid · thank you");
    expect(await lastLiveUpdate(page)).toMatchObject({ phase: "rate", text: "How was Arun? One tap is enough.", alertTitle: "" });
    expect(seen.errors).toEqual([]);
  });

  test("leaves a request that was already over alone", async ({ page }) => {
    await openInAndroidApp(page);
    const { seen } = await openTracking(page, request({ status: "paid", payment_status: "completed" }));
    await expect(page.getByTestId("tracking-big")).toHaveText("How was Arun?");
    await page.waitForTimeout(800);
    expect(await liveUpdates(page)).toEqual([]);
    expect(seen.errors).toEqual([]);
  });

  test("the website itself sends nothing to a phone", async ({ page }) => {
    const { seen } = await openTracking(page, request({ status: "accepted" }));
    await expect(card(page).locator(".lt-say")).toHaveText("Arun accepted your request");
    const bridge = await page.evaluate(() => "__android" in window);
    expect(bridge).toBe(false);
    expect(seen.errors).toEqual([]);
  });
});

test("a fleet job shows the driver and the truck, and changes when the owner sends another driver", async ({ page }) => {
  const fleetDriver = (name: string, phone: string, vehicleNumber: string) => ({
    id: 7, name, phone, rating: 4.8, completedJobs: 38, avatar_url: null, location: { lat: null, lng: null },
    fleet: { company: "Sri Murugan Towing", driverAssigned: true, vehicleNumber, vehicleType: "flatbed" },
  });
  const { state, seen, socket } = await openTracking(page, request({ technician: fleetDriver("Selvam R", "+919876500011", "TN 37 TR 1001") }));
  const who = page.getByTestId("tracking-technician");
  await expect(who).toContainText("Selvam R");
  await expect(who).toContainText("TN 37 TR 1001 · Sri Murugan Towing");
  await expect(who).not.toContainText("Verified");
  await expect(who.getByRole("link", { name: "Call Selvam" })).toHaveAttribute("href", "tel:+919876500011");

  state.request = request({ technician: fleetDriver("Kumar S", "+919876500013", "TN 37 TR 1002") });
  await expect.poll(async () => { socket.send("job:driver_changed", { requestId: "5502" }); return who.textContent(); }).toContain("Kumar S");
  await expect(who).toContainText("TN 37 TR 1002 · Sri Murugan Towing");
  expect(seen.errors).toEqual([]);
});
