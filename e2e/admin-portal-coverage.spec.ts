import { expect, test, type Page } from "@playwright/test";
import { noSideScroll, ready, shot } from "./fixtures/adminPortal";
import { coverageWorld, openCoverage, placeNamed, techId } from "./fixtures/coverage";

// Technicians by place, the coverage map, the 25-minute promise, and the people we are asking to join.

const COV = "/admin/coverage";
const phone = (page: Page) => (page.viewportSize()?.width ?? 0) <= 900;
const side = (page: Page) => page.getByRole("complementary", { name: "Areas" });
const kpi = (page: Page, label: string | RegExp) => page.locator(".cv-kpis .ap-kpi", { has: page.locator("span").filter({ hasText: label }) }).locator("b");
const number = async (page: Page, label: RegExp) => Number((await kpi(page, label).innerText()).replace(/[^\d]/g, ""));
const filters = async (page: Page) => { if (phone(page) && !(await page.locator(".cv-sheet").count())) await page.locator(".cv-mobile").click(); return phone(page) ? page.locator(".cv-sheet") : page.locator(".cv-filters"); };
async function choose(page: Page, label: string, option: string) {
  const box = await filters(page);
  await box.getByRole("button", { name: new RegExp(`^${label}: `) }).click();
  const list = page.getByRole("listbox", { name: label });
  const find = page.getByLabel(`Find in ${label.toLowerCase()}`);
  if (await find.count()) await find.fill(option);
  await list.getByRole("option", { name: option }).first().click();
}
const openArea = async (page: Page, name: string) => { await choose(page, "Area", name); await openRow(page, name); };
async function openRow(page: Page, name: string) {
  await expect(side(page).locator(".ap-utab").first()).toBeVisible();
  for (const tab of ["None", "Few", "Too few", "Slow", "Enough"]) {
    const button = side(page).locator(".ap-utab").filter({ hasText: new RegExp(`^${tab}\\d`) });
    if (!(await button.count())) continue;
    await button.click();
    while (await side(page).getByRole("button", { name: /^Show more/ }).count()) await side(page).getByRole("button", { name: /^Show more/ }).click();
    const row = side(page).locator(".cv-row").filter({ has: page.locator("b", { hasText: new RegExp(`^${name}$`) }) });
    if (await row.count()) return row.first().click();
  }
  throw new Error(`${name} is in no list`);
}
type View = { zoom: number; lng: number; lat: number; moving: boolean; cells: number };
/** Where the map is looking and what it has drawn, asked of the map itself. */
const look = (page: Page) => page.evaluate((): View | null => {
  const map = (document.querySelector(".cv-canvas") as unknown as { coverageMap?: import("maplibre-gl").Map })?.coverageMap;
  if (!map || !map.isStyleLoaded()) return null;
  const { lng, lat } = map.getCenter();
  return { zoom: map.getZoom(), lng, lat, moving: map.isMoving(), cells: map.queryRenderedFeatures({ layers: ["cells"], filter: ["==", ["get", "in"], 1] }).length };
});
const drawn = async (page: Page) => { await expect.poll(async () => { const view = await look(page); return Boolean(view && !view.moving && view.cells > 0); }).toBe(true); return (await look(page))!; };

test("the map: land we cannot serve, too few and enough, with the numbers that go with it", async ({ page }, info) => {
  const { errors } = await openCoverage(page, COV);
  await expect(page.getByRole("heading", { name: "Coverage map", level: 1 })).toBeVisible();
  await expect(page.getByTestId("coverage-map")).toBeVisible();
  await drawn(page);
  const none = await number(page, /^No technician$/), few = await number(page, /^Too few$/), enough = await number(page, /^Enough$/);
  expect(none).toBeGreaterThan(0);
  expect(few).toBeGreaterThan(0);
  expect(enough).toBeGreaterThan(0);
  await expect(kpi(page, "No technician found")).toHaveText("4");
  await expect(kpi(page, "Technicians based here")).toHaveText("7");
  for (const [tab, n] of [["None", none], ["Too few", few], ["Enough", enough]] as const) await expect(side(page).locator(".ap-utab").filter({ hasText: new RegExp(`^${tab}`) }).locator("i")).toHaveText(String(n));
  await expect(page.locator(".cv-canvas")).toContainText("OpenStreetMap");
  await shot(page, "coverage", info.project.name);
  expect(await noSideScroll(page)).toBe(true);
  expect(errors).toEqual([]);
});

test("every filter choice carries its count, and choosing one changes the whole page and the address", async ({ page }) => {
  await openCoverage(page, COV);
  const before = await number(page, /^No technician$/);
  const box = await filters(page);
  await box.getByRole("button", { name: "Service: All services" }).click();
  const list = page.getByRole("listbox", { name: "Service" });
  await expect(list.getByRole("option", { name: /^All services/ }).locator("span")).toHaveText("8");
  await expect(list.getByRole("option", { name: /^Towing/ }).locator("span")).toHaveText("1");
  await expect(list.getByRole("option", { name: /^Flat tyre/ }).locator("span")).toHaveText("7");
  await expect(list.getByRole("option", { name: /^Lockout/ }).locator("span")).toHaveText("0");
  await list.getByRole("option", { name: /^Towing/ }).click();
  await expect(page).toHaveURL(/service=towing/);
  await expect.poll(() => number(page, /^No technician$/)).toBeGreaterThan(before);
  await expect((await filters(page)).getByRole("button", { name: "Tow truck: Any tow truck" })).toBeVisible();
  await choose(page, "Tow truck", "Flatbed");
  await expect(page).toHaveURL(/truck=flatbed/);
  await page.reload();
  await expect((await filters(page)).getByRole("button", { name: "Tow truck: Flatbed" })).toBeVisible();
  await choose(page, "Service", "Battery");
  await expect(page).not.toHaveURL(/truck=/);
  await expect((await filters(page)).getByRole("button", { name: /^Tow truck/ })).toHaveCount(0);
});

test("state, district and area narrow it, and a long list can be searched", async ({ page }) => {
  await openCoverage(page, COV);
  const box = await filters(page);
  await box.getByRole("button", { name: "State: All states" }).click();
  const states = page.getByRole("listbox", { name: "State" });
  await expect(states.getByRole("option", { name: /^Tamil Nadu/ }).locator("span")).toHaveText("7");
  await page.keyboard.press("Escape");
  await expect(states).toHaveCount(0);
  await choose(page, "State", "Tamil Nadu");
  await choose(page, "District", "Coimbatore");
  await (await filters(page)).getByRole("button", { name: "Area: All areas" }).click();
  await page.getByLabel("Find in area").fill("vadaval");
  const areas = page.getByRole("listbox", { name: "Area" });
  await expect(areas.getByRole("option", { name: /^Vadavalli/ }).locator("span")).toHaveText("1");
  await expect(areas.getByRole("option", { name: /^Annur/ })).toHaveCount(0);
  await page.getByLabel("Find in area").fill("zzz");
  await expect(areas).toContainText("Nothing called");
  await page.getByLabel("Find in area").fill("vadaval");
  await areas.getByRole("option", { name: /^Vadavalli/ }).click();
  await expect(page).toHaveURL(/area=Vadavalli/);
  if (phone(page)) await page.getByRole("button", { name: /^Show 1 area/ }).click();
  await expect.poll(async () => (await number(page, /^No technician$/)) + (await number(page, /^Too few$/)) + (await number(page, /^Enough$/))).toBe(1);
});

test("an area: who reaches it, what is missing, who is only just short, and one tap to look at a technician", async ({ page }, info) => {
  await openCoverage(page, COV);
  await openRow(page, "Annur");
  const panel = side(page);
  await expect(panel.getByRole("heading", { name: "Annur" })).toBeVisible();
  await expect(panel).toContainText("No technician can reach Annur. Add 2.");
  await expect(panel.locator(".cv-trio")).toContainText("5requests, 90 days");
  await expect(panel.locator(".cv-trio")).toContainText("4no technician found");
  await expect(panel.getByRole("button", { name: "Towing: 0, No technician" })).toBeVisible();
  await expect(panel).toContainText(/If Saravanan T goes \d+ km instead of 15, they reach Annur too\./);
  await expect(panel.getByRole("link", { name: /2 prospects in Annur/ })).toBeVisible();
  await shot(page, "coverage-area", info.project.name);
  await panel.locator("button.cv-person", { hasText: "Saravanan T" }).click();
  await expect(panel.getByRole("heading", { name: "Saravanan T" })).toBeVisible();
  await expect(panel).toContainText("15 km");
  await expect(panel).toContainText("Their shop is not confirmed");
  await expect(panel).toContainText(/The only one reaching/);
  await panel.getByRole("button", { name: "Back" }).click();
  await expect(panel.getByRole("heading", { name: "Annur" })).toBeVisible();
  await panel.getByRole("button", { name: /^Battery: / }).click();
  await expect(page).toHaveURL(/service=battery/);
});

test("enough is a number the admin sets, and it is saved", async ({ page }) => {
  const { w, coverage } = await openCoverage(page, COV);
  const enough = await number(page, /^Enough$/);
  await page.getByRole("button", { name: "More", exact: true }).click();
  await expect.poll(() => coverage.map.settings.enough).toBe(3);
  expect(w.calls.find((call) => call.path.endsWith("/settings"))?.body).toEqual({ enough: 3 });
  await expect.poll(() => number(page, /^Enough$/)).toBeLessThanOrEqual(enough);
  await expect(page.getByText("3 or more can reach it")).toBeVisible();
});

test("where to add: the best place first, and trying someone there shows what it would fix", async ({ page }, info) => {
  await openCoverage(page, COV);
  const spots = side(page).locator(".cv-add");
  await expect(spots.first()).toBeVisible();
  await expect(spots.filter({ hasText: "missed request" }).first()).toBeVisible();
  await spots.first().click();
  const numbers = async () => (await side(page).locator(".cv-from b").allInnerTexts()).map((text) => parseInt(text, 10));
  await expect.poll(async () => (await numbers()).length).toBe(2);
  const [now, after] = await numbers();
  expect(after).toBeGreaterThan(now);
  await side(page).getByLabel("Service radius in kilometres").fill("30");
  await expect.poll(async () => (await numbers())[1]).toBeGreaterThan(after);
  await shot(page, "coverage-plan", info.project.name);
  const heading = await side(page).getByRole("heading").innerText();
  await ready(page);
  await drawn(page);
  const box = (await page.getByTestId("coverage-map").boundingBox())!;
  await page.getByTestId("coverage-map").click({ position: { x: box.width * 0.5, y: box.height * 0.6 } });
  await expect(side(page).getByRole("heading")).not.toHaveText(heading);
  await side(page).getByRole("button", { name: "Done" }).click();
  await expect(spots.first()).toBeVisible();
});

test("tapping the map opens the place under the finger", async ({ page }) => {
  await openCoverage(page, `${COV}?state=Tamil+Nadu&district=Coimbatore&area=Annur`);
  await ready(page);
  await drawn(page);
  const box = (await page.getByTestId("coverage-map").boundingBox())!;
  await page.getByTestId("coverage-map").click({ position: { x: box.width / 2, y: box.height / 2 } });
  await expect(side(page).locator(".cv-head h2")).toBeVisible();
});

test("the map glides: to each place chosen, in and out, and back again", async ({ page }) => {
  await openCoverage(page, COV);
  const all = await drawn(page);
  // Record the zoom on every frame: a jump has no steps in between, a glide has many.
  await page.evaluate(() => {
    const own = document.querySelector(".cv-canvas") as unknown as { coverageMap: import("maplibre-gl").Map; steps: number[] };
    own.steps = [];
    own.coverageMap.on("move", () => own.steps.push(own.coverageMap.getZoom()));
  });
  const steps = () => page.evaluate(() => { const own = document.querySelector(".cv-canvas") as unknown as { steps: number[] }, list = own.steps; own.steps = []; return new Set(list.map((zoom) => zoom.toFixed(3))).size; });
  await choose(page, "Area", "Annur");
  if (phone(page)) await page.getByRole("button", { name: /^Show \d/ }).click();
  await expect.poll(async () => (await look(page))?.zoom ?? 0).toBeGreaterThan(all.zoom + 1);
  const near = await drawn(page);
  const [, , , lat, lng] = placeNamed("Annur");
  expect(Math.abs(near.lat - Number(lat))).toBeLessThan(0.15);
  expect(Math.abs(near.lng - Number(lng))).toBeLessThan(0.15);
  expect(await steps()).toBeGreaterThan(5);

  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(async () => (await look(page))?.zoom ?? 0).toBeGreaterThan(near.zoom + 0.9);
  expect(await steps()).toBeGreaterThan(3);
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect.poll(async () => Math.abs(((await look(page))?.zoom ?? 0) - near.zoom)).toBeLessThan(0.05);
  if (!phone(page)) {
    const box = (await page.getByTestId("coverage-map").boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -240);
    await expect.poll(async () => (await look(page))?.zoom ?? 0).toBeGreaterThan(near.zoom + 0.2);
  }

  if (phone(page)) await page.locator(".cv-mobile").click();
  await (await filters(page)).getByRole("button", { name: /^Area: / }).click();
  await page.getByRole("listbox", { name: "Area" }).getByRole("option", { name: /^All areas/ }).click();
  await expect.poll(async () => Math.abs(((await look(page))?.zoom ?? 0) - all.zoom)).toBeLessThan(0.3);
});

test("a technician picked from a list brings the map to their circle, and a refresh of the numbers does not move it", async ({ page }) => {
  const { asked } = await openCoverage(page, COV);
  const all = await drawn(page);
  await openRow(page, "Pollachi");
  await side(page).locator(".cv-person").first().click();
  await expect.poll(async () => { const view = await look(page); return Boolean(view && !view.moving && Math.abs(view.zoom - all.zoom) > 0.5); }).toBe(true);
  const here = (await look(page))!;
  // Changing what counts as enough loads every number again.
  const loads = () => asked.filter((url) => url.pathname.endsWith("/map")).length, before = loads();
  await page.locator(".cv-leg").getByRole("button", { name: "More" }).click();
  await expect(page.locator(".cv-leg b")).toHaveText("3");
  expect(loads()).toBeGreaterThan(before);
  await page.waitForTimeout(1_200);
  expect((await look(page))!.zoom).toBeCloseTo(here.zoom, 2);
});

test("without the streets the coverage is still drawn", async ({ page }) => {
  await page.route(/tiles\.openfreemap\.org/, (route) => route.abort());
  await openCoverage(page, COV, { streets: false });
  await drawn(page);
  await expect(page.getByText("Streets could not be loaded. Coverage is still shown.")).toBeVisible();
});

test("a browser that cannot draw the map still gives every number and list", async ({ page }) => {
  await page.addInitScript(() => {
    const own = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { return /webgl/.test(kind) ? null : own.call(this, kind as "2d", ...(rest as [])); } as typeof own;
  });
  await openCoverage(page, COV);
  await expect(page.getByText("This browser could not draw the map. The list has the same information.")).toBeVisible();
  await expect(kpi(page, "Reachable")).toHaveText(/^\d+%$/);
  await openRow(page, "Annur");
  await expect(side(page).locator(".cv-head h2")).toHaveText("Annur");
});

test("right now: only technicians on duty or free, from where they are", async ({ page }) => {
  await openCoverage(page, COV);
  const all = await number(page, /^Technicians based here$/);
  await (await filters(page)).getByRole("button", { name: "Free now" }).click();
  await expect(page).toHaveURL(/who=free/);
  await expect.poll(() => number(page, /^Technicians based here$/)).toBeLessThan(all);
  if (!phone(page)) await expect(page.getByText("Right now: technicians on duty and free, from where they are")).toBeVisible();
  await (await filters(page)).getByRole("button", { name: "On duty" }).click();
  await expect(page).toHaveURL(/who=duty/);
});

test("in 25 minutes: reached is not the same as reached in time", async ({ page }, info) => {
  const { errors } = await openCoverage(page, COV);
  const reachable = parseInt(await kpi(page, "Reachable").innerText(), 10);
  await page.getByRole("button", { name: "In 25 min" }).click();
  await expect(page).toHaveURL(/view=time/);
  await expect.poll(async () => parseInt(await kpi(page, /^In 25 min$/).innerText(), 10)).toBeLessThan(reachable);
  await expect.poll(() => number(page, /^Too slow$/)).toBeGreaterThan(0);
  await expect(kpi(page, "Really arrived in 25 min")).toHaveText("67%");
  await expect(side(page)).toContainText("Time to accept and set off is measured: 4 min, the middle of 38 jobs.");
  await expect(side(page)).not.toContainText("No live traffic");
  await expect(page.getByText(/Traffic measured .* by TomTom/)).toBeVisible();
  await shot(page, "coverage-time", info.project.name);
  // Nothing painted lies under the controls above the map or the legend below it.
  await drawn(page);
  const rows = await page.evaluate(() => {
    const own = document.querySelector(".cv-canvas")!, map = (own as unknown as { coverageMap: import("maplibre-gl").Map }).coverageMap, top = own.getBoundingClientRect().top;
    const ys = map.queryRenderedFeatures({ layers: ["cells"], filter: ["==", ["get", "in"], 1] }).flatMap(({ geometry }) => (geometry.type === "Polygon" ? geometry.coordinates[0].map((at) => map.project(at as [number, number]).y) : []));
    const box = (name: string) => document.querySelector(name)!.getBoundingClientRect();
    return { first: top + ys.reduce((min, y) => Math.min(min, y), Infinity), last: top + ys.reduce((max, y) => Math.max(max, y), -Infinity), controls: box(".cv-t2").bottom, legend: box(".cv-leg").top };
  });
  expect(rows.first).toBeGreaterThan(rows.controls - 1);
  expect(rows.last).toBeLessThan(rows.legend + 1);
  await side(page).locator(".ap-utab").filter({ hasText: /^Slow/ }).click();
  await side(page).locator(".cv-row").first().click();
  await expect(side(page).locator(".ap-note").first()).toContainText(/but the fastest takes \d+ min/);
  expect(await noSideScroll(page)).toBe(true);
  expect(errors).toEqual([]);
});

test("in 25 minutes: an area shows the exact time in this minute's traffic, and the chance of keeping the promise", async ({ page }) => {
  const { asked } = await openCoverage(page, `${COV}?view=time`);
  await openRow(page, "Gandhipuram");
  const panel = side(page);
  await expect(panel.locator(".cv-odds")).toContainText(/chance that someone free arrives in time/);
  await expect(panel.locator(".cv-odds")).toContainText("really arrived in 25 min: 4 of 5 jobs, last 90 days");
  await expect(panel.locator("button.cv-person").first()).toContainText("11 min in traffic now");
  const call = asked.find((url) => url.pathname.endsWith("/arrivals"))!;
  expect(call.searchParams.get("ids")).toContain(techId(1));
  expect(call.searchParams.get("from")).toBe("base");
  await expect(panel.locator("button.cv-person").first().locator(".ap-pill")).toHaveText("In time");
});

test("in 25 minutes: another hour uses that hour's own traffic, and says when it has not been measured", async ({ page }) => {
  await openCoverage(page, `${COV}?view=time`);
  const now = parseInt(await kpi(page, /^In 25 min$/).innerText(), 10);
  await page.getByLabel("Time of day").selectOption("18");
  await expect(page).toHaveURL(/hour=18/);
  await expect.poll(async () => parseInt(await kpi(page, /^In 25 min$/).innerText(), 10)).toBeLessThan(now);
  await page.getByLabel("Time of day").selectOption("3");
  await expect(side(page)).toContainText("Traffic at 3 am has not been measured here yet.");
  await page.getByRole("button", { name: "More minutes" }).click();
  await expect(page.getByRole("button", { name: "In 30 min" })).toBeVisible();
  await page.getByRole("button", { name: "Lower goal" }).click();
  await expect(page.getByText("kept 85% of the time")).toBeVisible();
});

test("in 25 minutes: without traffic, road times or jobs it says so instead of making numbers up", async ({ page }) => {
  const coverage = coverageWorld();
  Object.assign(coverage.map.traffic, { configured: false, providers: [], provider: null, measuredAt: null, now: {}, byHour: {} });
  Object.assign(coverage.map.settings, { readyMinutes: null, readyMeasured: { minutes: null, jobs: 0, needed: 10 } });
  coverage.map.travel = { times: {}, pace: null, paceByDistrict: {}, measured: 0 };
  coverage.map.demand.byPlace = {};
  await openCoverage(page, `${COV}?view=time`, { coverage });
  await expect(side(page)).toContainText("No live traffic is connected.");
  await expect(side(page)).toContainText("No road times yet");
  await expect(side(page)).toContainText("How long technicians take to accept and set off is not known yet.");
  await expect(kpi(page, /^In 25 min$/)).toHaveText("—");
  await expect(kpi(page, "Really arrived in 25 min")).toHaveText("—");
  await expect(page.getByText(/Traffic measured/)).toHaveCount(0);
});

test("in 25 minutes: traffic that is set up but not answering, and too few jobs to judge by, are said", async ({ page }, info) => {
  const coverage = coverageWorld();
  Object.assign(coverage.map.traffic, { providers: ["tomtom", "backup"], provider: null, measuredAt: null, now: {}, byHour: {}, problems: [{ provider: "tomtom", reason: "quota", at: "" }, { provider: "backup", reason: "refused", at: "" }] });
  Object.assign(coverage.map.settings, { readyMinutes: null, readyMeasured: { minutes: null, jobs: 3, needed: 10 } });
  await openCoverage(page, `${COV}?view=time`, { coverage });
  await expect(side(page)).toContainText("TomTom says we have used up our limit, and Backup refused our key or account. Times are on an empty road.");
  await expect(side(page)).toContainText("is not known yet (3 of 10 jobs so far). Set it above");
  await expect(page.getByRole("group", { name: "To accept and set off" }).locator("b")).toHaveText("not known");
  await shot(page, "coverage-no-traffic", info.project.name);
  // The moment it answers, the note goes.
  Object.assign(coverage.map.traffic, coverageWorld().map.traffic);
  await page.getByRole("button", { name: "More time to set off" }).click();
  await expect(side(page)).not.toContainText("used up our limit");
  await expect(side(page)).not.toContainText("jobs so far");
});

test("technicians who get no jobs, and those with a very large radius, are named with the reason and a way to put it right", async ({ page }, info) => {
  const coverage = coverageWorld(), people = coverage.map.technicians;
  Object.assign(people[0], { radiusKm: 300 });
  Object.assign(people[1], { can: [], blocked: ["tow_truck_unavailable"], radiusKm: 1000 });
  Object.assign(people[3], { can: [], blocked: ["vehicle_profile_missing"] });
  const { w, errors } = await openCoverage(page, COV, { coverage });
  const panel = side(page);
  // Only the one the map counts makes it look better covered: the other gets no jobs.
  await expect(panel).toContainText("1 technician says they go further than 40 km. If that is not true, the map looks better covered than it is.");
  await expect(page.locator(".cv-kpis .ap-kpi", { hasText: "Technicians based here" })).toContainText("2 more get no jobs");
  await expect(panel.locator(".cv-miss")).toHaveText(/1 technician not on the map · 1 without a confirmed shop · 2 get no jobs · 2 with a very large radius/);
  await shot(page, "coverage-warnings", info.project.name);
  await panel.getByRole("button", { name: "See who" }).click();
  await expect(panel.getByRole("heading", { name: "Technicians to check" })).toBeVisible();
  const list = (name: string) => panel.getByRole("region", { name });
  const row = (name: string, person: string) => list(name).locator(".cv-person", { hasText: person });
  await expect(row("Get no jobs", "Arun Kumar")).toContainText("Their tow truck is marked not available");
  await expect(row("Get no jobs", "Vijay P")).toContainText("No vehicle types saved");
  await expect(list("Get no jobs").locator(".cv-person")).toHaveCount(2);
  await expect(list("Very large radius").locator(".cv-person")).toHaveText([/Arun Kumar.*Goes 1000 km · gets no jobs now/, /Selvam R.*Goes 300 km/]);
  await expect(panel).not.toContainText(/tow_truck|vehicle_profile/);
  await shot(page, "coverage-check", info.project.name);
  expect(await noSideScroll(page)).toBe(true);
  // What counts as unusual is the admin's own number, and it is saved.
  await panel.getByRole("button", { name: "Higher limit" }).click();
  await expect.poll(() => coverage.map.settings.usualRadiusKm).toBe(45);
  expect(w.calls.find((call) => call.path.endsWith("/settings"))?.body).toEqual({ usualRadiusKm: 45 });
  await expect(list("Very large radius").locator(".cv-step b")).toHaveText("45 km");
  expect(errors).toEqual([]);
  await row("Get no jobs", "Vijay P").getByRole("button", { name: "Open record" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/technicians/${techId(4)}`));
});

test("a technician with a very large radius is warned about on their own panel, and nothing is said when every record is fine", async ({ page }) => {
  const coverage = coverageWorld();
  Object.assign(coverage.map.technicians[0], { radiusKm: 300 });
  await openCoverage(page, COV, { coverage });
  await openRow(page, "Pollachi");
  await side(page).locator("button.cv-person", { hasText: "Selvam R" }).click();
  await expect(side(page)).toContainText("300 km is very far. Dispatch offers them jobs anywhere in it, and the map counts all of it as served.");
  coverage.map.technicians = coverage.map.technicians.filter((item) => item.radiusKm < 41 && item.base && item.baseSource === "admin");
  await page.reload();
  await expect(kpi(page, "Technicians based here")).toHaveText(/^\d+$/);
  await expect(side(page).locator(".cv-miss")).toHaveCount(0);
  await expect(side(page)).not.toContainText("further than");
});

test("100% is said only when every place is served", async ({ page }) => {
  const coverage = coverageWorld();
  coverage.map.settings.enough = 1;
  Object.assign(coverage.map.technicians[0], { radiusKm: 400 });
  await openCoverage(page, COV, { coverage });
  await expect(kpi(page, "Reachable")).toHaveText("100%");
  await expect(kpi(page, /^No technician$/)).toHaveText("0");
  // All but a corner of the land: it is not 100%, however close.
  const [lat, lng] = [coverage.map.technicians[0].base!.lat, coverage.map.technicians[0].base!.lng];
  const km = coverage.map.places.map((place) => Math.hypot((place.lat - lat) * 110.574, (place.lng - lng) * 111.32 * Math.cos((lat * Math.PI) / 180))).sort((a, b) => b - a);
  Object.assign(coverage.map.technicians[0], { radiusKm: km[0] - 0.05 });
  await page.reload();
  await expect.poll(() => number(page, /^No technician$/)).toBeGreaterThan(0);
  await expect(kpi(page, "Reachable")).toHaveText("99%");
});

test("the whole map is not stretched to a small piece far away, and choosing it goes there", async ({ page }) => {
  const coverage = coverageWorld();
  await openCoverage(page, COV, { coverage });
  const home = await drawn(page);
  coverage.map.districts.push({ ref: "2", name: "Puducherry", state: "Puducherry", status: "ready", outline: [[[82, 16.5], [82.5, 16.5], [82.5, 17], [82, 17], [82, 16.5]]] });
  coverage.map.places.push({ ref: "999", name: "Yanam", kind: "town", lat: 16.73, lng: 82.21, districtRef: "2" });
  await page.reload();
  const all = await drawn(page);
  expect(Math.abs(all.zoom - home.zoom)).toBeLessThan(0.3);
  expect(all.lat).toBeLessThan(12);
  await choose(page, "State", "Puducherry");
  if (phone(page)) await page.getByRole("button", { name: /^Show \d/ }).click();
  await expect.poll(async () => Math.abs(((await look(page))?.lat ?? 0) - 16.73)).toBeLessThan(0.3);
});

test("a list of thousands opens at once: the first ones are shown and the search finds the rest", async ({ page }) => {
  await openCoverage(page, COV);
  const box = await filters(page);
  await box.getByRole("button", { name: "Area: All areas" }).click();
  const areas = page.getByRole("listbox", { name: "Area" });
  await expect(areas.getByText(/^[\d,]+ more: type to find one$/)).toBeVisible();
  expect(await areas.getByRole("option").count()).toBeLessThan(160);
  await page.getByLabel("Find in area").fill("annur");
  await areas.getByRole("option", { name: /^Annur/ }).first().click();
  await expect(page).toHaveURL(/area=Annur/);
  // The one that is chosen is always in the list, marked.
  await (await filters(page)).getByRole("button", { name: /^Area: Annur/ }).click();
  await expect(areas.getByRole("option", { name: /^Annur/, selected: true })).toBeVisible();
});

test("density: how many technicians are near each place", async ({ page }, info) => {
  await openCoverage(page, COV);
  await page.getByRole("button", { name: "Density" }).click();
  await expect(page.getByText("Technicians within 6 km")).toBeVisible();
  await drawn(page);
  await shot(page, "coverage-density", info.project.name);
});

test("a technician without a shop is named, and the shop can be set on the map", async ({ page }) => {
  const { w, coverage } = await openCoverage(page, COV);
  await side(page).getByRole("button", { name: /1 technician not on the map · 1 without a confirmed shop/ }).click();
  await expect(side(page)).toContainText("Muthu L");
  await expect(side(page)).toContainText("Last seen near Karamadai");
  await side(page).locator(".cv-person", { hasText: "Muthu L" }).getByRole("button", { name: "Set shop" }).click();
  const save = side(page).getByRole("button", { name: "Save this place" });
  await expect(save).toBeDisabled();
  await drawn(page);
  const box = (await page.getByTestId("coverage-map").boundingBox())!;
  await page.getByTestId("coverage-map").click({ position: { x: box.width / 2, y: box.height / 2 } });
  await save.click();
  await expect.poll(() => coverage.map.technicians.find((item) => item.id === techId(7))?.baseSource).toBe("admin");
  const sent = w.calls.find((call) => call.path.endsWith("/base"))!;
  expect(sent.method).toBe("PUT");
  expect(sent.path).toContain(techId(7));
  const { lat, lng } = sent.body as { lat: number; lng: number };
  expect(lat).toBeGreaterThan(10);
  expect(lat).toBeLessThan(11.6);
  expect(lng).toBeGreaterThan(76.4);
  expect(lng).toBeLessThan(77.5);
  await expect(side(page)).not.toContainText("Muthu L");
});

test("until place names arrive nothing is claimed: no numbers, no “no gaps”, and the map shows the district and its technicians", async ({ page }) => {
  const coverage = coverageWorld(), places = coverage.map.places;
  coverage.map.places = [];
  coverage.map.work = { running: true, importing: true, measuringRoads: false, districts: [] };
  await openCoverage(page, `${COV}?state=Tamil+Nadu&district=Coimbatore`, { coverage });
  await expect(page.getByText("Loading place names and borders")).toBeVisible();
  for (const label of ["Reachable", /^No technician$/, /^Too few$/, /^Enough$/, "Technicians based here", "No technician found"]) await expect(kpi(page, label)).toHaveText("—");
  await expect(side(page)).toContainText("Not known yet");
  await expect(page.getByText("No gaps here")).toHaveCount(0);
  await expect.poll(async () => { const view = await look(page); return Boolean(view && !view.moving && view.zoom > 6 && Math.abs(view.lat - 10.8) < 0.7 && Math.abs(view.lng - 77) < 0.5); }).toBe(true);
  coverage.map.work = { running: false, importing: false, measuringRoads: false, districts: [{ ref: "1", name: "Coimbatore", state: "Tamil Nadu", status: "failed", error: "Nominatim did not answer (503)", importedAt: null as unknown as string }] };
  await expect(page.getByText("Nominatim did not answer (503). It is tried again by itself.")).toBeVisible({ timeout: 20_000 });
  // They arrive by themselves: nobody has to reload the page.
  coverage.map.places = places;
  await expect(page.locator(".cv-wait")).toHaveCount(0, { timeout: 20_000 });
  await drawn(page);
  await expect.poll(() => number(page, /^Enough$/)).toBeGreaterThan(0);
});

test("the map's library is fetched only by someone who opens the map", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => { if (/maplibre|mapEngine/i.test(request.url())) asked.push(request.url()); });
  await openCoverage(page, "/admin/technicians");
  await ready(page);
  expect(asked).toEqual([]);
  await page.goto(COV);
  await drawn(page);
  expect(asked.length).toBeGreaterThan(0);
});

test("a server problem shows an error with a way to try again", async ({ page }) => {
  let broken = true;
  await openCoverage(page, COV, { fail: () => broken });
  await expect(page.getByText("Could not load this. Try again.")).toBeVisible({ timeout: 30_000 });
  broken = false;
  await page.getByRole("button", { name: /try again/i }).click();
  await expect(page.getByTestId("coverage-page")).toBeVisible();
});

test("find technicians: Google Maps opens for this place and service, and who was spoken to is added", async ({ page }, info) => {
  const { w, coverage } = await openCoverage(page, `${COV}?service=towing`);
  await openRow(page, "Annur");
  await side(page).getByRole("button", { name: "Find technicians here" }).click();
  const link = side(page).getByRole("link", { name: "Search on Google Maps" });
  expect(new URL((await link.getAttribute("href"))!).searchParams.get("query")).toBe("Towing service near Annur, Coimbatore");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await shot(page, "coverage-find", info.project.name);
  await side(page).getByRole("button", { name: "Add someone I spoke to" }).click();
  const dialog = page.getByTestId("add-prospect");
  await expect(dialog.getByRole("button", { name: "Towing" })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled();
  await dialog.getByLabel("Their name").fill("Gunasekar P");
  await dialog.getByLabel("Mobile number").fill("90000 00001");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toContainText("already in Prospects");
  await dialog.getByLabel("Mobile number").fill("90000 00077");
  await dialog.getByLabel("How far they go (km)").fill("25");
  await dialog.getByRole("button", { name: "Flatbed" }).click();
  await shot(page, "coverage-add", info.project.name);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  expect(w.calls.filter((call) => call.path.endsWith("/prospects")).at(-1)?.body).toMatchObject({ name: "Gunasekar P", phone: "90000 00077", radiusKm: 25, services: ["towing"], towTrucks: ["flatbed"], outcome: "interested", placeRef: placeNamed("Annur")[0] });
  await expect(side(page).getByRole("link", { name: /3 prospects in Annur/ })).toBeVisible();
  expect(coverage.prospects).toHaveLength(6);
});

test("prospects: every stage with its count, the filters, and who to call today", async ({ page }, info) => {
  const { errors } = await openCoverage(page, "/admin/prospects");
  await expect(page.getByText("3 people we are talking to · 1 to call today · 1 joined")).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Prospects" });
  for (const [name, n] of [["All open", 3], ["Call today", 1], ["To call", 1], ["Called", 1], ["Interested", 1], ["Sign-up sent", 0], ["Joined", 1], ["Not interested", 1]] as const) await expect(tabs.getByRole("button", { name: new RegExp(`^${name}`) }).locator("i")).toHaveText(String(n));
  const table = page.getByTestId("prospects-table");
  await expect(table.getByRole("row", { name: "Rajkumar S" })).toContainText("Goes 25 km");
  await tabs.getByRole("button", { name: /^Not interested/ }).click();
  await expect(table.getByRole("row", { name: "Do not call" })).toContainText("Hidden");
  await tabs.getByRole("button", { name: /^All open/ }).click();
  await page.getByRole("button", { name: "Area: All areas" }).click();
  const areas = page.getByRole("listbox", { name: "Area" });
  await expect(areas.getByRole("option", { name: /^Annur/ }).locator("span")).toHaveText("2");
  await areas.getByRole("option", { name: /^Not set/ }).click();
  await expect(page).toHaveURL(/area=Not/);
  await expect(table.getByRole("row", { name: "Sundar EV" })).toBeVisible();
  await expect(table.getByRole("row", { name: "Mani T" })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(table.getByRole("row", { name: "Mani T" })).toBeVisible();
  await shot(page, "prospects", info.project.name);
  expect(await noSideScroll(page)).toBe(true);
  expect(errors).toEqual([]);
});

test("one prospect: call, note how it went, and the link is sent from the admin's own chat", async ({ page }, info) => {
  const { w, coverage } = await openCoverage(page, "/admin/prospects");
  await page.getByTestId("prospects-table").getByRole("row", { name: "Rajkumar S" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/prospects/${techId(101)}`));
  const panel = page.getByTestId("prospect-panel");
  await expect(panel.getByRole("link", { name: "Call" })).toHaveAttribute("href", "tel:9000000001");
  await expect(panel).toContainText("Met at the shop");
  await shot(page, "prospect", info.project.name);
  await panel.getByLabel("Note").fill("Wants to know about payment");
  await panel.getByRole("button", { name: "Call back later" }).click();
  await expect.poll(() => coverage.prospects[0].stage).toBe("called");
  expect(w.calls.filter((call) => call.path.endsWith("/calls")).at(-1)?.body).toEqual({ outcome: "call_back", note: "Wants to know about payment" });
  await expect(panel).toContainText("Asked to call back");
  const link = panel.getByRole("link", { name: "Send sign-up link" });
  const href = new URL((await link.getAttribute("href"))!);
  expect(href.host + href.pathname).toBe("wa.me/919000000001");
  expect(href.searchParams.get("text")).toMatch(/Hello Rajkumar S.*\/technician\/register\/form$/);
  await page.context().route(/wa\.me/, (route) => route.fulfill({ contentType: "text/html", body: "chat" }));
  const [chat] = await Promise.all([page.context().waitForEvent("page"), link.click()]);
  await chat.close();
  await expect.poll(() => coverage.prospects[0].stage).toBe("sent");
});

test("don't call again asks first, then the number is gone for everyone", async ({ page }) => {
  const { coverage } = await openCoverage(page, `/admin/prospects/${techId(102)}`);
  const panel = page.getByTestId("prospect-panel");
  await panel.getByRole("button", { name: "Don’t call again" }).click();
  const ask = panel.getByRole("alertdialog");
  await ask.getByRole("button", { name: "Keep" }).click();
  expect(coverage.prospects[1].stage).toBe("called");
  await panel.getByRole("button", { name: "Don’t call again" }).click();
  await ask.getByRole("button", { name: "Delete and don’t call" }).click();
  await expect.poll(() => coverage.prospects[1].stage).toBe("dnc");
  await expect(panel).toContainText("They asked us not to call again.");
  await expect(panel.getByRole("link", { name: "Call" })).toHaveCount(0);
  await expect(panel.getByRole("link", { name: "Send sign-up link" })).toHaveCount(0);
  await expect(panel).not.toContainText("Mani");
});

test("someone who joined leads to their record, and the side bar knows both pages", async ({ page }) => {
  const { w } = await openCoverage(page, `/admin/prospects/${techId(103)}`);
  w.navCounts = { ...w.navCounts, prospects: 3 } as typeof w.navCounts;
  await expect(page.getByTestId("prospect-panel")).toContainText("moved to Joined by itself");
  await page.getByTestId("prospect-panel").getByRole("button", { name: "Open record" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/technicians/${techId(2)}`));
  if (phone(page)) await page.getByRole("button", { name: /menu/i }).first().click();
  await page.getByRole("link", { name: "Coverage map" }).click();
  await expect(page.getByTestId("coverage-page")).toBeVisible();
});

test("technicians: state, district and area with counts, one tap to the next level, and the map follows", async ({ page }, info) => {
  const asked: URLSearchParams[] = [];
  const also = (path: string, url: URL) => {
    if (path !== "/api/admin/portal/technicians") return null;
    asked.push(url.searchParams);
    const place = { state: "Tamil Nadu", district: "Coimbatore", area: "Peelamedu" };
    const chosen = url.searchParams.get("district");
    return {
        counts: { all: chosen ? 1 : 3, on_duty: 1, on_job: 0, offline: 0, hidden: 0, needs_look: 0 }, total: 1, page: 1, limit: 20, totalPages: 1,
        facets: { states: [{ value: "Tamil Nadu", count: 2 }, { value: "Not set", count: 1 }], districts: [{ value: "Coimbatore", count: 1 }, { value: "Tiruppur", count: 1 }], areas: [{ value: "Peelamedu", count: 1 }], services: [{ value: "towing", count: 2 }, { value: "flat-tire", count: 1 }], totals: { states: 3, districts: 2, areas: 1, services: 3 } },
        rows: [{ id: techId(2), name: "Arun Kumar", owner: null, phoneMasked: null, area: "peelamedu", place, baseSource: "admin", radiusKm: 12, services: ["towing"], vehicles: ["car"], now: { state: "free" }, hidden: false, jobs30: 4, onTimeRate: 1, rating: 4.8, reviews: 2, acceptRate: 1, offers30: 2, onDutyTodayMinutes: 30, dues: 0, joinedAt: null, needsLook: false },
          { id: techId(7), name: "Muthu L", owner: null, phoneMasked: null, area: null, place: { state: "Not set", district: "Not set", area: "Not set" }, baseSource: "none", radiusKm: null, services: [], vehicles: [], now: { state: "offline", lastSeenAt: null }, hidden: false, jobs30: 0, onTimeRate: null, rating: null, reviews: 0, acceptRate: null, offers30: 0, onDutyTodayMinutes: 0, dues: 0, joinedAt: null, needsLook: false }],
    };
  };
  await openCoverage(page, "/admin/technicians", { also });
  const table = page.getByTestId("technicians-table");
  await expect(table.getByRole("row", { name: "Arun Kumar" })).toContainText("Coimbatore · 12 km");
  await expect(table.getByRole("row", { name: "Muthu L" })).toContainText("Set the shop");
  await page.getByRole("button", { name: "State: All states" }).click();
  const states = page.getByRole("listbox", { name: "State" });
  await expect(states.getByRole("option").locator("span")).toHaveText(["3", "2", "1"]);
  await page.keyboard.press("Escape");
  await shot(page, "technicians-by-place", info.project.name);
  await page.locator(".cv-chip", { hasText: "Tamil Nadu" }).click();
  await expect(page).toHaveURL(/state=Tamil/);
  await page.locator(".cv-chip", { hasText: "Coimbatore" }).click();
  await expect(page).toHaveURL(/district=Coimbatore/);
  await expect.poll(() => asked.at(-1)?.get("district")).toBe("Coimbatore");
  await expect(page.getByText("1 technician in Coimbatore · 1 on duty now")).toBeVisible();
  await page.getByRole("button", { name: "Service: All services" }).click();
  await page.getByRole("listbox", { name: "Service" }).getByRole("option", { name: /^Towing/ }).click();
  await expect.poll(() => asked.at(-1)?.get("service")).toBe("towing");
  expect(await noSideScroll(page)).toBe(true);
  await page.getByRole("button", { name: "See on map" }).click();
  await expect(page).toHaveURL(/\/admin\/coverage\?state=Tamil\+Nadu&district=Coimbatore&service=towing/);
  await page.goBack();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).not.toHaveURL(/district=/);
});

test("from Customers, a link opens Find technicians for that area at once", async ({ page }) => {
  const { errors } = await openCoverage(page, `${COV}?find=${placeNamed("Annur")[0]}`);
  await expect(side(page).getByRole("heading", { name: "Find technicians" })).toBeVisible();
  await expect(side(page)).toContainText("Annur, Coimbatore");
  await expect(side(page).getByRole("link", { name: "Search on Google Maps" })).toBeVisible();
  await side(page).getByRole("button", { name: "Back" }).click();
  await expect(side(page)).toContainText("Annur");
  expect(errors).toEqual([]);
});

test("a link to an area the map no longer has says so, and goes back to the list", async ({ page }) => {
  const { errors } = await openCoverage(page, `${COV}?find=no-such-place`);
  await expect(side(page)).toContainText("Not in this view");
  await side(page).getByRole("button", { name: "Back" }).click();
  await expect(side(page).locator(".ap-utab").first()).toBeVisible();
  expect(errors).toEqual([]);
});
