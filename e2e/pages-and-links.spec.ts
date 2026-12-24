import { expect, test, type Page } from "@playwright/test";
import { iso, noSideScroll, openPortal } from "./fixtures/adminPortal";
import { onPhone } from "./fixtures/layout";

// Pages that were cut off, led nowhere or said something untrue (the QA checklist), opened as a visitor would.

/** A visitor, or a customer who is signed in. Every request is answered here. */
async function openPage(page: Page, path: string, { signedIn = false } = {}) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (signedIn) await page.addInitScript(() => localStorage.setItem("resqnow_user_token", "e2e-customer-token"));
  await page.route((url) => url.hostname === "api.e2e.test", (route) => {
    const p = new URL(route.request().url()).pathname;
    const reply = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (p === "/api/auth/me") return signedIn ? reply(200, { id: 41, name: "Asha", email: "asha@example.test", phone: "9876543210", isVerified: true }) : reply(401, {});
    if (p.startsWith("/api/service-requests/")) return reply(404, { error: "Request not found" });
    return reply(200, {});
  });
  await page.goto(path);
  return errors;
}

test("Why ResQNow fits the screen, with every word and button on it", async ({ page }) => {
  const errors = await openPage(page, "/why-resqnow");
  const main = page.locator("main");
  await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
  // Something hidden by "overflow: hidden" does not scroll, so the words and buttons are measured too.
  const outside = await main.evaluate((node) => [...node.querySelectorAll("h1, h2, h3, p, a, button")]
    .filter((item) => { const box = item.getBoundingClientRect(); return box.width > 0 && (box.left < -1 || box.right > document.documentElement.clientWidth + 1); })
    .map((item) => item.textContent?.trim().slice(0, 60)));
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test("the emergency page says that nothing has been sent, and offers two numbers", async ({ page }) => {
  await openPage(page, "/emergency");
  if (!onPhone()) {
    // A computer opens the request itself: nothing is sent before its last step, and the numbers to call come first.
    await expect(page).toHaveURL(/\/request-service\/emergency$/);
    await expect(page.getByText("If anyone is hurt, call 112 or 108 first. Then send for us.")).toBeVisible();
    await expect(page.getByTestId("request-send")).toHaveCount(0);
    return;
  }
  await expect(page.getByText("Your request is not sent yet.")).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Call ResQNow" })).toHaveAttribute("href", "tel:+919566510080");
  await expect(page.getByRole("link", { name: "Someone is hurt: call 112" })).toHaveAttribute("href", "tel:112");
});

test("a tracking link to a request that does not exist says so and leads home", async ({ page }) => {
  await openPage(page, "/request-service-tracking/00000000-0000-4000-8000-000000000000", { signedIn: true });
  await expect(page.getByRole("heading", { name: "Request not found" })).toBeVisible();
  await page.getByRole("link", { name: "Go to home" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("the Terms of Service show the day they were last changed, not today", async ({ page }) => {
  await openPage(page, "/terms-of-service");
  await expect(page.getByText("Last updated: 23 February 2026")).toBeVisible();
});

test("the sign-up fields can be found by their names", async ({ page }) => {
  await openPage(page, "/register");
  for (const name of [/^(full )?name/i, /^email/i, /^password/i]) await expect(page.getByRole("textbox", { name }).or(page.getByLabel(name)).first()).toBeVisible();
});

for (const path of ["/about", "/technician/login"]) {
  test(`no link at the bottom of ${path} goes nowhere`, async ({ page }) => {
    await openPage(page, path);
    await page.locator("a[href]").first().waitFor();
    await page.waitForLoadState("networkidle");
    expect(await page.locator('a[href="#"], a[href=""], a:not([href])').count()).toBe(0);
  });
}

test("Page Visit fits a laptop screen: only its table scrolls sideways", async ({ page }) => {
  const visit = {
    id: "v1", ip_address: "2401:4900:1c2b:8a11:0000:0000:0000:0001", page_visited: "/request-service/flat-tire-repair/commercial", previous_page: "/services",
    time_spent_seconds: 185, device: "Mobile", browser: "Chrome Mobile", location: "Coimbatore, Tamil Nadu, India", session_id: "0b2f6c1e-6a39-4c1f-9a0b-0f8a7e1d2c3b",
    user_name: "Asha Lakshmi Narayanan", user_email: "asha.lakshmi.narayanan@example.test", user_phone: "9876543210", user_role: "user", created_at: iso(-60_000),
  };
  await openPortal(page, "/admin/page-visit", {
    extra: ({ path, reply }) => {
      if (path === "/api/admin/page-visits/summary") return reply(200, { visitorsToday: 12, pageViewsToday: 40, avgTimeOnPageSeconds: 61, topPageToday: visit.page_visited, topPageViews: 9, topSourceToday: "/services", topSourceVisits: 4 }).then(() => true);
      if (path === "/api/admin/page-visits") return reply(200, { rows: Array.from({ length: 5 }, (_, i) => ({ ...visit, id: `v${i}` })), total: 5, page: 1, limit: 20, totalPages: 1, sources: ["/services"], devices: ["Mobile"], browsers: ["Chrome Mobile"] }).then(() => true);
      return false;
    },
  });
  await expect(page.getByTestId("page-visits-table")).toContainText("Asha Lakshmi Narayanan");
  expect(await noSideScroll(page)).toBe(true);
  // A long page address stays inside its own box and can be read in full.
  const topPage = page.getByTestId("kpi-toppage");
  await expect(topPage.getByTitle(visit.page_visited)).toBeVisible();
  const [box, words] = [(await topPage.boundingBox())!, (await topPage.locator("> b").boundingBox())!];
  expect(words.x + words.width).toBeLessThanOrEqual(box.x + box.width);
});
