import { expect, test, type Page } from "@playwright/test";
import { serveTestMap } from "./fixtures/testMap";

import { TECHNICIAN, fakeSocketServer } from "./fixtures/technicianPortal";

// A tow fleet owner sends a driver and a truck on each job; the driver works from a link with no login.
// Every answer below is shaped as resqnowbackend/routes/fleetTrips.js sends it.

const TOKEN = "Tq3x9VbK2mPz7LwR4nYc8HdF6sJa1GeU";
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

type Call = { method: string; path: string; body: unknown; auth: string | null };

const drivers = () => [
  { id: "e1", name: "Selvam R", phone: "+91 98765 00011", status: "active", vehicle: { id: "v1", number: "TN37TR1001", type: "flatbed" }, busyWith: null },
  { id: "e3", name: "Kumar S", phone: "+91 98765 00013", status: "active", vehicle: { id: "v2", number: "TN37TR1002", type: "wheel-lift" }, busyWith: "5603" },
];
const vehicles = () => [
  { id: "v1", number: "TN37TR1001", type: "flatbed", status: "available", busyWith: null },
  { id: "v2", number: "TN37TR1002", type: "wheel-lift", status: "busy", busyWith: "5603" },
];
const job = (overrides: Record<string, unknown>) => ({
  status: "accepted", serviceType: "towing", vehicleType: "car", towing: true, customerName: "Anita", address: "Gandhipuram, Coimbatore",
  pickup: { lat: 11.0168, lng: 76.9558 }, dropAddress: "Peelamedu", acceptedAt: minutesAgo(3), paymentStatus: "pending", paymentMethod: "upi",
  cashPaymentIntent: null, canAssign: true, trip: null, ...overrides,
});

function board(fleetDispatch: boolean) {
  return {
    fleetDispatch, readyUnits: 2, runningJobs: 3, freeUnits: 0, drivers: drivers(), vehicles: vehicles(),
    jobs: [
      job({ id: "5601" }),
      job({
        id: "5603", status: "en_route_pickup", customerName: "Bala",
        trip: { id: "t3", driver: { id: "e3", name: "Kumar S", phone: "+91 98765 00013" }, vehicle: { id: "v2", number: "TN37TR1002", type: "wheel-lift" }, sentAt: minutesAgo(9), openedAt: minutesAgo(8), lastSeenAt: minutesAgo(4), quiet: true, location: { lat: 11.03, lng: 76.97, heading: 90, recordedAt: minutesAgo(4) } },
      }),
      job({ id: "5602", status: "payment_pending", customerName: "Devi", paymentStatus: "paid", canAssign: false, trip: null }),
    ],
  };
}

async function signInOwner(page: Page, { fleet = false } = {}) {
  const calls: Call[] = [];
  const errors: string[] = [];
  const me = { ...TECHNICIAN, service_type: "towing", specialties: ["towing"], fleet_dispatch: fleet };
  const state = { board: board(fleet) };
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((technician) => {
    if (window !== window.top) return;
    localStorage.setItem("resqnow_technician_token", "e2e-technician-token");
    localStorage.setItem("resqnow_technician", JSON.stringify(technician));
    Object.defineProperty(Notification, "permission", { configurable: true, get: () => "granted" });
  }, me);
  await page.route((url) => url.hostname === "api.e2e.test", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const reply = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    let body: unknown = null;
    if (method !== "GET") {
      try { body = request.postDataJSON(); } catch { body = request.postData(); }
      calls.push({ method, path, body, auth: request.headers().authorization ?? null });
    }
    if (path === "/api/technicians/me") return reply(200, me);
    if (path === "/api/technicians/me/active-job" || path === "/api/technician/active-job/7") return reply(200, null);
    if (path === "/api/technicians/me/financials") return reply(200, { total_earnings: 0, pending_dues: 0 });
    if (path === "/api/technicians/me/settings") return reply(200, { navigation: { mobile_bottom_nav_enabled: true } });
    if (path === "/api/technicians/vehicles") return reply(200, []);
    if (path === "/api/technicians/employees") return reply(200, []);
    if (path === "/api/technicians/fleet/board") return reply(200, state.board);
    if (path === "/api/technicians/fleet/mode") {
      const enabled = (body as { enabled?: boolean }).enabled === true;
      me.fleet_dispatch = enabled;
      state.board = { ...state.board, fleetDispatch: enabled };
      return reply(200, { fleetDispatch: enabled, changed: true });
    }
    if (path === "/api/technicians/fleet/jobs/5601/trip" && method === "POST") {
      state.board = {
        ...state.board,
        jobs: state.board.jobs.map((item) => item.id === "5601"
          ? { ...item, trip: { id: "t1", driver: { id: "e1", name: "Selvam R", phone: "+91 98765 00011" }, vehicle: { id: "v1", number: "TN37TR1001", type: "flatbed" }, sentAt: new Date().toISOString(), openedAt: null, lastSeenAt: null, quiet: false, location: null } }
          : item),
      };
      return reply(201, {
        link: `https://www.resqnow.org/d/${TOKEN}`,
        trip: { id: "t1", requestId: "5601" },
        driver: { id: "e1", name: "Selvam R", phone: "+91 98765 00011" },
        vehicle: { id: "v1", number: "TN37TR1001", type: "flatbed" },
      });
    }
    if (path === "/api/service-requests/5602/technician-status") {
      state.board = { ...state.board, jobs: state.board.jobs.filter((item) => item.id !== "5602") };
      return reply(200, { success: true, status: "closed" });
    }
    if (method !== "GET") return reply(200, {});
    return reply(200, []);
  });
  await serveTestMap(page);
  return { calls, errors };
}

/** A picture of the whole page for looking over the design; only taken when a folder is given. */
async function shot(page: Page, name: string) {
  if (!process.env.FLEET_SHOTS_DIR) return;
  await page.screenshot({ path: `${process.env.FLEET_SHOTS_DIR}/${test.info().project.name}-fleet-${name}.png`, fullPage: true, animations: "disabled" });
}

const fitsWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test.describe("fleet owner", () => {
  test("turns on driver jobs, sends a driver and truck with a WhatsApp link, sees a quiet driver, and closes a paid job", async ({ page }) => {
    await fakeSocketServer(page);
    const { calls, errors } = await signInOwner(page);
    await page.goto("/technician/dashboard");

    await page.getByTestId("technician-road-tile").click();
    await expect(page).toHaveURL(/\?view=road$/);
    const road = page.getByTestId("technician-road");
    await expect(road.getByRole("heading", { name: "On the road" })).toBeVisible();

    // Off at first: the switch explains what it does and no jobs are listed.
    const mode = road.getByRole("switch", { name: "My drivers do the jobs" });
    await expect(mode).toHaveAttribute("aria-checked", "false");
    await expect(road.getByText("Drivers need no login.", { exact: false })).toBeVisible();
    await expect(road.getByTestId("fleet-jobs")).toHaveCount(0);
    await mode.click();
    await expect(mode).toHaveAttribute("aria-checked", "true");
    expect(calls).toContainEqual(expect.objectContaining({ method: "PUT", path: "/api/technicians/fleet/mode", body: { enabled: true } }));

    const jobs = road.getByTestId("fleet-job");
    await expect(jobs).toHaveCount(3);
    await expect(road.getByTestId("fleet-map")).toBeVisible();
    await shot(page, "board");

    // A driver whose phone went quiet: the owner sees it and can call them.
    const quiet = jobs.filter({ hasText: "Bala" });
    await expect(quiet).toContainText("Kumar S · TN37TR1002");
    await expect(quiet.getByTestId("fleet-trip-state")).toContainText("No location since");
    await expect(quiet.getByRole("link", { name: "Call Kumar S" })).toHaveAttribute("href", "tel:+919876500013");

    // Send the waiting job: the free driver and their own truck are already chosen; the busy one cannot be picked.
    const waiting = jobs.filter({ hasText: "Anita" });
    await waiting.getByTestId("fleet-send").click();
    const pick = page.getByRole("dialog", { name: "Choose the driver" });
    await expect(pick.getByRole("radio", { name: /Selvam R/ })).toHaveAttribute("aria-checked", "true");
    await expect(pick.getByRole("radio", { name: /Kumar S/ })).toBeDisabled();
    const trucks = pick.getByRole("radiogroup", { name: "Choose the truck" });
    await expect(trucks.getByRole("radio", { name: /TN37TR1001/ })).toHaveAttribute("aria-checked", "true");
    await expect(trucks.getByRole("radio", { name: /TN37TR1002/ })).toBeDisabled();
    await shot(page, "pick");
    await pick.getByRole("button", { name: "Send job to Selvam R" }).click();
    expect(calls).toContainEqual(expect.objectContaining({ method: "POST", path: "/api/technicians/fleet/jobs/5601/trip", body: { driverId: "e1", vehicleId: "v1" } }));

    const sent = page.getByRole("dialog", { name: "Send this link to Selvam R" });
    await expect(sent.getByTestId("fleet-link")).toHaveText(`https://www.resqnow.org/d/${TOKEN}`);
    await shot(page, "sent");
    const whatsapp = sent.getByRole("link", { name: "Send on WhatsApp" });
    const href = await whatsapp.getAttribute("href");
    expect(href).toMatch(/^https:\/\/wa\.me\/919876500011\?text=/);
    expect(decodeURIComponent(String(href).split("?text=")[1])).toContain(`https://www.resqnow.org/d/${TOKEN}`);
    await page.keyboard.press("Escape");
    await expect(sent).toHaveCount(0);
    await expect(waiting.getByTestId("fleet-trip-state")).toContainText("Link sent, not opened yet");

    // A paid job: one tap closes it.
    await jobs.filter({ hasText: "Devi" }).getByTestId("fleet-close").click();
    expect(calls).toContainEqual(expect.objectContaining({ method: "PATCH", path: "/api/service-requests/5602/technician-status", body: { status: "closed" } }));
    await expect(jobs).toHaveCount(2);

    expect(await fitsWidth(page)).toBe(true);
    expect(errors).toEqual([]);
  });

  test("an owner in fleet mode who opens the one-job screen lands on the board", async ({ page }) => {
    await fakeSocketServer(page);
    const { errors } = await signInOwner(page, { fleet: true });
    await page.goto("/technician/active-job/5601");
    await expect(page).toHaveURL(/\/technician\/dashboard\?view=road$/);
    await expect(page.getByTestId("technician-road")).toBeVisible();
    await expect(page.getByTestId("technician-road").getByRole("switch", { name: "My drivers do the jobs" })).toHaveAttribute("aria-checked", "true");
    expect(errors).toEqual([]);
  });
});

const driverView = (overrides: { status?: string; nextStep?: { step: string; status: string } | null; tracking?: boolean; cashToCollect?: number | null; paid?: boolean } = {}) => ({
  trip: { id: "t1", expiresAt: new Date(Date.now() + 6 * 3600_000).toISOString() },
  job: {
    id: "5601", status: overrides.status ?? "en_route_pickup", serviceType: "towing", vehicleType: "car", vehicleModel: "Maruti Swift", towing: true,
    tracking: overrides.tracking ?? true, nextStep: overrides.nextStep === undefined ? { step: "reached", status: "arrived_pickup" } : overrides.nextStep,
    paid: overrides.paid ?? false, cashToCollect: overrides.cashToCollect ?? null,
  },
  customer: { name: "Anita", phone: "+91 98111 11111" },
  pickup: { lat: 11.0168, lng: 76.9558, address: "Gandhipuram, Coimbatore" },
  drop: { lat: 11.03, lng: 76.97, address: "Peelamedu" },
  driver: { name: "Selvam R" },
  vehicle: { number: "TN37TR1001", type: "flatbed" },
  owner: { name: "Sri Murugan Towing", phone: "+91 98765 00000" },
});

async function openDriverLink(page: Page, answer: (state: { view: ReturnType<typeof driverView> }) => { status: number; body: unknown }) {
  const calls: Call[] = [];
  const errors: string[] = [];
  const state = { view: driverView() };
  page.on("pageerror", (error) => errors.push(error.message));
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: 11.0211, longitude: 76.9612, accuracy: 9 });
  await page.route((url) => url.hostname === "api.e2e.test", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const reply = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    let body: unknown = null;
    if (method !== "GET") {
      try { body = request.postDataJSON(); } catch { body = request.postData(); }
    }
    calls.push({ method, path, body, auth: request.headers().authorization ?? null });
    if (path === "/api/public/fleet-trips/current") {
      const result = answer(state);
      return reply(result.status, result.body);
    }
    if (path === "/api/public/fleet-trips/location") return reply(200, { success: true });
    if (path === "/api/public/fleet-trips/step") {
      state.view = driverView({ status: "arrived_pickup", nextStep: { step: "loaded", status: "vehicle_loaded" } });
      return reply(200, state.view);
    }
    return reply(404, {});
  });
  await page.goto(`/d/${TOKEN}`);
  return { calls, errors, state };
}

test.describe("fleet driver link", () => {
  test("the site names the app, so Android opens a driver's link in it without asking", async ({ page }) => {
    const reply = await page.request.get("/.well-known/assetlinks.json");
    expect(reply.status()).toBe(200);
    expect(reply.headers()["content-type"]).toContain("application/json");
    const [entry] = await reply.json();
    expect(entry.target.package_name).toBe("com.resqnow1.app");
  });

  test("shows where to go and whom to call, shares the location, and moves one step at a time, in Tamil too", async ({ page }) => {
    const { calls, errors } = await openDriverLink(page, (state) => ({ status: 200, body: state.view }));
    const trip = page.getByTestId("driver-trip");
    await expect(trip).toHaveAttribute("data-state", "ready");
    await expect(trip.getByRole("heading", { name: "Hello Selvam R" })).toBeVisible();
    await expect(trip).toContainText("Truck TN37TR1001");
    await expect(page.getByTestId("driver-call-customer")).toHaveAttribute("href", "tel:+919811111111");
    await expect(page.getByTestId("driver-navigate")).toHaveAttribute("href", "https://www.google.com/maps/dir/?api=1&destination=11.0168,76.9558&travelmode=driving");
    // No app menus or sign-in on the driver's page.
    await expect(page.getByRole("navigation")).toHaveCount(0);

    // Sharing: a point goes out with the link's secret, never in the address.
    await expect(page.getByTestId("driver-sharing")).toHaveAttribute("data-gps", "on");
    await shot(page, "driver");
    await expect.poll(() => calls.filter((call) => call.path === "/api/public/fleet-trips/location").length).toBeGreaterThan(0);
    const point = calls.find((call) => call.path === "/api/public/fleet-trips/location")!;
    expect(point.auth).toBe(`Bearer ${TOKEN}`);
    expect(point.body).toEqual(expect.objectContaining({ version: 1, lat: 11.0211, lng: 76.9612 }));
    expect(calls.every((call) => !new URL(`https://x${call.path}`).search)).toBe(true);

    // Tamil, then the next step.
    await page.getByRole("button", { name: "Change language" }).click();
    await page.getByRole("radio", { name: /தமிழ்/ }).click();
    const step = page.getByTestId("driver-step");
    await expect(step).toHaveText("வாடிக்கையாளரிடம் வந்துவிட்டேன்");
    await step.click();
    expect(calls).toContainEqual(expect.objectContaining({ method: "POST", path: "/api/public/fleet-trips/step", body: { status: "arrived_pickup" }, auth: `Bearer ${TOKEN}` }));
    await expect(step).toHaveAttribute("data-step", "loaded");
    await expect(step).toHaveText("வாகனம் ஏற்றப்பட்டது");
    await shot(page, "driver-tamil");

    expect(await fitsWidth(page)).toBe(true);
    expect(errors).toEqual([]);
  });

  test("shows the cash to collect and stops sharing once the truck has arrived at the drop", async ({ page }) => {
    const { calls, errors } = await openDriverLink(page, () => ({ status: 200, body: driverView({ status: "payment_pending", tracking: false, nextStep: null, cashToCollect: 1450 }) }));
    await expect(page.getByTestId("driver-cash")).toContainText("Collect ₹1,450 cash");
    await expect(page.getByText("Waiting for payment. Your owner will confirm it.")).toBeVisible();
    await expect(page.getByTestId("driver-sharing")).toHaveCount(0);
    await expect(page.getByTestId("driver-step")).toHaveCount(0);
    await shot(page, "driver-cash");
    await page.waitForTimeout(1500);
    expect(calls.filter((call) => call.path === "/api/public/fleet-trips/location")).toHaveLength(0);
    expect(errors).toEqual([]);
  });

  test("a link that is over or never existed says so plainly", async ({ page }) => {
    await openDriverLink(page, () => ({ status: 409, body: { code: "trip_over", error: "This job is over. Thank you." } }));
    await expect(page.getByTestId("driver-trip")).toHaveAttribute("data-state", "over");
    await expect(page.getByText("This job is over. Thank you.")).toBeVisible();

    await page.unrouteAll({ behavior: "ignoreErrors" });
    await openDriverLink(page, () => ({ status: 401, body: { code: "link_invalid", error: "This link is not valid." } }));
    await expect(page.getByTestId("driver-trip")).toHaveAttribute("data-state", "invalid");
    await expect(page.getByText("This link does not work. Ask your owner to send it again.")).toBeVisible();
  });
});
