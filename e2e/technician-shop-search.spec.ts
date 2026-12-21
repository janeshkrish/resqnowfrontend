import { expect, test, type Page } from "@playwright/test";
import { noSideScroll, openPortal, shot } from "./fixtures/adminPortal";
import { fakeSocketServer } from "./fixtures/technicianPortal";
import { serveTestMap } from "./fixtures/testMap";

// Finding a technician's shop by its name ("MS Towing"), like a Google search, in the admin
// portal's Add technician form and in the technician sign-up. Our server answers from Google
// Places (provider=google), or from TomTom when Google is not set up, shaped as
// resqnowbackend/services/locationProviderService.js sends them.

const MS_TOWING = {
  id: "ChIJ-ms-towing", name: "MS Towing", label: "MS Towing, Trichy Road, Singanallur, Coimbatore 641005, Tamil Nadu",
  address: "Trichy Road, Singanallur, Coimbatore 641005, Tamil Nadu", lat: 10.999, lng: 77.021,
  category: "Towing service", provider: "google", distanceMeters: 4214,
};
const FAR_TOWING = {
  id: "ChIJ-ms-towing-far", name: "MS Towing Services", label: "MS Towing Services, SH-96, Chennimalai 638051, Tamil Nadu",
  address: "SH-96, Chennimalai 638051, Tamil Nadu", lat: 11.16, lng: 77.6,
  category: "Towing service", provider: "google", distanceMeters: 61000,
};
const TOMTOM_TOWING = { ...MS_TOWING, id: "IN/POI/p0/901", category: "repair facility", provider: "tomtom" };

/** Answers the place search like our server, and keeps every address the page asked. */
async function answerShopSearch(page: Page, { googleWorks = true } = {}) {
  const asked: URL[] = [];
  await page.route((url) => url.pathname === "/api/public/location-search", (route) => {
    const url = new URL(route.request().url());
    asked.push(url);
    const typed = (url.searchParams.get("q") ?? "").toLowerCase();
    const provider = url.searchParams.get("provider");
    if (provider === "google" && !googleWorks) {
      return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Google place search is not configured.", code: "provider_not_configured" }) });
    }
    const found = typed.startsWith("ms");
    const results = provider === "google" ? (found ? [MS_TOWING, FAR_TOWING] : []) : (found ? [TOMTOM_TOWING] : []);
    return route.fulfill({ contentType: "application/json", body: JSON.stringify({ provider, results }) });
  });
  await page.route((url) => url.pathname === "/api/public/reverse-geocode", (route) => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ display_name: "Trichy Road, Singanallur, Coimbatore, Tamil Nadu, 641005", address: { suburb: "Singanallur", city: "Coimbatore", county: "Coimbatore", state: "Tamil Nadu", postcode: "641005" } }),
  }));
  return asked;
}

const near = (url: URL | undefined) => ({ provider: url?.searchParams.get("provider"), near: url?.searchParams.get("near"), lat: url?.searchParams.get("lat"), lng: url?.searchParams.get("lng") });

test("admin portal: a shop is found by its name, nearest first, and picking it places the pin and fills the empty shop name", async ({ page }, info) => {
  const { errors } = await openPortal(page, "/admin/technicians/new");
  const asked = await answerShopSearch(page);
  const f = page.getByTestId("technician-form");
  const search = f.getByLabel("Find the shop");
  await expect(search).toHaveAttribute("placeholder", "Shop name or address, for example MS Towing");

  await search.fill("ms towing");
  const options = f.getByRole("option");
  await expect(options).toHaveCount(2);
  await expect(options.nth(0)).toContainText("MS Towing");
  await expect(options.nth(0)).toContainText("Towing service · 4.2 km · Trichy Road, Singanallur, Coimbatore 641005, Tamil Nadu");
  await expect(options.nth(1)).toContainText("MS Towing Services");
  await expect(options.nth(1)).toContainText("Towing service · 61 km · SH-96, Chennimalai 638051, Tamil Nadu");
  await expect(f.getByTestId("google-credit")).toHaveText("Powered by Google");
  // Asked from Google once, around Coimbatore while there is no pin yet.
  expect(asked.map((url) => url.searchParams.get("q"))).toEqual(["ms towing"]);
  expect(near(asked.at(-1))).toEqual({ provider: "google", near: "50", lat: "11.017", lng: "76.956" });
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "shop-search-results", info.project.name);

  await options.nth(0).click();
  await expect(f.getByTestId("pin-found")).toContainText("10.999, 77.021");
  await expect(f.getByTestId("pin-found")).toContainText("641005");
  await expect(f.getByLabel("Shop name")).toHaveValue("MS Towing");
  await expect(f.getByLabel("Full address")).toHaveValue("Trichy Road, Singanallur, Coimbatore 641005, Tamil Nadu");
  await expect(f.getByLabel("State")).toHaveValue("Tamil Nadu");
  await expect(search).toHaveValue("");
  await expect(options).toHaveCount(0);

  // A shop name already typed is kept, and the next search looks around the pin.
  await f.getByLabel("Shop name").fill("Mani Towing Services");
  await search.fill("ms tow");
  await expect(options).toHaveCount(2);
  expect(near(asked.at(-1))).toEqual({ provider: "google", near: "50", lat: "10.999", lng: "77.021" });
  await options.nth(0).click();
  await expect(f.getByLabel("Shop name")).toHaveValue("Mani Towing Services");

  // Nothing found says what to do instead.
  await search.fill("zzqx garage");
  await expect(f.getByText("Nothing found. Try the shop's area or town, or tap the map to place the pin.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("admin portal: when Google is not set up, TomTom answers instead, without the Google credit", async ({ page }) => {
  const { errors } = await openPortal(page, "/admin/technicians/new");
  const asked = await answerShopSearch(page, { googleWorks: false });
  const f = page.getByTestId("technician-form");
  await f.getByLabel("Find the shop").fill("ms towing");
  const options = f.getByRole("option");
  await expect(options).toHaveCount(1);
  await expect(options.nth(0)).toContainText("Repair facility · 4.2 km · Trichy Road, Singanallur, Coimbatore 641005, Tamil Nadu");
  await expect(f.getByTestId("google-credit")).toHaveCount(0);
  expect(asked.map((url) => url.searchParams.get("provider"))).toEqual(["google", "tomtom"]);
  await options.nth(0).click();
  await expect(f.getByTestId("pin-found")).toContainText("10.999, 77.021");
  expect(errors).toEqual([]);
});

test("admin portal: when search is down, it says so and the map still places the pin", async ({ page }) => {
  const { errors } = await openPortal(page, "/admin/technicians/new");
  await page.route((url) => url.pathname === "/api/public/location-search", (route) => route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ error: "Location search provider failed." }) }));
  const f = page.getByTestId("technician-form");
  await f.getByLabel("Find the shop").fill("ms towing");
  await expect(f.getByText("Search is not working just now. Tap the map to place the pin.")).toBeVisible();
  await expect(f.getByRole("option")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("technician sign-up: the shop is found by its name, the pin goes there and can still be dragged", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await fakeSocketServer(page);
  await page.route(/\/api\//, (route) => {
    if (!new URL(route.request().url()).pathname.startsWith("/api/")) return route.fallback();
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  await serveTestMap(page);
  const asked = await answerShopSearch(page);
  await page.goto("/technician/register/form");
  await expect(page.locator("h1.text-red-600")).toHaveCount(0);

  const search = page.getByLabel("Or find your shop");
  await search.scrollIntoViewIfNeeded();
  await expect(search).toHaveAttribute("placeholder", "Shop name or address, for example MS Towing");
  await search.fill("ms towing");
  const options = page.getByRole("listbox", { name: "Places found" }).getByRole("option");
  await expect(options).toHaveCount(2);
  await expect(options.nth(0)).toContainText("MS Towing");
  await expect(options.nth(0)).toContainText("Towing service · 4.2 km · Trichy Road, Singanallur, Coimbatore 641005, Tamil Nadu");
  await expect(page.getByTestId("google-credit")).toHaveText("Powered by Google");
  expect(near(asked.at(-1))).toEqual({ provider: "google", near: "50", lat: "11.017", lng: "76.956" });
  expect(await noSideScroll(page)).toBe(true);

  await options.nth(0).click();
  await expect(options).toHaveCount(0);
  await expect(search).toHaveValue("");
  // The pin is on the shop, the address filled in, and the pin can still be dragged to fine-tune.
  const marker = page.locator(".leaflet-marker-icon");
  await expect(marker).toHaveCount(1);
  await expect(marker).toHaveClass(/leaflet-marker-draggable/);
  await expect(page.getByText("Full Address", { exact: true })).toBeVisible();
  await expect(page.getByRole("paragraph").filter({ hasText: "Trichy Road, Singanallur, Coimbatore, Tamil Nadu, 641005" })).toBeVisible();
  await expect(page.getByLabel(/^Full Address/)).toHaveValue("Trichy Road, Singanallur, Coimbatore, Tamil Nadu, 641005");
  await expect(page.getByText("Pincode", { exact: true }).locator("..")).toContainText("641005");
  await expect(page.getByLabel(/^State/)).toHaveValue("Tamil Nadu");

  // A second search looks around the pin.
  await search.fill("ms tow");
  await expect(options).toHaveCount(2);
  expect(near(asked.at(-1))).toEqual({ provider: "google", near: "50", lat: "10.999", lng: "77.021" });
  expect(errors).toEqual([]);
});
