import { expect, test, type Page } from "@playwright/test";
import { countLight, drawn, openApp, shot } from "./heyResQNowHelpers";

// ResQNow-Thozhan answers while the customer is still talking: the red light, the character, the words and the tiles.
// The microphone is a stand-in that hears only what the test says, word by word.
test.use({ geolocation: { latitude: 11.0168, longitude: 76.9558 }, permissions: ["geolocation"] });
test.describe.configure({ timeout: 90_000 });

async function openThozhan(page: Page, from?: string) {
  const opened = await openApp(page, "/", { heyOn: false });
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__mic = { started: 0, stopped: 0, aborted: 0 };
    const mic = w.__mic as Record<string, number>;
    class Recogniser {
      onresult: ((e: unknown) => void) | null = null; onerror: ((e: unknown) => void) | null = null; onend: (() => void) | null = null; onstart: (() => void) | null = null;
      start() { mic.started++; w.__recogniser = this; setTimeout(() => this.onstart?.(), 30); }
      stop() { mic.stopped++; this.onend?.(); }
      abort() { mic.aborted++; }
    }
    w.SpeechRecognition = w.webkitSpeechRecognition = Recogniser;
    // Every face he has made since the test last looked.
    w.__faces = new Set<string>();
    new MutationObserver(() => {
      const face = document.querySelector(".vt-pop > .thz")?.className.match(/thz-(asleep|idle|listen|think|curious|concern|happy)/)?.[1];
      if (face) (w.__faces as Set<string>).add(face);
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  });
  await page.goto(from ?? "/thozhan");
  if (from) await page.getByRole("link", { name: /Tell ResQNow-Thozhan/ }).click();
  await expect(page.locator(".vt-hi")).toBeVisible();
  await page.waitForLoadState("load");
  await page.waitForTimeout(600);
  return opened;
}
type Mic = { started: number; stopped: number; aborted: number };
const mic = (page: Page) => page.evaluate(() => (window as unknown as { __mic: Mic }).__mic);
const say = (page: Page, words: string, done = false) => page.evaluate(([words, done]) => {
  const recogniser = (window as unknown as { __recogniser: { onresult?: (e: unknown) => void; onend?: () => void } }).__recogniser;
  recogniser.onresult?.({ results: { length: 1, 0: { isFinal: done, length: 1, 0: { transcript: words, confidence: 0.95 } } } });
  if (done) recogniser.onend?.();
}, [words, done] as const);
const faces = (page: Page) => page.evaluate(() => [...(window as unknown as { __faces: Set<string> }).__faces]);
const forgetFaces = (page: Page) => page.evaluate(() => (window as unknown as { __faces: Set<string> }).__faces.clear());
const listening = async (page: Page) => {
  await page.locator(".vt-mic").click();
  await expect(page.locator(".vt-name")).toContainText("Listening to you");
};
const type = async (page: Page, text: string) => {
  await page.getByRole("button", { name: "Type instead" }).click();
  await page.getByLabel("Type to ResQNow-Thozhan").fill(text);
  await page.getByRole("button", { name: "Send", exact: true }).click();
};
const tile = (page: Page, index: number) => page.locator(".vt-tok").nth(index);
/** Taps the lower half of the character, which the words used to cover. */
const tapHim = async (page: Page) => {
  const box = (await page.locator(".vt-charbtn").boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.78];
  expect(await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest(".vt-charbtn")), [x, y])).toBe(true);
  await page.mouse.click(x, y);
};

test("the customer's words show and the tiles fill while they are still talking, from the first sentence", async ({ page }) => {
  const { errors } = await openThozhan(page);
  await listening(page);
  await say(page, "Ennoda");
  const bubble = page.locator(".vt-you");
  await expect(bubble).toHaveText(/listening\s*Ennoda/);
  await expect(page.locator(".vt-hi")).toHaveCount(0);

  await say(page, "Ennoda bike");
  await expect(bubble.locator(".is-key")).toHaveText(["bike"]);
  await expect(tile(page, 1)).toContainText("Bike");
  await say(page, "Ennoda bike puncture");
  await expect(bubble.locator(".is-key")).toHaveText(["bike", "puncture"]);
  await expect(tile(page, 0)).toContainText("Puncture");
  // Heard, but not settled: nothing is ticked until the sentence is over.
  await expect(page.locator(".vt-tok-tick")).toHaveCount(0);
  await shot(page, "glow-live");
  // The recogniser changes its mind: so do the tiles.
  await say(page, "Ennoda car puncture");
  await expect(tile(page, 1)).toContainText("Car");
  await say(page, "Ennoda bike puncture");
  await expect(tile(page, 1)).toContainText("Bike");

  await bubble.evaluate((element) => { (element as HTMLElement).dataset.same = "yes"; });
  await say(page, "Ennoda bike puncture aayiduchu", true);
  await expect(page.locator(".vt-say").first()).toContainText("puncture-aa!");
  await expect(tile(page, 0).locator(".vt-tok-tick")).toBeVisible();
  // One bubble the whole way: it isn't taken away and drawn again when the sentence ends.
  await expect(bubble).toHaveCount(1);
  await expect(bubble).toHaveAttribute("data-same", "yes");
  await expect(bubble).toContainText("You said");
  expect(errors).toEqual([]);
});

test("nothing understood, or stopped half way: the hello comes back and nothing is kept", async ({ page }) => {
  const { errors } = await openThozhan(page);
  await listening(page);
  await say(page, "Ennoda bike");
  await expect(page.locator(".vt-hi")).toHaveCount(0);
  await page.getByRole("button", { name: "Type instead" }).click();
  await expect(page.locator(".vt-hi")).toBeVisible();
  await expect(page.locator(".vt-you, .vt-strip")).toHaveCount(0);
  expect((await mic(page)).aborted).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("he can be tapped anywhere: it starts the microphone, and while listening it only makes him smile", async ({ page }) => {
  const { errors } = await openThozhan(page);
  await tapHim(page);
  await expect(page.locator(".vt-name")).toContainText("Listening to you");
  expect((await mic(page)).started).toBe(1);
  await page.waitForTimeout(1000);
  await forgetFaces(page);
  await tapHim(page);
  await expect.poll(() => faces(page)).toContain("happy");
  await page.waitForTimeout(1200);
  await expect(page.locator(".vt-pop > .thz")).toHaveClass(/thz-listen/);
  expect(await mic(page)).toEqual({ started: 1, stopped: 0, aborted: 0 });
  // The microphone button is still how to stop.
  await page.getByRole("button", { name: "Stop listening" }).click();
  await expect(page.locator(".vt-name")).not.toContainText("Listening to you");
  expect(errors).toEqual([]);
});

test("when somebody is hurt he never smiles, whatever is tapped", async ({ page }) => {
  const { errors } = await openThozhan(page);
  await type(page, "We met with an accident, my friend is bleeding");
  await expect(page.locator(".vt-call")).toHaveAttribute("href", "tel:108");
  await page.waitForTimeout(300);
  await forgetFaces(page);
  await tapHim(page);
  await page.waitForTimeout(1000);
  await shot(page, "glow-hurt");
  await page.locator(".vt-rep").first().click();
  await page.waitForTimeout(2500);
  expect(await faces(page)).not.toContain("happy");
  expect(errors).toEqual([]);
});

test("Start again is a new conversation on the same screen, without loading the app again", async ({ page }) => {
  const { errors } = await openThozhan(page);
  await page.evaluate(() => { (window as unknown as { __sameApp: boolean }).__sameApp = true; });
  await type(page, "Ennoda bike puncture aayiduchu");
  await expect(page.locator(".vt-rep").first()).toBeVisible();
  await page.getByRole("button", { name: "Start again" }).click();
  await expect(page.locator(".vt-hi")).toBeVisible();
  await expect(page.locator(".vt-you, .vt-say, .vt-strip")).toHaveCount(0);
  await expect(page.locator(".vt-light")).toHaveCount(1);
  await type(page, "My car battery is dead");
  await expect(tile(page, 0)).toContainText("Battery");
  await expect(tile(page, 1)).toContainText("Car");
  expect(await page.evaluate(() => (window as unknown as { __sameApp?: boolean }).__sameApp)).toBe(true);
  expect(errors).toEqual([]);
});

test("closing him gives the next page straight back, and lets go of the microphone", async ({ page }) => {
  const { errors } = await openThozhan(page, "/request-service/battery/car");
  await listening(page);
  await say(page, "Ennoda bike");
  // Looked at in the page itself, the moment he starts to fade: the address changes a little before he is drawn fading.
  const whileFading = page.evaluate(() => new Promise<string>((done) => {
    const look = () => {
      const thozhan = document.querySelector(".vt");
      if (!thozhan) return done("gone without fading");
      if (!thozhan.classList.contains("is-leaving")) return void requestAnimationFrame(look);
      done(document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest(".vt") ? "Thozhan gets the taps" : "the page gets the taps");
    };
    look();
  }));
  await page.getByRole("button", { name: "Close ResQNow-Thozhan" }).click();
  await expect(page).toHaveURL(/\/request-service\/battery\/car$/);
  expect(await whileFading).toBe("the page gets the taps");
  expect((await mic(page)).aborted).toBeGreaterThan(0);
  await expect(page.locator(".vt")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the light runs round the whole window, not a box in the middle, and moves only while something happens", async ({ page }) => {
  await countLight(page);
  const { errors } = await openThozhan(page);
  const canvas = page.locator(".vt-light canvas");
  const window = page.viewportSize()!;
  expect(await canvas.boundingBox()).toEqual({ x: 0, y: 0, width: window.width, height: window.height });
  await expect.poll(async () => { const before = await drawn(page); await page.waitForTimeout(1200); return (await drawn(page)) - before; }, { timeout: 15_000 }).toBe(0);
  const before = await drawn(page);
  await listening(page);
  await say(page, "Ennoda bike");
  await expect.poll(async () => (await drawn(page)) - before).toBeGreaterThan(15);
  expect(errors).toEqual([]);
});

test("a device that can't draw the light gets a still red edge, and Thozhan works as always", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, kind: string, options?: object) => RenderingContext | null;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: object) { return kind.startsWith("webgl") ? null : getContext.call(this, kind, options); } as typeof HTMLCanvasElement.prototype.getContext;
  });
  const { errors } = await openThozhan(page);
  await expect(page.locator(".vt-light.is-plain")).toHaveCount(1);
  await expect(page.locator(".vt canvas")).toHaveCount(0);
  await listening(page);
  await expect.poll(() => page.locator(".vt-light").evaluate((element) => Number(getComputedStyle(element).opacity))).toBeGreaterThan(0.6);
  await shot(page, "glow-plain");
  await say(page, "Ennoda bike puncture aayiduchu", true);
  await expect(page.locator(".vt-say").first()).toContainText("puncture-aa!");
  expect(errors).toEqual([]);
});

test("with Reduce Motion the light is lit but nothing moves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await countLight(page);
  const { errors } = await openThozhan(page);
  await listening(page);
  await say(page, "Ennoda bike puncture");
  await expect(page.locator(".vt-hi")).toHaveCount(0);
  await expect(tile(page, 0)).toContainText("Puncture");
  await page.waitForTimeout(300);
  const before = await drawn(page);
  expect(before).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === "running" && ((animation.effect as KeyframeEffect).target as Element)?.closest(".vt")).length)).toBe(0);
  await page.waitForTimeout(1000);
  expect(await drawn(page)).toBe(before);
  await say(page, "Ennoda bike puncture aayiduchu", true);
  await expect(page.locator(".vt-say").first()).toContainText("puncture-aa!");
  expect(errors).toEqual([]);
});
