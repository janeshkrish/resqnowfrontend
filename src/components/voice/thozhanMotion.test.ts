import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POPPED, ThozhanMotion } from "./thozhanMotion";

vi.mock("./edgeLight", () => ({ edgeLight: () => ({ tier: 0, attach() {}, detach() {}, resize() {}, draw: () => true, easeOff: () => false }) }));

const WIDE = 1366, TALL = 860, HIM = 190;
let next: FrameRequestCallback | null = null;

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (draw: FrameRequestCallback) => { next = draw; return 1; });
  vi.stubGlobal("cancelAnimationFrame", () => { next = null; });
});
afterEach(() => { vi.unstubAllGlobals(); next = null; });

const sized = (element: HTMLElement, sizes: Record<string, number>) => {
  for (const [name, value] of Object.entries(sizes)) Object.defineProperty(element, name, { value });
  return element;
};

/** Calls him by name from the badge and draws a picture after each gap (ms). What he did until his screen opened. */
function rise(gapAt: (elapsed: number, picture: number) => number, talksAt = Infinity) {
  const root = sized(document.createElement("div"), { clientWidth: WIDE, clientHeight: TALL });
  const pop = sized(document.createElement("span"), { offsetWidth: HIM, offsetHeight: HIM });
  root.append(pop);
  const stages: string[] = [];
  const motion = new ThozhanMotion(root, document.createElement("div"), pop, { from: [1300, 800], onStage: (stage) => stages.push(stage) });
  motion.show("wake", false);
  let ms = 1000, inTheMiddle = 0, pictures = 0;
  const path: string[] = [];
  while (!stages.includes("open") && pictures < 500) {
    const draw = next!;
    next = null;
    draw(ms);
    pictures += 1;
    path.push(pop.style.transform);
    if (pictures === talksAt) motion.show("wake", true);
    const [, left, top] = /translate3d\((.+?)px,(.+?)px/.exec(pop.style.transform)!.map(Number), scale = Number(/scale\((.+?),/.exec(pop.style.transform)![1]);
    // From .vt-charbtn's own size and place (0.92, 62 px lower) to the page.
    const x = HIM / 2 + left * 0.92, y = HIM / 2 + 62 + top * 0.92;
    if (!stages.includes("open") && Math.abs(x - WIDE / 2) < 40 && Math.abs(y - TALL * 0.53) < 90 && scale > 0.9) inTheMiddle += 1;
    ms += gapAt(ms - 1000, pictures);
  }
  motion.stop();
  return { stages, inTheMiddle, path, seconds: (ms - 1000) / 1000 };
}

describe("Thozhan's rise when he is called", () => {
  it("takes its usual time on a phone that keeps up", () => {
    const { stages, inTheMiddle, seconds } = rise(() => 1000 / 60);
    expect(stages).toEqual(["greet", "open"]);
    expect(inTheMiddle).toBeGreaterThan(30);
    expect(Math.abs(seconds - POPPED)).toBeLessThan(0.05);
  });

  it("goes the same way when the customer says the problem in the same breath", () => {
    expect(rise(() => 1000 / 60, 20).path).toEqual(rise(() => 1000 / 60).path);
  });

  it.each([
    ["the page holds it up for 0.7 s", (_: number, picture: number) => (picture === 8 ? 700 : 1000 / 60)],
    ["the page holds it up for 2 s", (_: number, picture: number) => (picture === 8 ? 2000 : 1000 / 60)],
    ["there are only four pictures a second", () => 250],
  ])("still brings him to the middle of the screen when %s", (_name, gapAt) => {
    const { stages, inTheMiddle } = rise(gapAt);
    expect(stages).toEqual(["greet", "open"]);
    expect(inTheMiddle).toBeGreaterThanOrEqual(4);
  });
});
