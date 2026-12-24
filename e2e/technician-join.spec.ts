import { expect, test, type Page } from "@playwright/test";

import { onPhone } from "./fixtures/layout";

import { fakeSocketServer } from "./fixtures/technicianPortal";

// Technician sign-up starts with a call: the team's number, or four details and a call back. Our API is
// answered here, shaped as resqnowbackend/routes/technicianJoin.js sends it.

const SHOTS = process.env.LOGIN_SHOTS_DIR;
const PLACE = { display_name: "Cross Cut Road, Gandhipuram, Coimbatore, Tamil Nadu, 641012, India", address: { suburb: "Gandhipuram", city: "Coimbatore", postcode: "641012" } };
type Answer = { status: number } | "unreachable";

async function open(page: Page, path = "/technician/register", { lang = "", place = PLACE as unknown }: { lang?: string; place?: unknown } = {}) {
  const errors: string[] = [];
  const sent: Record<string, unknown>[] = [];
  const state: { answer?: Answer } = {};
  page.on("pageerror", (error) => errors.push(error.message));
  await fakeSocketServer(page);
  await page.addInitScript((language) => { if (language) window.localStorage.setItem("resqnow_technician_language", language); }, lang);
  await page.route(/\/api\//, async (route) => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith("/api/")) return route.fallback();
    const json = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/api/technicians/join") {
      sent.push(JSON.parse(route.request().postData() || "{}"));
      if (state.answer === "unreachable") return route.abort("internetdisconnected");
      return json(state.answer?.status ?? 202, { ok: true });
    }
    if (url.pathname === "/api/public/reverse-geocode") return place ? json(200, place) : json(502, { error: "down" });
    return json(200, {});
  });
  await page.goto(path);
  await expect(page.locator("h1.text-red-600")).toHaveCount(0);
  return { errors, sent, answerWith: (next?: Answer) => { state.answer = next; } };
}

const screen = (page: Page) => page.getByTestId("technician-join");
const go = (page: Page) => screen(page).locator("button.lg-go");
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null)));
  });
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-join-${name}.png`, fullPage: true });
}

test("sign-up opens the call page, not the long form; four details are sent and it says what happens next", async ({ page }) => {
  const { errors, sent } = await open(page);
  const s = screen(page);
  await expect(s.getByRole("heading", { level: 1, name: "Join ResQNow as a partner" })).toBeVisible();
  await expect(s.getByRole("link", { name: "Call ResQNow team" })).toHaveAttribute("href", "tel:+919566510080");
  if (onPhone()) await expect(s).toContainText("+91 95665 10080");
  else await expect(s).not.toContainText("95665");
  await expect(s.getByText("Aadhaar")).toHaveCount(0);
  await expect(page.locator("header, footer")).toHaveCount(0);
  await expect(s.locator("input")).toHaveCount(3);
  await expect(s.locator(".lgj-services button")).toHaveCount(8);
  for (const picture of await s.locator(".lgj-services img").all()) await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  for (const target of await s.locator("a, button").all()) expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await sideways(page)).toBe(0);
  await shot(page, "1-form");

  await s.getByLabel("Your name").fill("Senthil Kumar");
  await s.getByLabel("Mobile number").fill("+91 98765-43210");
  await expect(s.getByLabel("Mobile number")).toHaveValue("98765 43210");
  await s.getByRole("button", { name: "Towing" }).click();
  await s.getByRole("button", { name: "Battery" }).click();
  await s.getByRole("button", { name: "Fuel" }).click();
  await s.getByRole("button", { name: "Fuel" }).click();
  await expect(s.getByRole("button", { name: "Towing" })).toHaveAttribute("aria-pressed", "true");
  await expect(s.getByRole("button", { name: "Fuel" })).toHaveAttribute("aria-pressed", "false");
  await s.getByLabel("Or type area, town or pincode").fill("Annur");
  await go(page).click();

  await expect(s.getByRole("heading", { level: 1, name: "Details sent" })).toBeFocused();
  await expect(s).toContainText("The ResQNow team will call you on +91 98765 43210.");
  await expect(s.locator(".lgj-you")).toContainText("Towing, Battery");
  await expect(s.locator(".lgj-you")).toContainText("Annur");
  await expect(s).toContainText("We send you the full sign-up form on WhatsApp");
  expect(sent).toEqual([{ name: "Senthil Kumar", phone: "9876543210", services: ["towing", "battery"], area: "Annur", lat: null, lng: null, language: "en" }]);
  expect(await sideways(page)).toBe(0);
  await shot(page, "2-sent");

  // A mistake can be put right: everything is still there, and it is sent again.
  await s.getByRole("button", { name: "Something wrong? Change my details" }).click();
  await expect(s.getByLabel("Your name")).toHaveValue("Senthil Kumar");
  await s.getByLabel("Mobile number").fill("9000000001");
  await go(page).click();
  await expect(s).toContainText("+91 90000 00001");
  expect(sent[1]).toMatchObject({ phone: "9000000001", services: ["towing", "battery"] });
  expect(errors).toEqual([]);
});

test("each missing detail says what to do, and nothing is sent", async ({ page }) => {
  const { sent } = await open(page);
  const s = screen(page);
  await go(page).click();
  for (const line of ["Enter your name.", "Enter your 10-digit mobile number.", "Choose at least one service.", "Tell us where you work."]) await expect(s.getByText(line)).toBeVisible();
  await expect(s.getByLabel("Your name")).toBeFocused();
  await expect(s.getByLabel("Your name")).toHaveAttribute("aria-invalid", "true");
  await shot(page, "3-missing");
  await s.getByLabel("Your name").fill("Senthil");
  await expect(s.getByText("Enter your name.")).toHaveCount(0);
  await s.getByLabel("Mobile number").fill("12345");
  await go(page).click();
  await expect(s.getByLabel("Mobile number")).toBeFocused();
  expect(sent).toEqual([]);
});

test("use my location fills in the place; it can be changed to a typed area", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 11.018, longitude: 76.972 });
  const { sent } = await open(page);
  const s = screen(page);
  await s.getByLabel("Your name").fill("Senthil");
  await s.getByLabel("Mobile number").fill("9876543210");
  await s.getByRole("button", { name: "Flat tyre" }).click();
  await s.getByRole("button", { name: "Use my location" }).click();
  await expect(s.locator(".lgj-place div")).toHaveText("GandhipuramCoimbatore 641012");
  await shot(page, "4-place");
  await go(page).click();
  await expect(s.getByRole("heading", { name: "Details sent" })).toBeVisible();
  expect(sent[0]).toMatchObject({ area: "Gandhipuram, Coimbatore 641012", lat: 11.018, lng: 76.972 });
  await s.getByRole("button", { name: "Something wrong? Change my details" }).click();
  await s.getByRole("button", { name: "Change", exact: true }).click();
  await expect(s.getByLabel("Or type area, town or pincode")).toBeFocused();
  await s.getByLabel("Or type area, town or pincode").fill("641653");
  await go(page).click();
  await expect(s.locator(".lgj-you")).toContainText("641653");
  expect(sent[1]).toMatchObject({ area: "641653", lat: null, lng: null });
});

test("location refused: it says so and the area can be typed; a spot without an address is still sent", async ({ page, context }) => {
  await context.clearPermissions();
  await page.addInitScript(() => {
    const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    (window as unknown as { refuse: boolean }).refuse = true;
    navigator.geolocation.getCurrentPosition = (ok, bad, options) => {
      if (!(window as unknown as { refuse: boolean }).refuse) return real(ok, bad, options);
      bad?.({ code: 1, message: "denied", PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError);
    };
  });
  const { sent } = await open(page, undefined, { place: null });
  const s = screen(page);
  await s.getByRole("button", { name: "Use my location" }).click();
  await expect(s.getByRole("alert")).toContainText("We could not find your location. Type your area below.");
  await expect(s.getByLabel("Or type area, town or pincode")).toBeVisible();

  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 11.2, longitude: 77.1 });
  await page.evaluate(() => { (window as unknown as { refuse: boolean }).refuse = false; });
  await s.getByRole("button", { name: "Use my location" }).click();
  await expect(s.locator(".lgj-place")).toContainText("Location found");
  await s.getByLabel("Your name").fill("Senthil");
  await s.getByLabel("Mobile number").fill("9876543210");
  await s.getByRole("button", { name: "Towing" }).click();
  await go(page).click();
  await expect(s.getByRole("heading", { name: "Details sent" })).toBeVisible();
  expect(sent[0]).toMatchObject({ area: "", lat: 11.2, lng: 77.1 });
});

test("no internet, too many tries and a server problem each say so; nothing typed is lost", async ({ page }) => {
  const { answerWith } = await open(page);
  const s = screen(page);
  await s.getByLabel("Your name").fill("Senthil");
  await s.getByLabel("Mobile number").fill("9876543210");
  await s.getByRole("button", { name: "Towing" }).click();
  await s.getByLabel("Or type area, town or pincode").fill("Annur");
  for (const [answer, line] of [["unreachable", "No internet"], [{ status: 429 }, "Too many tries"], [{ status: 503 }, "We could not send your details"]] as [Answer, string][]) {
    answerWith(answer);
    await go(page).click();
    await expect(s.getByRole("alert")).toContainText(line);
  }
  await expect(s.getByLabel("Your name")).toHaveValue("Senthil");
  answerWith(undefined);
  await go(page).click();
  await expect(s.getByRole("heading", { name: "Details sent" })).toBeVisible();
});

for (const [lang, title, button, sentTitle] of [
  ["ta", "ResQNow பார்ட்னராகச் சேருங்கள்", "என்னை அழைக்கச் சொல்லுங்கள்", "விவரங்கள் அனுப்பப்பட்டன"],
  ["hi", "ResQNow के पार्टनर बनें", "मुझे कॉल करें", "जानकारी भेज दी गई"],
]) {
  test(`the page speaks ${lang}, nothing is cut off, and the office is told the language`, async ({ page }) => {
    const { sent } = await open(page, undefined, { lang });
    const s = screen(page);
    await expect(s.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(go(page)).toContainText(button);
    expect(await sideways(page)).toBe(0);
    const cut = await s.locator(".lgj-services button, .lgj-call, .lgj-gps, .lg-go").evaluateAll((items) => items.filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent));
    expect(cut).toEqual([]);
    await shot(page, `5-${lang}`);
    await s.locator("input").nth(0).fill("Senthil");
    await s.locator("input").nth(1).fill("9876543210");
    await s.locator(".lgj-services button").first().click();
    await s.locator("input").nth(2).fill("Annur");
    await go(page).click();
    await expect(s.getByRole("heading", { level: 1, name: sentTitle })).toBeVisible();
    expect(await sideways(page)).toBe(0);
    await shot(page, `6-${lang}-sent`);
    expect(sent[0]).toMatchObject({ language: lang });
  });
}

test("every sign-up link opens it; the back arrow returns; the long form has its own address", async ({ page }) => {
  await open(page, "/technician/login");
  await page.getByRole("link", { name: "Join as a partner" }).click();
  await expect(page).toHaveURL(/\/technician\/register$/);
  await expect(screen(page)).toBeVisible();
  await screen(page).getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/technician\/login$/);

  await page.goto("/technician/landing");
  if (onPhone()) {
    const links = page.locator('a[href^="/technician/register"]');
    await expect(links.first()).toBeVisible();
    for (const href of await links.evaluateAll((items) => items.map((item) => item.getAttribute("href")))) expect(href).toBe("/technician/register");
  } else {
    // The website's page for technicians has the same four details on it.
    await expect(page).toHaveURL(/\/technicians$/);
    await expect(page.getByTestId("join-form")).toBeVisible();
  }

  await page.goto("/technician/register/form");
  await expect(page.getByLabel("Or find your shop")).toBeVisible();
  await expect(screen(page)).toHaveCount(0);
});
