import { expect, test } from "@playwright/test";
import { onPhone } from "./fixtures/layout";
import { badge, micCalls, micLive, microphone, openApp } from "./heyResQNowHelpers";

// Saying "Hey ResQNow" (the fake microphone plays "Hey rescue now" on a loop).
test.use(microphone("hey-resqnow.wav"));
test.describe.configure({ timeout: 120_000 });
test.afterEach(async ({ page }, info) => {
  if (info.status !== info.expectedStatus) console.log('Wake-word diagnostics:', await page.evaluate(() => (window as unknown as { __wakeDiagnostics?: unknown }).__wakeDiagnostics).catch(() => 'page unavailable'));
});

test("saying “Hey ResQNow” on the home screen opens Thozhan, which starts listening straight away", async ({ page }) => {
  const { errors, spotterFiles } = await openApp(page, "/", { heard: ["Ennoda bike puncture aayiduchu"] });
  await expect(badge(page)).toHaveAttribute("aria-label", "Listening for Hey ResQNow", { timeout: 30_000 });
  await expect(page).toHaveURL(/\/thozhan\?wake=1$/, { timeout: 30_000 });
  // Thozhan listened by itself and heard the customer, with no tap.
  await expect(page.locator(".vt-thread")).toContainText("Aiyo, puncture-aa!");
  // "Hey ResQNow" let go of the microphone when Thozhan opened.
  expect(await micLive(page)).toBe(0);
  await expect(badge(page)).toHaveCount(0);
  expect(spotterFiles).toEqual(expect.arrayContaining(["/hey-resqnow/worker.js", "/hey-resqnow/ort-wasm.wasm", "/hey-resqnow/embedding_model.onnx", "/hey-resqnow/hey-resqnow.bin"]));
  expect(errors).toEqual([]);
});

test("called by name, he comes up out of the badge over the page the customer is on, and is listening before he has opened", async ({ page }) => {
  const { errors } = await openApp(page, "/", { heard: ["Ennoda bike puncture aayiduchu"] });
  await expect(badge(page)).toHaveAttribute("aria-label", "Listening for Hey ResQNow", { timeout: 30_000 });
  await expect(page.locator("#root").getByRole("heading").first()).toBeVisible();
  await page.evaluate(() => {
    const w = window as unknown as Record<string, unknown>;
    // At once: the app scrolls smoothly by default, and this must not still be moving when it is measured.
    window.scrollTo({ top: 90, behavior: "instant" });
    document.querySelector("#root h1, #root h2, #root h3")!.setAttribute("data-home", "");
    const Recogniser = w.webkitSpeechRecognition as { prototype: { start: () => void } };
    const start = Recogniser.prototype.start;
    Recogniser.prototype.start = function () { w.__startedWhile ??= document.querySelector(".vt")?.className ?? "none"; return start.call(this); };
    const seen: unknown[] = w.__seen = [];
    let place = [0, 0];
    const look = () => {
      const box = document.querySelector(".hey-badge")?.getBoundingClientRect();
      if (box) place = [box.left + box.width / 2, box.top + box.height / 2];
      const vt = document.querySelector(".vt"), pop = document.querySelector(".vt-pop"), him = pop?.getBoundingClientRect();
      // From the first moment he can be seen.
      if (vt && pop && him && Number(getComputedStyle(pop).opacity) > 0) seen.push({
        up: vt.classList.contains("is-up"), home: Boolean(document.querySelector("[data-home]")?.isConnected), scroll: scrollY,
        words: Math.max(0, ...[".vt-thread", ".vt-strip"].map((part) => { const element = document.querySelector(part); return element ? Number(getComputedStyle(element).opacity) : 0; })),
        face: document.querySelector(".vt-pop > .thz")!.className, x: him.left + him.width / 2, y: him.top + him.height / 2, size: him.width, badge: place, tall: innerHeight, wide: innerWidth,
      });
      if (seen.length < 900) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await expect(page).toHaveURL(/\/thozhan\?wake=1$/, { timeout: 30_000 });
  await expect(page.locator(".vt.is-open")).toBeVisible();
  await expect(page.locator(".vt-thread")).toContainText("Aiyo, puncture-aa!");
  await expect(page.locator("[data-home]")).toHaveCount(0);
  type Seen = { up: boolean; home: boolean; scroll: number; words: number; face: string; x: number; y: number; size: number; badge: [number, number]; tall: number; wide: number };
  const seen = await page.evaluate(() => (window as unknown as { __seen: Seen[] }).__seen);
  const rising = seen.filter((moment) => moment.up), first = seen[0];
  expect(rising.length).toBeGreaterThan(5);
  // The page stays where it was, underneath, until he has opened; then it is gone.
  expect(rising.every((moment) => moment.home && moment.scroll === 90)).toBe(true);
  // What was said in the same breath waits until then, too.
  expect(rising.every((moment) => moment.words === 0)).toBe(true);
  // Out of the badge, small and asleep; up to the middle, awake and smiling.
  expect(Math.hypot(first.x - first.badge[0], first.y - first.badge[1])).toBeLessThan(90);
  expect(first.size).toBeLessThan(80);
  expect(first.face).toContain("thz-asleep");
  // A slow computer draws only a few pictures of this, so the middle is a wide place, and his smile may come a picture later.
  expect(rising.some(({ x, y, wide, tall, size }) => Math.abs(x - wide / 2) < 40 && Math.abs(y - tall * 0.53) < 90 && size > 150)).toBe(true);
  expect(rising.some(({ face }) => face.includes("thz-happy"))).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { __startedWhile: string }).__startedWhile)).toContain("is-up");
  expect(errors).toEqual([]);
});

test("is off until turned on in Account, and asks for the microphone there", async ({ page }) => {
  const { errors, spotterFiles } = await openApp(page, "/settings", { heyOn: false });
  // A phone has it on a page of its own, a computer in the list itself.
  const row = page.getByRole("button", { name: /Hey ResQNow/ });
  const toggle = page.getByRole("switch", { name: onPhone() ? /Say “Hey ResQNow”/ : "Open Thozhan by voice" });
  if (onPhone()) await expect(row).toContainText("Off");
  else await expect(toggle).toBeVisible();
  // Off: nothing listens and nothing is downloaded.
  await page.waitForTimeout(1500);
  expect(await micCalls(page)).toBe(0);
  expect(spotterFiles).toEqual([]);
  await expect(badge(page)).toHaveCount(0);

  if (onPhone()) {
    await row.click();
    await expect(page).toHaveURL(/tab=voice/);
  }
  await expect(page.getByText(onPhone() ? "It listens only while ResQNow is open on your screen" : "It listens only while this page is open")).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  expect(await page.evaluate(() => localStorage.getItem("resqnow_hey_resqnow"))).toBe("1");
  // Now it listens, and the clip on the microphone opens Thozhan.
  await expect(page).toHaveURL(/\/thozhan\?wake=1$/, { timeout: 30_000 });
  expect(errors).toEqual([]);
});
