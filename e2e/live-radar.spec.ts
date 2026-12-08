import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const fakeMappls = readFileSync(new URL("./fixtures/fakeMapplsSdk.js", import.meta.url), "utf8");
const HOME = { latitude: 11.0168, longitude: 76.9558 };
// 1x1 grey PNG for technician profile photos.
const PHOTO = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN88OBBPQAIFgNRS5mDwQAAAABJRU5ErkJggg==", "base64");

// A one-pixel light grey map picture that the browser can decode, standing in for TomTom's.
const TILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN49+EzAAWhAtKtRH/EAAAAAElFTkSuQmCC", "base64");

const technicians = [
  {
    id: "t1", name: "Arun Kumar", service_type: "towing", specialties: ["towing", "flat_tyre"], vehicle_types: ["car", "bike"],
    distance: 1.4, rating: 4.9, jobs_completed: 212, latitude: 11.02, longitude: 76.95, profile_photo: "/uploads/arun.jpg",
  },
  { id: "t2", name: "Priya Motors", service_type: "battery", distance: 2.6, rating: 4.7, jobs_completed: 88, latitude: 11.03, longitude: 76.94 },
];

const evStations = [
  {
    id: "EVA001", name: "Tata Power EZ Charge", brand: "tatapower", address: "Race Course Road, Coimbatore",
    latitude: 11.0228, longitude: 76.9648, distance: 1200, isOpen: true, openingHours: ["06:00-22:00"],
    chargingTypes: ["AC", "DC"], connectorTypes: ["CCS2", "Type 2"], chargingPower: 60, chargingSlots: 4,
    phone: "9876500000", availability: { status: "unknown" },
    // Each plug with its own power, as the server now sends it.
    connectors: [{ type: "CCS2", current: "DC", kw: 60, count: 2 }, { type: "Type 2", current: "AC", kw: 22, count: 2 }],
  },
  {
    id: "EVA004", name: "Statiq Fast Hub", brand: "statiq", address: "Avinashi Road, Peelamedu", latitude: 11.035, longitude: 76.97,
    distance: 3100, isOpen: false, openingHours: ["08:00-20:00"], chargingTypes: ["DC"], connectorTypes: ["CCS2"], chargingPower: 120,
    connectors: [{ type: "CCS2", current: "DC", kw: 120, count: 1 }], availability: { status: "unknown" },
  },
  { id: "EVA002", name: "Green Plug Point", address: "Avinashi Road", latitude: 11.028, longitude: 76.93, distance: 2300, availability: { status: "unknown" } },
  // Named the way Mappls names chargers, and without map coordinates.
  { id: "EVA003", name: "ChargeZone Electric Vehicle Charging Station", brand: "chargezone", address: "JW Marriott, UB City, Vittal Mallya Road, Bengaluru", latitude: null, longitude: null, distance: 43, availability: { status: "unknown" } },
];

const pumps = [
  { id: "F1", name: "Indian Oil - Sri Balaji Fuels", brand: "indianoil", address: "Trichy Road, Coimbatore", latitude: 11.0301, longitude: 76.9601, distance: 800, isOpen: true, stationTypes: ["petrol"] },
  { id: "F2", name: "Nayara Energy CNG", brand: "nayara", address: "Ukkadam, Coimbatore", latitude: 11.0251, longitude: 76.9411, distance: 1900, stationTypes: ["cng"] },
];

const fuelPrices = {
  available: true,
  location: { area: "Coimbatore", state: "Tamil Nadu", scope: "city" },
  prices: [
    { fuel: "petrol", label: "Petrol", price: 101.94, unit: "L", change: 0.14, effectiveDate: "2026-09-27" },
    { fuel: "diesel", label: "Diesel", price: 93.52, unit: "L", change: -0.06, effectiveDate: "2026-09-27" },
    { fuel: "cng", label: "CNG", price: 86.5, unit: "kg", change: 0, effectiveDate: "2026-09-27" },
  ],
};

// ---------- Trip check ("Will I make it?") answers, shaped as the server sends them ----------
const places = [
  { id: "blr", label: "Bengaluru, Karnataka", name: "Bengaluru", address: "Bengaluru, Karnataka", lat: 12.9716, lng: 77.5946 },
  { id: "pol", label: "Pollachi, Tamil Nadu", name: "Pollachi", address: "Pollachi, Tamil Nadu", lat: 10.6609, lng: 77.0048 },
  { id: "slm", label: "Salem, Tamil Nadu", name: "Salem", address: "Salem, Tamil Nadu", lat: 11.6643, lng: 78.146 },
];
const line = (...points: Array<[number, number]>) => points.flatMap(([lat, lng], i) => {
  const next = points[i + 1];
  if (!next) return [[lat, lng]];
  return Array.from({ length: 10 }, (_, k) => [lat + ((next[0] - lat) * k) / 10, lng + ((next[1] - lng) * k) / 10]);
});
const tripBase = { checkedAt: "2026-12-06T09:00:00.000Z", from: { lat: HOME.latitude, lng: HOME.longitude, label: "Race Course" }, reservePct: 15, chargeToPct: 80 };
const tripWithStops = {
  ...tripBase, status: "stops", to: { lat: 12.9716, lng: 77.5946, label: "Bengaluru" },
  distanceKm: 362.4, driveMinutes: 395, trafficDelayMinutes: 18, chargeMinutes: 53, totalMinutes: 448, arriveAt: "2026-12-06T16:28:00.000Z", arrivePct: 17,
  vehicle: { name: "MG ZS EV", batteryKWh: 50.3, plugs: ["CCS2", "Type 2"], curveUsed: false },
  stops: [
    { id: "tomtom:s1", name: "Statiq Highway Hub", brand: "statiq", address: "NH 544, Erode", phone: "9876511111", lat: 11.34, lng: 77.72, atKm: 96, detourMinutes: 2, plug: { type: "CCS2", current: "DC", kw: 60 }, arrivePct: 22, leavePct: 80, chargeMinutes: 31, live: { available: 1, total: 2 } },
    { id: "tomtom:s2", name: "Tata Power EZ Charge Krishnagiri", brand: "tatapower", lat: 12.52, lng: 78.21, atKm: 270, detourMinutes: 0, plug: { type: "CCS2", current: "DC", kw: 50 }, arrivePct: 18, leavePct: 52, chargeMinutes: 22 },
  ],
  route: line([HOME.latitude, HOME.longitude], [11.34, 77.72], [12.52, 78.21], [12.9716, 77.5946]),
  sources: { route: "TomTom", chargers: "TomTom", specs: "Open EV Data" }, chargersSearched: 6,
  avgSpeedKmh: 72, notes: ["fast_road", "no_curve"],
};
const tripDirect = {
  ...tripBase, status: "direct", to: { lat: 10.6609, lng: 77.0048, label: "Pollachi" },
  distanceKm: 41.8, driveMinutes: 58, trafficDelayMinutes: 0, chargeMinutes: 0, totalMinutes: 58, arriveAt: "2026-12-06T09:58:00.000Z", arrivePct: 54,
  vehicle: { batteryKWh: 30.2, plugs: ["CCS2"], curveUsed: false }, stops: [],
  route: line([HOME.latitude, HOME.longitude], [10.6609, 77.0048]), sources: { route: "TomTom" },
};
const tripShort = {
  ...tripBase, status: "unreachable", to: { lat: 11.6643, lng: 78.146, label: "Salem" },
  distanceKm: 166, driveMinutes: 190, trafficDelayMinutes: 7, chargeMinutes: 0, vehicle: { batteryKWh: 30.2, plugs: ["GB/T"], curveUsed: false }, stops: [],
  runsOutAtKm: 148, reserveAtKm: 131, runsOutAt: { lat: 11.58, lng: 77.98 }, chargersSearched: 3,
  route: line([HOME.latitude, HOME.longitude], [11.58, 77.98], [11.6643, 78.146]), sources: { route: "TomTom", chargers: "TomTom" },
};
const zsEv = { id: "m-zs", name: "MG ZS EV", detail: "suv · 2023", kind: "car", batteryKWh: 50.3, plugs: ["CCS2", "Type 2"], maxDcKW: 76, maxAcKW: 7.4 };

type Reply = { status?: number; body: unknown };
type Overrides = Partial<Record<"ev" | "fuel", (radius: string) => Reply>> & {
  /** Technicians to answer with, instead of the usual two. */
  tech?: unknown[];
  /** The trip check's answer, given what the app sent. */
  trip?: (body: Record<string, unknown>) => Reply;
  models?: (query: string) => Reply;
};
const stations = (list: unknown[]) => ({ source: "mappls", radiusMeters: 5000, stations: list, total: list.length, located: list.length });

async function openRadar(page: Page, path = "/map", overrides: Overrides = {}) {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.route(/\/src\/lib\/mapProvider\/mapplsSdk\.ts(\?.*)?$/, (route) =>
    route.fulfill({ contentType: "application/javascript", body: fakeMappls }));
  await page.route((url) => url.hostname === "api.e2e.test", async (route) => {
    const url = new URL(route.request().url());
    requests.push(`${url.pathname}${url.search}`);
    const radius = url.searchParams.get("radius") ?? "";
    const reply = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname.startsWith("/uploads/")) return route.fulfill({ contentType: "image/png", body: PHOTO });
    // The radar's map pictures, from TomTom through our server.
    if (url.pathname.startsWith("/api/public/map-tiles/")) return route.fulfill({ contentType: "image/png", body: TILE });
    if (url.pathname === "/api/technicians/nearby") return reply(200, overrides.tech ?? technicians);
    if (url.pathname === "/api/public/reverse-geocode") return reply(200, { address: { suburb: "Race Course", road: "Race Course Road", city: "Coimbatore" } });
    if (url.pathname === "/api/public/fuel-prices") return reply(200, fuelPrices);
    if (url.pathname === "/api/public/ev-stations") {
      const custom = overrides.ev?.(radius);
      return reply(custom?.status ?? 200, custom?.body ?? stations(evStations));
    }
    if (url.pathname === "/api/public/ev-trip" && route.request().method() === "POST") {
      const custom = overrides.trip?.(JSON.parse(route.request().postData() || "{}"));
      return custom ? reply(custom.status ?? 200, custom.body) : reply(404, {});
    }
    if (url.pathname === "/api/public/ev-models") {
      const custom = overrides.models?.(url.searchParams.get("q") ?? "");
      return reply(custom?.status ?? 200, custom?.body ?? { models: [] });
    }
    if (url.pathname === "/api/public/location-search") {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      return reply(200, { results: places.filter((p) => p.name.toLowerCase().startsWith(q.slice(0, 3))) });
    }
    if (url.pathname === "/api/public/fuel-stations") {
      const custom = overrides.fuel?.(radius);
      return reply(custom?.status ?? 200, custom?.body ?? stations(pumps));
    }
    return reply(404, {});
  });

  await page.goto(path);
  return { requests, errors };
}

const sheet = (page: Page) => page.locator(".rqr-sheet");
/** A place as a card (phones, at the usual height) or a row in the list (the full list and the side panel). */
const place = (page: Page, name: string) =>
  page.locator(`.rqr-card[aria-label="${name}"], .rqr-row:has(.rqr-row__name:text-is("${name}"))`);
const open = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^(open details for ${name}|open ${name}'s profile)$`, "i") });
/** Where the sheet's handle rests once the spring has stopped moving. */
async function restingHandle(page: Page) {
  const handle = page.locator(".rqr-grab");
  // Cards can be visible behind the opening splash; trial waits for real input readiness without tapping.
  await handle.click({ trial: true });
  let last = -1;
  await expect.poll(async () => {
    const y = Math.round((await handle.boundingBox())?.y ?? -1);
    const still = y === last;
    last = y;
    return still;
  }, { intervals: [150] }).toBe(true);
  const box = (await handle.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
const imageLoaded = (page: Page, selector: string) =>
  expect.poll(() => page.locator(selector).first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

test.describe("Live radar", () => {
  test.use({ geolocation: HOME, permissions: ["geolocation"] });

  test("shows technicians near the customer under one glass header, with no request button", async ({ page, isMobile }) => {
    const { errors } = await openRadar(page);

    const header = page.locator(".rqr-top");
    await expect(header).toContainText("Race Course");
    // On phones the ResQNow logo sits in the radar header; larger screens have it in the site header.
    const logo = header.getByRole("img", { name: "ResQNow" });
    if (isMobile) {
      await expect(logo).toBeVisible();
      await imageLoaded(page, ".rqr-wm");
    } else {
      await expect(logo).toBeHidden();
    }
    await expect(page.getByRole("tab", { name: "Technicians" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tab", { name: "Chargers" })).toHaveAttribute("aria-selected", "false");
    // The header is see-through glass.
    expect(await header.evaluate((el) => getComputedStyle(el).backdropFilter)).toContain("blur");

    await expect(place(page, "Arun Kumar")).toBeVisible();
    await imageLoaded(page, ".rqr-logo--photo img");
    await expect(place(page, "Priya Motors").locator(".rqr-logo")).toHaveText("PM");
    await expect(page.locator(".rqr-pin")).toHaveCount(2);
    if (isMobile) {
      await expect(page.locator(".rqr-sh")).toContainText("2 technicians nearby");
      await expect(place(page, "Arun Kumar")).toContainText("212 jobs");
    }
    await expect(page.getByRole("button", { name: /request|book now/i })).toHaveCount(0);
    await expect(page.getByText(/request service/i)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("the radar is drawn on TomTom's map, through our server, with TomTom credited", async ({ page }) => {
    const browserAsked: string[] = [];
    page.on("request", (request) => browserAsked.push(request.url()));
    const { requests, errors } = await openRadar(page);
    await expect(page.locator('[data-map-provider="tomtom"]')).toBeVisible();
    await expect(page.locator(".rqr-pin")).toHaveCount(2);
    await expect.poll(() => requests.filter((path) => /^\/api\/public\/map-tiles\/\d+\/\d+\/\d+\.png$/.test(path)).length).toBeGreaterThan(0);
    await expect(page.locator(".maplibregl-ctrl-attrib")).toContainText("TomTom", { useInnerText: false });
    // The credit is never hidden under the panel or sheet edge on large screens.
    const attribution = (await page.locator(".maplibregl-ctrl-attrib").boundingBox())!;
    const panel = (await page.locator(".rqr-sheet.is-panel").count()) ? await page.locator(".rqr-sheet.is-panel").boundingBox() : null;
    if (panel) expect(attribution.x).toBeGreaterThanOrEqual(panel.x + panel.width);
    // The key stays on the server: the browser never calls TomTom itself, and no other map loads here.
    expect(browserAsked.filter((url) => /tomtom\.com|key=/i.test(url))).toEqual([]);
    expect(browserAsked.filter((url) => /mapplsSdk|mappls\.com/i.test(url))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("opens a view-only technician profile", async ({ page }) => {
    await openRadar(page);
    await open(page, "Arun Kumar").click();

    const profile = page.getByRole("region", { name: "Arun Kumar profile" });
    await expect(profile).toContainText("Online now");
    await expect(profile).toContainText("Flat Tyre");
    await expect(profile).toContainText("To get help, tap Get help");
    await expect(profile.getByRole("button", { name: /request|book/i })).toHaveCount(0);
    await profile.getByRole("button", { name: "Close" }).click();
    await expect(place(page, "Arun Kumar")).toBeVisible();
  });

  test("Chargers near me: each plug with its power, filters, fastest first, and the charger's page", async ({ page, isMobile }) => {
    const { requests, errors } = await openRadar(page);
    await page.getByRole("tab", { name: "Chargers" }).click();
    await expect(page).toHaveURL(/\?layer=ev$/);
    expect(requests).toContain("/api/public/ev-stations?lat=11.0168&lng=76.9558&radius=5000");

    // Pins show each charger's top power: fast ones filled green, closed ones grey. The one without a position has no pin.
    await expect(page.locator(".rqr-ppin")).toHaveCount(3);
    await expect(page.locator('.rqr-ppin[aria-label="Tata Power EZ Charge"]')).toContainText("60 kW");
    await expect(page.locator('.rqr-ppin[aria-label="Statiq Fast Hub"]')).toHaveClass(/is-closed/);
    await expect(page.locator(".rqr-ppin.is-closed")).toHaveCount(1);

    const tata = place(page, "Tata Power EZ Charge");
    await expect(tata).toContainText("Open till 10 pm");
    await expect(tata).toContainText("CCS2");
    await imageLoaded(page, 'img[src="/images/brands/tatapower.png"]');
    await expect(tata.getByRole("link", { name: /directions to tata power ez charge/i }))
      .toHaveAttribute("href", "https://www.google.com/maps/dir/?api=1&destination=11.0228%2C76.9648");
    if (isMobile) {
      await expect(tata).toContainText("kW DC");
      await expect(page.locator(".rqr-sh")).toContainText("4 chargers within 5 km");
      await expect(page.locator(".rqr-sh")).toContainText("Nearest 1.2 km · 2 fast chargers");
      // Cards never stretch past the screen, however long the name.
      const width = page.viewportSize()!.width;
      for (const box of await page.locator(".rqr-cards .rqr-card").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width))) {
        expect(box).toBeLessThanOrEqual(Math.min(width, 300));
      }
      await page.getByRole("button", { name: "See all" }).click();
      await expect(sheet(page)).toHaveAttribute("data-snap", "full");
    }
    await expect(page.getByRole("heading", { name: "Chargers near me" })).toBeVisible();
    await expect(page.locator(".rqr-row").filter({ hasText: "Tata Power EZ Charge" }).locator(".rqr-ptag").first()).toHaveText("CCS260 kW");

    // Filters narrow the list and the pins together.
    await page.getByRole("button", { name: "Fast · 50 kW+" }).click();
    await expect(page.getByRole("button", { name: "Fast · 50 kW+" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".rqr-row")).toHaveCount(2);
    await expect(page.locator(".rqr-ppin")).toHaveCount(2);
    await expect(page.locator(".rqr-count")).toContainText("2 of 4 chargers");
    await page.getByRole("button", { name: "Open now" }).click();
    await expect(page.locator(".rqr-row")).toHaveCount(1);
    await expect(place(page, "Statiq Fast Hub")).toHaveCount(0);
    await page.getByRole("button", { name: "Open now" }).click();
    await page.getByRole("button", { name: "Fast · 50 kW+" }).click();
    await expect(page.locator(".rqr-row")).toHaveCount(4);

    // Fastest first puts the 120 kW hub on top.
    await page.getByRole("button", { name: "Fastest" }).click();
    await expect(page.locator(".rqr-row__name").first()).toHaveText("Statiq Fast Hub");
    await expect(page.locator(".rqr-row__name").nth(1)).toHaveText("Tata Power EZ Charge");
    await page.getByRole("button", { name: "Nearest" }).click();
    await expect(page.locator(".rqr-row__name").first()).toHaveText("Tata Power EZ Charge");

    await open(page, "Tata Power EZ Charge").click();
    const detail = page.getByRole("region", { name: "Tata Power EZ Charge details" });
    if (isMobile) await expect(sheet(page)).toHaveAttribute("data-snap", "detail");
    await expect(detail).toContainText("Open till 10 pm");
    await expect(detail).toContainText("1.2 km away");
    const plugs = detail.locator(".rqr-plist li");
    await expect(plugs).toHaveCount(2);
    await expect(plugs.first()).toContainText("CCS2");
    await expect(plugs.first()).toContainText("DC · up to 60 kW");
    await expect(plugs.first()).toContainText("2 points");
    await expect(plugs.nth(1)).toContainText("AC · up to 22 kW");
    // Never claims a charger is free when the company doesn't share it.
    await expect(detail).toContainText("Free or busy is not shared");
    await expect(detail).toContainText("6 am – 10 pm");
    await expect(detail.getByRole("link", { name: /call tata power/i })).toHaveAttribute("href", "tel:9876500000");
    const directions = detail.getByRole("link", { name: /directions to tata power ez charge in google maps/i });
    await expect(directions).toHaveAttribute("href", "https://www.google.com/maps/dir/?api=1&destination=11.0228%2C76.9648");
    await expect(directions).toHaveAttribute("target", "_blank");
    await expect(detail.getByRole("link", { name: "Ask for mobile charging" })).toHaveAttribute("href", "/request-service/ev-charging/ev");
    await expect(detail.getByRole("button", { name: "Share Tata Power EZ Charge" })).toBeVisible();
    await detail.getByRole("button", { name: "Close" }).click();
    // Back to where it was opened from.
    await expect(page.getByRole("heading", { name: "Chargers near me" })).toBeVisible();

    // A charger with nothing listed says so instead of guessing.
    await open(page, "Green Plug Point").click();
    const bare = page.getByRole("region", { name: "Green Plug Point details" });
    await expect(bare).toContainText("The plug types and power aren’t listed for this place.");
    await expect(bare).toContainText("Hours not listed");
    await expect(bare.getByRole("link", { name: /^call/i })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("the chosen place shows a name card, and picking another flies the map in to it", async ({ page }) => {
    const { requests } = await openRadar(page);
    await page.getByRole("tab", { name: "Chargers" }).click();

    // The nearest charger is chosen to start with: its pin carries its name and what matters.
    const tag = page.locator(".rqr-ppin.is-sel .rqr-mcard");
    await expect(tag).toContainText("Tata Power EZ Charge");
    await expect(tag).toContainText("Open now");
    await expect(tag).toContainText("CCS2");
    await expect(page.locator(".rqr-mcard")).toHaveCount(1);
    // Until something is picked the map stays out far enough to show the customer and the charger.
    // (The map asks for pictures one level finer than its zoom, so a street-level view, zoom 16, asks for level 17.)
    const closeTiles = () => requests.filter((path) => /^\/api\/public\/map-tiles\/17\//.test(path)).length;
    expect(closeTiles()).toBe(0);

    await open(page, "Green Plug Point").click();
    await expect(page.locator(".rqr-ppin.is-sel .rqr-mcard")).toContainText("Green Plug Point");
    await expect(page.locator(".rqr-mcard")).toHaveCount(1);
    // The map flies in close to it (street-level pictures arrive) and its name card ends up on screen.
    await expect.poll(closeTiles, { timeout: 10_000 }).toBeGreaterThan(0);
    await expect(page.locator(".rqr-ppin.is-sel .rqr-mcard")).toBeInViewport();
    // Pins fade in quietly; nothing on the map bounces.
    expect(await page.locator(".rqr-ppin").first().evaluate((el) => getComputedStyle(el).animationName)).toBe("rqrPinIn");
  });

  test("a technician far up the map still shows their whole name card, clear of the tabs", async ({ page }) => {
    // About 8 km north-east, like a real technician the live check found: the framing puts them at the top edge.
    const far = [{ ...technicians[0], id: "t9", name: "Squad Recovery Service", distance: 8.6, latitude: 11.0868, longitude: 76.9858 }];
    await openRadar(page, "/map", { tech: far });
    const card = page.locator(".rqr-pin.is-sel .rqr-mcard");
    await expect(card).toContainText("Squad Recovery Service");
    const tabsBottom = async () => { const box = await page.getByRole("tablist", { name: "Show on the map" }).boundingBox(); return box ? box.y + box.height : 0; };
    await expect.poll(async () => ((await card.boundingBox())?.y ?? -1) - (await tabsBottom()), { timeout: 5_000 }).toBeGreaterThanOrEqual(0);
  });

  test("after flying in to one place, every other view still frames the customer and its own nearest place", async ({ page }) => {
    // The map warns, and stays where it is, when a framing leaves it no room.
    const cannotFit: string[] = [];
    page.on("console", (message) => { if (/cannot fit within canvas/i.test(message.text())) cannotFit.push(message.text()); });
    await openRadar(page);
    await expect(page.locator(".rqr-pin.is-sel .rqr-mcard")).toBeInViewport();

    await page.getByRole("tab", { name: "Chargers" }).click();
    await open(page, "Green Plug Point").click();
    await expect(page.locator(".rqr-ppin.is-sel .rqr-mcard")).toContainText("Green Plug Point");
    await page.waitForTimeout(1500);

    // Fuel: the map comes back out to the customer and the nearest pump, whose name card is on screen.
    await page.getByRole("tab", { name: "Fuel" }).click();
    await expect(page.locator(".rqr-ppin.is-sel .rqr-mcard")).toContainText("Indian Oil");
    await expect(page.locator(".rqr-ppin.is-sel .rqr-mcard")).toBeInViewport({ timeout: 5_000 });

    // Technicians: the same for the nearest technician.
    await page.getByRole("tab", { name: "Technicians" }).click();
    await expect(page.locator(".rqr-pin.is-sel .rqr-mcard")).toContainText("Arun Kumar");
    await expect(page.locator(".rqr-pin.is-sel .rqr-mcard")).toBeInViewport({ timeout: 5_000 });
    // A technician's card sits higher above its spot than a charger's; its name must still clear the tabs.
    const tabsBottom = async () => { const box = await page.getByRole("tablist", { name: "Show on the map" }).boundingBox(); return box ? box.y + box.height : 0; };
    await expect.poll(async () => ((await page.locator(".rqr-pin.is-sel .rqr-mcard").boundingBox())?.y ?? -1) - (await tabsBottom()), { timeout: 5_000 }).toBeGreaterThanOrEqual(0);
    expect(cannotFit).toEqual([]);
  });

  test("shows fuel pumps with brand logos and today's prices", async ({ page, isMobile }) => {
    await openRadar(page, "/map?layer=fuel");

    // Today's city prices sit above the pumps.
    const bar = page.getByLabel("Today’s fuel prices in Coimbatore");
    await expect(bar).toContainText("₹101.94");
    await expect(bar).toContainText("₹93.52");
    await expect(bar).toContainText("₹86.50");
    const iocl = place(page, "Indian Oil - Sri Balaji Fuels");
    await expect(iocl).toContainText("₹101.94");
    await expect(iocl).not.toContainText("CNG");
    await imageLoaded(page, 'img[src="/images/brands/indianoil.png"]');
    await expect(place(page, "Nayara Energy CNG")).toContainText("₹86.50");
    if (isMobile) await expect(page.locator(".rqr-sh")).toContainText("Petrol ₹101.94 · Diesel ₹93.52 today");
    await imageLoaded(page, 'img[src="/images/brands/nayara.png"]');
    await open(page, "Nayara Energy CNG").click();
    const fuelDetail = page.getByRole("region", { name: "Nayara Energy CNG details" });
    await expect(fuelDetail).toContainText("Today’s prices");
    await expect(fuelDetail).toContainText("₹86.50");
    await expect(fuelDetail).toContainText("today’s city prices for Coimbatore");
    await expect(fuelDetail.getByRole("link", { name: /in google maps/i })).toHaveAttribute("href", /destination=11\.0251%2C76\.9411/);
    await fuelDetail.getByRole("button", { name: "Close" }).click();
    await expect(place(page, "Nayara Energy CNG")).toBeVisible();
  });

  test("offers a wider search when nothing is nearby, and survives a failed search", async ({ page }) => {
    const { requests } = await openRadar(page, "/map?layer=ev", {
      ev: (radius) => (radius === "10000" ? { body: stations(evStations) } : { body: stations([]) }),
      fuel: () => ({ status: 502, body: { code: "fuel_search_failed" } }),
    });

    await expect(page.getByText("No chargers within 5 km")).toBeVisible();
    await page.getByRole("button", { name: "Search within 10 km" }).click();
    await expect(place(page, "Tata Power EZ Charge")).toBeVisible();
    expect(requests).toContain("/api/public/ev-stations?lat=11.0168&lng=76.9558&radius=10000");

    await page.getByRole("tab", { name: "Fuel" }).click();
    await expect(page.getByRole("alert")).toContainText("Couldn’t load fuel pumps");
    await page.getByRole("tab", { name: "Technicians" }).click();
    await expect(place(page, "Arun Kumar")).toBeVisible();
  });
});

test.describe("Live radar pins placed later", () => {
  test.use({ geolocation: HOME, permissions: ["geolocation"] });

  test("chargers without Mappls coordinates get pins when the backend finishes placing them", async ({ page }) => {
    let calls = 0;
    await openRadar(page, "/map?layer=ev", {
      ev: () => {
        calls += 1;
        const placed = calls > 1;
        return {
          body: {
            ...stations([
              { ...evStations[0], latitude: null, longitude: null },
              { ...evStations[2], latitude: placed ? 11.028 : null, longitude: placed ? 76.93 : null, positionSource: placed ? "osm" : undefined },
            ]),
            positionsPending: !placed,
            positionsAttribution: placed ? "© OpenStreetMap contributors" : undefined,
          },
        };
      },
    });

    await expect(place(page, "Green Plug Point")).toBeVisible();
    await expect(page.locator(".rqr-ppin")).toHaveCount(0);
    // The radar asks again while pins are pending.
    await expect(page.locator('.rqr-ppin[aria-label="Green Plug Point"]')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("link", { name: "OpenStreetMap contributors" })).toBeAttached();
    expect(calls).toBeGreaterThan(1);
  });
});

test.describe("Live radar on a phone", () => {
  test.use({ geolocation: HOME, permissions: ["geolocation"] });
  test.beforeEach(({ isMobile }) => test.skip(!isMobile, "The sliding sheet is phone-only"));

  test("a map tap folds everything into one line so the whole map shows, and a second tap brings it back", async ({ page }) => {
    await openRadar(page);
    await expect(place(page, "Arun Kumar")).toHaveClass(/is-sel/);
    await expect(sheet(page)).toHaveAttribute("data-snap", "normal");

    // The map frames the customer and the chosen technician, so Priya's pin can sit just off screen: tap it where it is.
    await page.locator('.rqr-pin[aria-label="Priya Motors"]').dispatchEvent("click");
    await expect(place(page, "Priya Motors")).toHaveClass(/is-sel/);
    await expect(place(page, "Arun Kumar")).not.toHaveClass(/is-sel/);
    // The pin tap reaches the map too; it must not fold the sheet.
    await page.waitForTimeout(400);
    await expect(sheet(page)).toHaveAttribute("data-snap", "normal");

    await page.mouse.click(30, 300);
    await expect(sheet(page)).toHaveAttribute("data-snap", "peek");
    const peek = page.locator(".rqr-peek");
    await expect(peek).toContainText("2 technicians nearby");
    await expect(peek).toContainText("Closest can reach you in about 8 min");
    await expect(page.locator(".rqr-cards")).toBeHidden();
    await expect(page.getByRole("button", { name: "Show my location" })).toBeVisible();
    // The folded sheet sits just above the bottom bar, and the cards are out of the way.
    await expect.poll(async () => (await page.locator(".rqr-drag").boundingBox())!.y).toBeGreaterThan(page.viewportSize()!.height - 200);

    await page.mouse.click(30, 300);
    await expect(sheet(page)).toHaveAttribute("data-snap", "normal");
    await expect(place(page, "Priya Motors")).toBeVisible();

    // The handle and the folded line work the same way.
    await page.locator(".rqr-grab").click();
    await expect(sheet(page)).toHaveAttribute("data-snap", "peek");
    await peek.getByRole("button", { name: /show more/i }).click();
    await expect(sheet(page)).toHaveAttribute("data-snap", "normal");
  });

  test("an open charger folds to its name and a directions button, and comes back", async ({ page }) => {
    await openRadar(page, "/map?layer=ev");
    await open(page, "Tata Power EZ Charge").click();
    await expect(sheet(page)).toHaveAttribute("data-snap", "detail");
    // The page opens part way, so the map with the charger stays in view above it.
    const top = (await page.locator(".rqr-drag").boundingBox())!.y;
    expect(top).toBeGreaterThan(page.viewportSize()!.height * 0.3);
    await expect(page.locator(".rqr-ppin.is-sel")).toBeInViewport();

    await page.mouse.click(30, 200);
    await expect(sheet(page)).toHaveAttribute("data-snap", "peek");
    const peek = page.locator(".rqr-peek");
    await expect(peek).toContainText("Tata Power EZ Charge");
    await expect(peek).toContainText("Open till 10 pm · 1.2 km");
    await expect(peek.getByRole("link", { name: /directions to tata power ez charge/i }))
      .toHaveAttribute("href", "https://www.google.com/maps/dir/?api=1&destination=11.0228%2C76.9648");

    await peek.getByRole("button", { name: /show more/i }).click();
    await expect(sheet(page)).toHaveAttribute("data-snap", "detail");
    await expect(page.getByRole("region", { name: "Tata Power EZ Charge details" })).toBeVisible();
    // Another pin switches the page to that charger.
    await page.locator('.rqr-ppin[aria-label="Statiq Fast Hub"]').dispatchEvent("click");
    await expect(page.getByRole("region", { name: "Statiq Fast Hub details" })).toContainText("Closed · opens 8 am");
  });

  test("the sheet can be dragged open to the full list and back down", async ({ page }) => {
    await openRadar(page);
    await expect(place(page, "Arun Kumar")).toBeVisible();

    const { x, y } = await restingHandle(page);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 150, { steps: 6 });
    await page.mouse.move(x, y - 420, { steps: 6 });
    await page.mouse.up();
    await expect(sheet(page)).toHaveAttribute("data-snap", "full");
    await expect(page.getByRole("heading", { name: "Technicians near you" })).toBeVisible();

    const top = await restingHandle(page);
    await page.mouse.move(x, top.y);
    await page.mouse.down();
    await page.mouse.move(x, top.y + 200, { steps: 6 });
    await page.mouse.move(x, top.y + 640, { steps: 6 });
    await page.mouse.up();
    await expect(sheet(page)).not.toHaveAttribute("data-snap", "full");
    await expect(page.locator(".rqr-top")).toBeVisible();
  });

  // Small Android phones, iPhone SE, standard and large phones, and a phone on its side.
  for (const [width, height] of [[320, 568], [360, 640], [375, 667], [393, 852], [430, 932], [740, 360]]) {
    test(`everything fits a ${width}×${height} screen`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openRadar(page, "/map?layer=ev");
      await expect(place(page, "Tata Power EZ Charge")).toBeVisible();
      await page.waitForTimeout(600);

      // Nothing scrolls sideways and the header stays on screen.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const header = (await page.locator(".rqr-top").boundingBox())!;
      expect(header.x).toBeGreaterThanOrEqual(0);
      expect(header.x + header.width).toBeLessThanOrEqual(width);
      // Tab names are never cut.
      for (const tab of await page.getByRole("tab").all()) {
        expect(await tab.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      }
      // The first card is whole and above the bottom bar.
      const card = (await page.locator(".rqr-card").first().boundingBox())!;
      expect(card.x).toBeGreaterThanOrEqual(0);
      expect(card.x + card.width).toBeLessThanOrEqual(width);
      const nav = await page.locator(".rq-nav").boundingBox();
      if (nav) expect(card.y + card.height).toBeLessThanOrEqual(nav.y + 4);
      // The directions button is a full-size touch target.
      const go = (await place(page, "Tata Power EZ Charge").getByRole("link", { name: /directions/i }).boundingBox())!;
      expect(go.width).toBeGreaterThanOrEqual(36);
    });
  }
});

test.describe("Live radar without location", () => {
  test("asks for location and searches nothing", async ({ page }) => {
    const { requests } = await openRadar(page);
    await expect(page.locator(".rqr-top")).toContainText("Location off");
    await expect(page.getByText("See help, charging and fuel near you")).toBeVisible();
    // The button must be tappable, not tucked behind the bottom menu.
    await page.getByRole("button", { name: /turn on location/i }).click({ trial: true, timeout: 5_000 });
    // Tapping the map doesn't fold the message away.
    await page.mouse.click(600, 300);
    await page.waitForTimeout(400);
    await expect(page.getByRole("button", { name: /turn on location/i })).toBeVisible();
    expect(requests.filter((path) => /nearby|stations/.test(path))).toEqual([]);
  });
});

test.describe("Live radar on a large screen", () => {
  test.use({ geolocation: HOME, permissions: ["geolocation"] });
  test.beforeEach(({ isMobile }) => test.skip(isMobile, "Side panel is for tablets and desktops"));

  test("lists chargers in a glass side panel under the header, next to the map", async ({ page }) => {
    await openRadar(page, "/map?layer=ev");
    const panel = page.locator(".rqr-sheet.is-panel");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Chargers near me" })).toBeVisible();
    await expect(place(page, "Tata Power EZ Charge")).toBeVisible();
    await expect(place(page, "Green Plug Point")).toBeVisible();
    await expect(page.locator(".rqr-grab")).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Back to map" })).toHaveCount(0);
    const box = (await panel.boundingBox())!;
    const header = (await page.locator(".rqr-top").boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(430);
    expect(box.y).toBeGreaterThanOrEqual(header.y + header.height);
  });
});

test.describe("Will I make it? (EV trip check)", () => {
  test.use({ geolocation: HOME, permissions: ["geolocation"], timezoneId: "Asia/Kolkata" });

  test("plans charging stops with live traffic and draws the trip on the map", async ({ page, isMobile }) => {
    const bodies: Array<Record<string, unknown>> = [];
    const { errors } = await openRadar(page, "/map?layer=ev", {
      models: (q) => ({ body: { models: q.toLowerCase().includes("zs") ? [zsEv] : [], attribution: { label: "Open EV Data", url: "https://github.com/KilowattApp/open-ev-data" } } }),
      trip: (body) => { bodies.push(body); return { body: tripWithStops }; },
    });
    await page.getByRole("button", { name: /Will I make it\?/ }).click();
    const form = page.getByRole("form", { name: "Will I make it?" });
    await expect(form).toBeVisible();
    await expect(form).toContainText("Race Course");
    const go = form.getByRole("button", { name: "Check my trip" });
    await expect(go).toBeDisabled();

    await form.getByRole("searchbox", { name: "Where to?" }).fill("Bengaluru");
    await form.getByRole("button", { name: /^Bengaluru/ }).click();
    await expect(form.getByText("Bengaluru", { exact: true })).toBeVisible();
    // Battery and range are set by sliding or tapping, never typed; untouched they count as not set.
    const battery = form.getByRole("slider", { name: "Battery now in percent" });
    await expect(battery).toHaveAttribute("aria-valuetext", "Not set");
    await battery.fill("70");
    await form.getByRole("button", { name: "More battery now in percent" }).click();
    await form.getByRole("button", { name: "More battery now in percent" }).click();
    await expect(battery).toHaveAttribute("aria-valuetext", "72 %");
    await expect(form.locator(".rqr-dial").first()).toContainText("72%");
    const range = form.getByRole("slider", { name: "Range your car shows in km" });
    await range.fill("215");
    await form.getByRole("button", { name: "Less range your car shows in km" }).click();
    await expect(range).toHaveValue("210");
    await form.getByRole("searchbox", { name: "Search your car" }).fill("zs ev");
    await form.getByRole("button", { name: /^MG ZS EV/ }).click();
    await expect(form.locator(".rqr-car")).toContainText("50.3 kWh · CCS2 + Type 2 · fast charges at 76 kW");
    await form.getByRole("group", { name: "Arrive with at least" }).getByRole("button", { name: "15%" }).click();
    await expect(go).toBeEnabled();
    await go.click();

    await expect.poll(() => bodies.length).toBe(1);
    expect(bodies[0]).toMatchObject({
      from: { lat: HOME.latitude, lng: HOME.longitude }, to: { lat: 12.9716, lng: 77.5946, label: "Bengaluru" },
      chargePct: 72, rangeKm: 210, reservePct: 15, chargeToPct: 80, vehicle: { modelId: "m-zs", batteryKWh: 50.3, plugs: ["CCS2", "Type 2"] },
    });

    const result = page.getByRole("region", { name: "Trip to Bengaluru" });
    await expect(result.getByRole("status")).toContainText("You’ll make it with 2 charging stops");
    await expect(result.getByRole("status")).toContainText("Arrive with about 17% · 9:58 pm");
    await expect(result.locator(".rqr-stats")).toContainText("362 km");
    await expect(result.locator(".rqr-stats")).toContainText("6 h 35 min");
    await expect(result.locator(".rqr-stats")).toContainText("53 min");
    await expect(result).toContainText("Includes 18 min of traffic on the way right now.");
    await expect(result).toContainText("Checked 2:30 pm · live traffic");
    const timeline = result.getByRole("list", { name: "Your trip" });
    await expect(timeline.locator(".rqr-tl__stop")).toHaveCount(2);
    await expect(timeline.locator(".rqr-tl__stop").first()).toContainText("Statiq Highway Hub");
    await expect(timeline.locator(".rqr-tl__stop").first()).toContainText("Stop 1 · at 96 km · 2 min off the road");
    await expect(timeline.locator(".rqr-tl__stop").first()).toContainText("Arrive 22% arrow_forward charge to 80% · about 31 min");
    await expect(timeline.locator(".rqr-tl__stop").first()).toContainText("1 of 2 CCS2 free now");
    await expect(timeline.locator(".rqr-tl__stop").nth(1)).toContainText("Free or busy isn’t shared");
    await expect(timeline).toContainText("Arrive with about 17%");
    await expect(result).toContainText("Car details from Open EV Data");
    const start = result.getByRole("link", { name: "Start the trip to Bengaluru in Google Maps" });
    const href = new URL((await start.getAttribute("href"))!);
    expect(href.searchParams.get("destination")).toBe("12.9716,77.5946");
    expect(href.searchParams.get("waypoints")).toBe("11.34,77.72|12.52,78.21");

    // The trip is on the map: its route line, a pin for each stop and the destination.
    await expect(page.locator("[data-map-provider=tomtom]")).toHaveAttribute("data-lines", "1");
    await expect(page.locator(".rqr-ppin.is-fast")).toHaveCount(2);
    await expect(page.locator(".rqr-tmark.is-end")).toHaveCount(1);
    // The radar's own charger pins are hidden while the trip is shown.
    await expect(page.locator(".rqr-ppin")).toHaveCount(2);

    if (isMobile) {
      await expect(sheet(page)).toHaveAttribute("data-snap", "detail");
      // A map tap folds the trip down to one line, still with a way to start it.
      await restingHandle(page);
      // The left edge is kept clear of the route and its pins, so this is a tap on the map itself.
      await page.mouse.click(16, 240);
      await expect(sheet(page)).toHaveAttribute("data-snap", "peek");
      await expect(page.locator(".rqr-peek")).toContainText("You’ll make it with 2 charging stops");
      await expect(page.locator(".rqr-peek").getByRole("link", { name: /Directions to Bengaluru/ })).toBeVisible();
      await page.mouse.click(16, 240);
      await expect(sheet(page)).toHaveAttribute("data-snap", "detail");
    }

    // A fast highway offers a bigger spare in one tap.
    const notes = result.getByRole("list", { name: "Good to know" });
    await expect(notes).toContainText("Mostly fast highway (about 72 km/h).");
    await expect(notes).toContainText("Charging slows down near full");
    await notes.getByRole("button", { name: "Keep 20% spare instead" }).click();
    await expect.poll(() => bodies.length).toBe(2);
    expect(bodies[1]).toMatchObject({ reservePct: 20, chargePct: 72, rangeKm: 210 });

    // Changing the trip keeps what was entered; the car is remembered next time.
    await result.getByRole("button", { name: "Change trip" }).click();
    await expect(form.getByRole("slider", { name: "Battery now in percent" })).toHaveValue("72");
    await form.getByRole("button", { name: "Back to chargers" }).click();
    await expect(page.getByRole("form", { name: "Will I make it?" })).toHaveCount(0);
    await page.getByRole("button", { name: /Will I make it\?/ }).click();
    await expect(form.locator(".rqr-car")).toContainText("MG ZS EV");
    await expect(form.getByRole("slider", { name: "Battery now in percent" })).toHaveAttribute("aria-valuetext", "Not set");
    expect(errors).toEqual([]);
  });

  test("a car that isn't listed can be entered by hand, and a trip within the battery says so plainly", async ({ page }) => {
    const bodies: Array<Record<string, unknown>> = [];
    await openRadar(page, "/map?layer=ev", { trip: (body) => { bodies.push(body); return { body: tripDirect }; } });
    await page.getByRole("button", { name: /Will I make it\?/ }).click();
    const form = page.getByRole("form", { name: "Will I make it?" });
    await form.getByRole("searchbox", { name: "Where to?" }).fill("Pollachi");
    await form.getByRole("button", { name: /^Pollachi/ }).click();
    await form.getByRole("slider", { name: "Battery now in percent" }).fill("80");
    await form.getByRole("slider", { name: "Range your car shows in km" }).fill("190");
    await form.getByRole("searchbox", { name: "Search your car" }).fill("nexon");
    await expect(form.getByText("Not in the list yet. Enter your car’s details instead.")).toBeVisible();
    await form.getByRole("button", { name: /My car isn’t listed/ }).click();
    const useIt = form.getByRole("button", { name: "Use these details" });
    await expect(useIt).toBeDisabled();
    // Everything here is a tap or a slide: CCS2 and Type 2 come picked, as on most Indian cars.
    const plugs = form.getByRole("group", { name: "Plug it charges with" });
    await expect(plugs.getByRole("button", { name: "CCS2", exact: true })).toHaveAttribute("aria-pressed", "true");
    await form.getByRole("slider", { name: "Battery size in kWh" }).fill("30");
    await form.getByRole("button", { name: "More battery size in kwh" }).click();
    await plugs.getByRole("button", { name: "Type 2", exact: true }).click();
    await form.getByRole("group", { name: "Fastest charging it takes" }).getByRole("button", { name: "50 kW" }).click();
    await useIt.click();
    await expect(form.locator(".rqr-car")).toContainText("My car");
    await expect(form.locator(".rqr-car")).toContainText("30.5 kWh · CCS2 · fast charges at 50 kW");
    await form.getByRole("button", { name: "Check my trip" }).click();

    await expect.poll(() => bodies.length).toBe(1);
    expect(bodies[0].vehicle).toEqual({ kind: "car", batteryKWh: 30.5, plugs: ["CCS2"], maxDcKW: 50 });
    await expect(page.getByRole("list", { name: "Good to know" })).toHaveCount(0);
    const result = page.getByRole("region", { name: "Trip to Pollachi" });
    await expect(result.getByRole("status")).toContainText("Yes, you’ll make it");
    await expect(result.getByRole("status")).toContainText("Arrive with about 54% · 3:28 pm");
    await expect(result.locator(".rqr-stats")).toContainText("None");
    await expect(result.locator(".rqr-tl__stop")).toHaveCount(0);
    expect(new URL((await result.getByRole("link", { name: /Start the trip/ }).getAttribute("href"))!).searchParams.get("waypoints")).toBeNull();
    await result.getByRole("button", { name: "Close trip check" }).click();
    await expect(page.getByRole("button", { name: /Will I make it\?/ })).toBeVisible();
    await expect(page.locator("[data-map-provider=tomtom]")).toHaveAttribute("data-lines", "0");
  });

  test("when the battery won't last it says where, and offers mobile charging; a failed check can be tried again", async ({ page }) => {
    let calls = 0;
    await openRadar(page, "/map?layer=ev", {
      trip: () => (++calls === 1
        ? { status: 502, body: { error: "Couldn’t get the route right now. Try again.", code: "ev_trip_route_failed" } }
        : { body: tripShort }),
    });
    await page.evaluate(() => localStorage.setItem("resqnow_ev_trip", JSON.stringify({ vehicle: { kind: "car", batteryKWh: 30.2, plugs: ["GB/T"] }, reservePct: 15, chargeToPct: 80 })));
    await page.getByRole("button", { name: /Will I make it\?/ }).click();
    const form = page.getByRole("form", { name: "Will I make it?" });
    await expect(form.getByRole("group", { name: "Arrive with at least" }).getByRole("button", { name: "15%" })).toHaveAttribute("aria-pressed", "true");
    await form.getByRole("searchbox", { name: "Where to?" }).fill("Salem");
    await form.getByRole("button", { name: /^Salem/ }).click();
    await form.getByRole("slider", { name: "Battery now in percent" }).fill("60");
    await form.getByRole("slider", { name: "Range your car shows in km" }).fill("150");
    await form.getByRole("button", { name: "Check my trip" }).click();
    await expect(form.getByRole("alert")).toHaveText("Couldn’t get the route right now. Try again.");
    await form.getByRole("button", { name: "Check my trip" }).click();

    const result = page.getByRole("region", { name: "Trip to Salem" });
    await expect(result.getByRole("status")).toContainText("Not on this charge");
    await expect(result.getByRole("status")).toContainText("Your battery gets to 15% around 131 km, with no charger for your plug before it.");
    await expect(result.getByRole("list", { name: "Your trip" })).toContainText("Battery would run out");
    await expect(result.getByRole("link", { name: "Ask for mobile charging" })).toHaveAttribute("href", "/request-service/ev-charging/ev");
    await expect(page.locator(".rqr-tmark.is-out")).toHaveCount(1);
    await expect(result.locator(".rqr-stats")).toContainText("+7 min");
  });

  test("a scooter is set up with taps only, and its charging speed comes from how long a full charge takes", async ({ page }) => {
    const bodies: Array<Record<string, unknown>> = [];
    await openRadar(page, "/map?layer=ev", { trip: (body) => { bodies.push(body); return { body: { ...tripDirect, vehicle: { batteryKWh: 3.7, plugs: ["Home socket"], curveUsed: false } } }; } });
    await page.getByRole("button", { name: /Will I make it\?/ }).click();
    const form = page.getByRole("form", { name: "Will I make it?" });
    await form.getByRole("searchbox", { name: "Where to?" }).fill("Pollachi");
    await form.getByRole("button", { name: /^Pollachi/ }).click();
    await form.getByRole("button", { name: /My car isn’t listed/ }).click();
    await form.getByRole("group", { name: "Vehicle type" }).getByRole("button", { name: "Two-wheeler" }).click();
    const plugs = form.getByRole("group", { name: "Plug it charges with" });
    await expect(plugs.getByRole("button", { name: "Home socket" })).toHaveAttribute("aria-pressed", "true");
    await expect(plugs.getByRole("button", { name: "CCS2", exact: true })).toHaveAttribute("aria-pressed", "false");
    await expect(form.getByRole("group", { name: "Fastest charging it takes" })).toHaveCount(0);
    await form.getByRole("slider", { name: "Battery size in kWh" }).fill("3.7");
    const useIt = form.getByRole("button", { name: "Use these details" });
    // Its charging speed is needed; one tap gives it.
    await expect(useIt).toBeDisabled();
    await form.getByRole("group", { name: "A full charge at home takes" }).getByRole("button", { name: "5 h" }).click();
    await useIt.click();
    await expect(form.locator(".rqr-car")).toContainText("My two-wheeler");
    await expect(form.locator(".rqr-car")).toContainText("3.7 kWh · Home socket");
    // A scooter's range slider stops at 250 km.
    await expect(form.getByRole("slider", { name: "Range your car shows in km" })).toHaveAttribute("max", "250");
    await form.getByRole("slider", { name: "Battery now in percent" }).fill("90");
    await form.getByRole("slider", { name: "Range your car shows in km" }).fill("95");
    await form.getByRole("button", { name: "Check my trip" }).click();
    await expect.poll(() => bodies.length).toBe(1);
    expect(bodies[0]).toMatchObject({ chargePct: 90, rangeKm: 95, vehicle: { kind: "two-wheeler", batteryKWh: 3.7, plugs: ["Home socket"], maxAcKW: 0.74 } });
    await expect(page.getByRole("region", { name: "Trip to Pollachi" }).getByRole("status")).toContainText("Yes, you’ll make it");
  });

  test("the form fits a small phone without sideways scrolling", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Phone size check");
    await page.setViewportSize({ width: 320, height: 568 });
    await openRadar(page, "/map?layer=ev");
    await page.getByRole("button", { name: /Will I make it\?/ }).click();
    const form = page.getByRole("form", { name: "Will I make it?" });
    await expect(form).toBeVisible();
    const body = page.locator(".rqr-body");
    expect(await body.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    const go = form.getByRole("button", { name: "Check my trip" });
    await go.scrollIntoViewIfNeeded();
    const box = (await go.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    // Nothing in the form is wider than the screen, the tap-only scooter details included.
    const wide = () => form.evaluate((el) => [...el.querySelectorAll("*")].filter((node) => node.getBoundingClientRect().right > 321).length);
    expect(await wide()).toBe(0);
    await form.getByRole("button", { name: /My car isn’t listed/ }).click();
    await form.getByRole("group", { name: "Vehicle type" }).getByRole("button", { name: "Two-wheeler" }).click();
    expect(await wide()).toBe(0);
    expect(await body.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
});
