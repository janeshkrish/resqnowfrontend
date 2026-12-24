import { expect, test, type Page } from "@playwright/test";
import { openInAndroidApp } from "./fixtures/technicianPortal";

const SHOTS = process.env.OPENING_SHOTS_DIR;

const splash = (page: Page) => page.getByTestId("app-splash");
/** The opening is over in under two seconds, so a busy computer may finish loading the page after it: look from the first moment instead. */
const openDuringOpening = (page: Page, path: string) => page.goto(path, { waitUntil: "commit" });
const nativeCalls = (page: Page) =>
  page.evaluate(() => (window as unknown as { __android: { calls: Array<{ plugin: string; method: string }> } }).__android.calls.map((call) => `${call.plugin}.${call.method}`));
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-opening-${name}.png` });
};

/** Answers the API; `auth: "waiting"` never answers who is signed in, so protected pages stay on their way. */
async function answerApi(page: Page, { auth = "out" }: { auth?: "out" | "in" | "waiting" } = {}) {
  if (auth !== "out") await page.addInitScript(() => localStorage.setItem("resqnow_user_token", "e2e-customer-token"));
  await page.route((url) => url.hostname === "api.e2e.test", async (route) => {
    const { pathname } = new URL(route.request().url());
    const reply = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (pathname === "/api/auth/me") {
      if (auth === "waiting") return;
      return auth === "in" ? reply(200, { id: 41, name: "Asha", email: "asha@example.test", isVerified: true }) : reply(401, {});
    }
    if (pathname === "/api/service-requests" || pathname === "/api/vehicles") return reply(200, []);
    return reply(404, {});
  });
}

/** Notes everything the opening does from the first moment of the page, before any test step can look. */
const watchOpening = (page: Page) =>
  page.addInitScript(() => {
    const log = { phases: [] as string[], covered: true, red: 0, spinners: 0, overlays: 0, start: 0, end: 0 };
    Object.assign(window, { __opening: log });
    // Each step is noted as it happens: the fade is so short that a busy computer may not draw a single frame of it.
    const note = () => {
      const phase = document.querySelector<HTMLElement>('[data-testid="app-splash"]')?.dataset.phase ?? "none";
      if (log.phases[log.phases.length - 1] !== phase) log.phases.push(phase);
      if (phase === "playing") log.start ||= performance.now();
      if (phase === "none" && log.start) log.end ||= performance.now();
      return phase;
    };
    new MutationObserver(note).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-phase"] });
    /** How many pixels of the logo's red are on screen now. */
    const redPixels = () => {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="app-splash"] canvas');
      const data = canvas?.width ? canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data : undefined;
      let count = 0;
      if (data) for (let i = 0; i < data.length; i += 4) if (data[i] > 180 && data[i + 1] < 40 && data[i + 2] < 70) count += 1;
      return count;
    };
    const look = () => {
      if (note() === "playing") {
        // Counted until the logo is there: the opening may be over before the test can ask.
        if (log.red <= 500) log.red = Math.max(log.red, redPixels());
        for (const [x, y] of [[0.5, 0.5], [0.15, 0.06], [0.9, 0.06], [0.5, 0.96]]) {
          if (!document.elementFromPoint(innerWidth * x, innerHeight * y)?.closest('[data-testid="app-splash"]')) log.covered = false;
        }
      }
      // Anything that covers the whole screen, whatever it is called.
      for (let top = document.elementFromPoint(innerWidth / 2, innerHeight / 2); top; top = top.parentElement) {
        const box = top.getBoundingClientRect();
        if (getComputedStyle(top).position === "fixed" && box.width >= innerWidth && box.height >= innerHeight) { log.overlays += 1; break; }
      }
      if (document.querySelector(".animate-spin, .rqf-spin, .rqr-spin")) log.spinners += 1;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
const opening = (page: Page) =>
  page.evaluate(() => (window as unknown as { __opening: { phases: string[]; covered: boolean; red: number; spinners: number; overlays: number; start: number; end: number } }).__opening);

const setOffline = (page: Page) => page.addInitScript(() => {
  let online = false;
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });
  Object.assign(window, { __goOnline: () => { online = true; window.dispatchEvent(new Event("online")); } });
});

test.describe("The opening", () => {
  test("the website goes straight to the page", async ({ page }) => {
    await watchOpening(page);
    await answerApi(page);
    await page.goto("/about");
    await expect(page.locator("#root")).not.toBeEmpty();
    await page.waitForFunction(() => document.querySelector("main, h1"));
    const log = await opening(page);
    expect(log.phases).toEqual(["none"]);
    expect(log.overlays).toBe(0);
    // The old cartoon truck covered every page for a moment.
    await expect(page.getByText("Your Roadside Assistance Partner")).toHaveCount(0);
  });

  test("the app plays it once, covering everything, then shows Home", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await openInAndroidApp(page);
    await watchOpening(page);
    await answerApi(page);
    await openDuringOpening(page, "/");
    await expect(splash(page)).toBeVisible();
    await expect.poll(async () => (await opening(page)).red, { intervals: [50], timeout: 4000 }).toBeGreaterThan(500);
    await shot(page, "logo");
    await expect(splash(page)).toHaveCount(0);

    const log = await opening(page);
    expect(log.phases.filter((phase) => phase !== "none")).toEqual(["playing", "leaving"]);
    expect(log.covered).toBe(true);
    // Long enough to be seen whole, short enough that nobody waits for it.
    expect(log.end - log.start).toBeGreaterThan(1200);
    expect(log.end - log.start).toBeLessThan(3500);
    expect(errors).toEqual([]);

    // Coming back, after signing in with Google for one, does not play it again.
    await page.reload();
    await expect(page.locator("#root")).not.toBeEmpty();
    await page.waitForFunction(() => document.querySelector("main, h1"));
    expect((await opening(page)).phases).toEqual(["none"]);
  });

  test("the phone's launch picture goes first, and location is only asked for afterwards", async ({ page }) => {
    await openInAndroidApp(page);
    await answerApi(page);
    // What was on screen is noted at the moment each call is made, not when the test gets round to asking.
    await page.addInitScript(() => {
      const { calls } = (window as unknown as { __android: { calls: Array<{ plugin: string; method: string; duringOpening?: boolean }> } }).__android;
      const add = calls.push.bind(calls);
      calls.push = (...items) => add(...items.map((item) => ({ ...item, duringOpening: !!document.querySelector('[data-testid="app-splash"]') })));
    });
    await openDuringOpening(page, "/about");
    await expect(splash(page)).toBeVisible();
    await expect(splash(page)).toHaveCount(0);
    await expect.poll(() => nativeCalls(page)).toContain("Geolocation.requestPermissions");
    expect((await nativeCalls(page)).filter((call) => call === "Geolocation.requestPermissions")).toHaveLength(1);
    const made = await page.evaluate(() => (window as unknown as { __android: { calls: Array<{ plugin: string; method: string; duringOpening?: boolean }> } }).__android.calls);
    expect(made.find((call) => call.method === "hide")?.duringOpening).toBe(true);
    expect(made.find((call) => call.method === "requestPermissions" && call.plugin === "Geolocation")?.duringOpening).toBe(false);
  });

  test("a tapped job alert or link ends it at once", async ({ page }) => {
    await openInAndroidApp(page);
    await watchOpening(page);
    await answerApi(page);
    await openDuringOpening(page, "/");
    await expect(splash(page)).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("resqnow:navigate", { detail: { path: "/about" } })));
    await expect(splash(page)).toHaveCount(0, { timeout: 500 });
    await expect(page).toHaveURL(/\/about$/);
    expect((await opening(page)).phases).not.toContain("leaving");
  });

  test("with animations turned off it is only the finished logo, and shorter", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openInAndroidApp(page);
    await watchOpening(page);
    await answerApi(page);
    await openDuringOpening(page, "/");
    await expect(splash(page)).toBeVisible();
    await expect(splash(page)).toHaveCount(0);
    const log = await opening(page);
    expect(log.red).toBeGreaterThan(500);
    expect(log.end - log.start).toBeLessThan(2000);
  });

  test("a screen that never draws is never left covered", async ({ page }) => {
    await openInAndroidApp(page);
    await answerApi(page);
    await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await page.goto("/about");
    await expect(splash(page)).toHaveCount(0, { timeout: 6000 });
    expect(await nativeCalls(page)).toContain("SplashScreen.hide");
  });

  test("without internet a customer is offered a call, and the app opens once it is back", async ({ page }) => {
    await openInAndroidApp(page);
    await setOffline(page);
    await answerApi(page);
    await page.goto("/");
    const dialog = page.getByRole("dialog", { name: "No internet" });
    await expect(dialog).toBeVisible();
    const call = dialog.getByRole("link", { name: "Call ResQNow" });
    await expect(call).toHaveAttribute("href", "tel:+919566510080");
    await expect(call).toBeFocused();
    await shot(page, "offline");
    await dialog.getByRole("button", { name: "Try again" }).click();
    await expect(dialog.getByRole("status")).toContainText("Still no internet");
    // Nothing behind the message can be reached by the keyboard.
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="app-splash"]') || document.activeElement === document.body)).toBe(true);

    await page.evaluate(() => (window as unknown as { __goOnline: () => void }).__goOnline());
    await expect(splash(page)).toHaveCount(0);
    expect(await page.evaluate(() => document.querySelector("[inert]") === null)).toBe(true);
  });

  test("a technician is let in without internet, to carry on with the job", async ({ page }) => {
    await openInAndroidApp(page);
    await setOffline(page);
    await page.addInitScript(() => localStorage.setItem("resqnow_technician_token", "e2e-technician-token"));
    await answerApi(page);
    await openDuringOpening(page, "/about");
    await expect(splash(page)).toBeVisible();
    await expect(splash(page)).toHaveCount(0);
    await expect(page.getByTestId("app-offline")).toHaveCount(0);
  });
});

test.describe("Waiting", () => {
  const waiting = (page: Page) => page.getByTestId("page-loading");

  test("a page on its way shows its own shape and the line, and nothing spins", async ({ page }) => {
    await watchOpening(page);
    await answerApi(page, { auth: "waiting" });
    await page.goto("/request-service-tracking/5502");
    await expect(waiting(page)).toHaveClass(/is-tracking/);
    await expect(waiting(page)).toHaveAttribute("aria-busy", "true");
    const line = waiting(page).locator("> .rq-line");
    // The page's code, then the login, and on a computer the website's frame each show this screen, so it may be exchanged while we measure.
    await expect(async () => {
      const box = await line.boundingBox({ timeout: 1000 });
      expect(box).toMatchObject({ x: 0, y: 0, height: 3 });
      expect(Math.round(box!.width)).toBe(await page.evaluate(() => document.documentElement.clientWidth));
    }).toPass({ timeout: 10_000 });
    await shot(page, "waiting-tracking");

    // It used to vanish after 0.8 s and leave an empty page.
    await page.waitForTimeout(1500);
    await expect(waiting(page)).toBeVisible();
    expect((await opening(page)).spinners).toBe(0);

    await page.goto("/my-requests");
    await expect(waiting(page)).toHaveClass(/is-list/);
    await shot(page, "waiting-list");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  });

  test("a page that takes too long says so and offers a way out", async ({ page }) => {
    await answerApi(page, { auth: "waiting" });
    // The page's clock stands still until the test moves it, however long the page itself takes to load.
    await page.clock.install({ time: new Date("2026-12-24T10:00:00Z") });
    await page.clock.pauseAt(new Date("2026-12-24T10:00:01Z"));
    await page.goto("/my-requests");
    await expect(waiting(page)).toBeVisible();
    await page.clock.runFor(6000);
    await expect(page.getByTestId("page-late")).toHaveCount(0);
    await page.clock.runFor(3000);
    const late = page.getByTestId("page-late");
    await expect(late).toContainText("Taking longer than usual");
    await expect(late.getByRole("link", { name: "Call ResQNow" })).toHaveAttribute("href", "tel:+919566510080");
    for (const control of [late.getByRole("button", { name: "Try again" }), late.getByRole("link", { name: "Call ResQNow" })]) {
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await shot(page, "waiting-late");
  });

  test("once the page is ready nothing of the waiting is left", async ({ page }) => {
    await answerApi(page, { auth: "in" });
    await page.goto("/my-requests");
    await expect(page.getByRole("heading", { name: "No requests yet" })).toBeVisible();
    await expect(waiting(page)).toHaveCount(0);
    await expect(page.getByTestId("page-late")).toHaveCount(0);
  });
});
