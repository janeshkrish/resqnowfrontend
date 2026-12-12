import { expect, test, type Page, type Route } from "@playwright/test";
import { serveTestMap } from "./fixtures/testMap";

/**
 * The shared map stand-in reads the map's code as the browser loads it. A test that finished
 * while that was still under way used to fail, at random, with "Response has been disposed".
 */
const MAP_ENGINE = "/src/pages/adminPortal/coverage/mapEngine.ts";

/**
 * Loads the map's code through the stand-in, with `between` run after the code arrives and
 * before the stand-in reads it. Gives back the stand-in's error, or null when it had none.
 */
async function standInError(page: Page, between: (route: Route) => Promise<void>) {
  let finish: (error: unknown) => void = () => undefined;
  const finished = new Promise<unknown>((resolve) => { finish = resolve; });
  const register = page.route.bind(page);
  page.route = (url, handler, options) => {
    if (!(url instanceof RegExp && url.test(MAP_ENGINE))) return register(url, handler, options);
    return register(url, async (route, request) => {
      const held = new Proxy(route, {
        get(target, key) {
          if (key === "fetch") return async () => { const response = await target.fetch(); await between(target); return response; };
          const value = Reflect.get(target, key);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      try { await handler(held, request); finish(null); } catch (error) { finish(error); }
    }, options);
  };
  await serveTestMap(page);
  await page.goto(MAP_ENGINE).catch(() => undefined); // The page may close or fail under it, on purpose.
  return finished;
}

test("a test that ends while the map is still loading does not fail", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  expect(await standInError(await context.newPage(), () => context.close())).toBeNull();
});

test("a map that really fails to load still fails the test", async ({ page }) => {
  const error = await standInError(page, async (route) => {
    await route.abort();
    throw new Error("the map's code did not load");
  });
  expect(String(error)).toContain("the map's code did not load");
});
