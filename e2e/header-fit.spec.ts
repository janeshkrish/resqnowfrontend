import { expect, test, type Page } from "@playwright/test";

// 3 Dec 2026: the desktop top bar was wider than the screen below about 1366px (36px too
// wide at 1280px, more with larger fonts), so every desktop page scrolled sideways. CI on
// Linux, whose fonts are wider, caught it. The full row of links now shows from 1280px,
// with the menu button below that, and the bar can never push the page wider.

const WIDE_FONTS = "*{font-family:Verdana,'DejaVu Sans',sans-serif !important}";

async function open(page: Page, width: number, wideFonts: boolean) {
  await page.route((url) => url.hostname === "api.e2e.test", (route) => route.fulfill({ status: 404, contentType: "application/json", body: "{}" }));
  if (wideFonts) {
    await page.addInitScript((css) => {
      document.addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent = css;
        document.head.appendChild(style);
      });
    }, WIDE_FONTS);
  }
  await page.setViewportSize({ width, height: 860 });
  await page.goto("/about");
  await expect(page.locator("header").getByRole("link", { name: "ResQNow home" })).toBeVisible();
}

const sidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("the desktop top bar fits the screen", () => {
  test.skip(({ isMobile }) => isMobile, "phones use their own header");

  for (const wideFonts of [false, true]) {
    for (const width of [1024, 1280, 1366, 1536]) {
      test(`${width}px wide, ${wideFonts ? "larger" : "normal"} fonts: no sideways scrolling`, async ({ page }) => {
        await open(page, width, wideFonts);
        expect(await sidewaysScroll(page)).toBeLessThanOrEqual(1);
      });
    }
  }

  test("below 1280px the links are in the menu, including Contact and Why ResQNow", async ({ page }) => {
    await open(page, 1100, false);
    await expect(page.locator("header").getByRole("link", { name: "Partner Network" })).toBeHidden();
    await page.locator("header").getByRole("button", { name: "Toggle menu" }).click();
    for (const name of ["Platform", "Why ResQNow", "Services", "Our Story", "Cities We Serve", "Partner With Us", "Contact Sales"]) {
      await expect(page.locator("header").getByRole("link", { name, exact: true })).toBeVisible();
    }
    await expect(page.locator("header").getByRole("link", { name: "Emergency SOS" })).toBeVisible();
  });

  test("from 1280px the full row shows, with no menu button", async ({ page }) => {
    await open(page, 1280, false);
    for (const name of ["Platform", "Why ResQNow", "Services", "Our Story", "Cities We Serve", "Partner Network"]) {
      await expect(page.locator("header").getByRole("link", { name, exact: true })).toBeVisible();
    }
    await expect(page.locator("header").getByRole("button", { name: "Toggle menu" })).toBeHidden();
  });
});
