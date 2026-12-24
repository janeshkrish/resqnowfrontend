import { expect, test, type Page } from "@playwright/test";

// 3 Dec 2026: the desktop top bar was wider than the screen below about 1366px (36px too
// wide at 1280px, more with larger fonts), so every desktop page scrolled sideways. CI on
// Linux, whose fonts are wider, caught it. The bar can never push the page wider.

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

  // 23 Dec 2026: the company website's header shows every link from 1024px, with three menus, and has no menu button.
  test("every place on the website is one or two clicks away at 1024px", async ({ page }) => {
    await open(page, 1024, false);
    const header = page.locator("header");
    for (const [name, href] of [["Thozhan", "/meet-thozhan"], ["Services", "/services"], ["Technicians", "/technicians"], ["SOS", "/request-service/emergency"], ["Log in", "/login"], ["Sign up", "/register"]]) {
      await expect(header.getByRole("link", { name, exact: true })).toBeVisible();
      await expect(header.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
    }
    for (const [menu, links] of [
      ["Platform", ["/platform", "/meet-thozhan", "/platform#ev", "/platform#radar", "/solutions#driver-links"]],
      ["Solutions", ["/solutions", "/insurance-and-brands#insurance", "/insurance-and-brands#brands"]],
      ["Company", ["/about", "/coming-soon", "/cities", "/contact"]],
    ] as const) {
      const button = header.getByRole("button", { name: menu });
      await button.click();
      await expect(button).toHaveAttribute("aria-expanded", "true");
      const open = header.locator(".mnu a, .drop a");
      await expect(open).toHaveCount(links.length);
      expect(await open.evaluateAll((all) => all.map((link) => link.getAttribute("href")))).toEqual(links);
      // The open menu is inside the window.
      const box = (await header.locator(".mnu, .drop").boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(1024);
      await page.keyboard.press("Escape");
      await expect(button).toHaveAttribute("aria-expanded", "false");
    }
  });

  test("a menu closes when a place in it is opened, or when the page beside it is clicked", async ({ page }) => {
    await open(page, 1366, false);
    const company = page.locator("header").getByRole("button", { name: "Company" });
    await company.click();
    await page.locator("header .mnu").getByRole("link", { name: /^Contact/ }).click();
    await expect(page).toHaveURL(/\/contact$/);
    await expect(company).toHaveAttribute("aria-expanded", "false");
    await company.click();
    await page.getByRole("heading", { level: 1 }).click();
    await expect(company).toHaveAttribute("aria-expanded", "false");
  });
});
