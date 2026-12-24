import { syllables, voiceLevel } from "@/lib/voice/level";
import { edgeLight } from "./edgeLight";

/** What is happening on Thozhan's screen. The light and the character follow from it. */
export type Moment = "wake" | "greet" | "open" | "say" | "think" | "tell" | "rest" | "send" | "away";
export type Point = readonly [number, number];
type Look = { strength: number; width: number; speed: number; gathered: number; low: number };

/** Seconds after "Hey ResQNow" is heard: he opens his eyes, and then Thozhan's screen opens. */
export const AWAKE = 0.38;
export const POPPED = 1.15;

/** The light in each moment. At rest it stays lit but stops moving, so a waiting screen asks nothing of the phone. */
const LOOKS: Record<Moment, Look> = {
  wake: { strength: 1, width: 6.8, speed: 0.95, gathered: 0, low: 0.2 },
  greet: { strength: 0.96, width: 6.2, speed: 0.7, gathered: 0, low: 0.3 },
  open: { strength: 0.92, width: 5.6, speed: 0.34, gathered: 0, low: 0.6 },
  say: { strength: 1, width: 6.4, speed: 0.5, gathered: 0, low: 0.8 },
  think: { strength: 1, width: 7.4, speed: 1.5, gathered: 1, low: 0 },
  tell: { strength: 0.8, width: 5.2, speed: 0.3, gathered: 0, low: 0.5 },
  rest: { strength: 0.3, width: 4.6, speed: 0, gathered: 0, low: 0.4 },
  send: { strength: 0.95, width: 6, speed: 0.8, gathered: 0, low: 0.5 },
  away: { strength: 0, width: 5, speed: 0.3, gathered: 0, low: 0 },
};

const near = (from: number, to: number, dt: number, tau: number) => {
  const next = from + (to - from) * (1 - Math.exp(-dt / tau));
  return Math.abs(next - to) < 0.004 ? to : next;
};
/** A soft spring: quick to arrive, a single small give at the end (damping 1 = none). */
const spring = (t: number, speed: number, damping: number) => {
  if (t <= 0) return 0;
  if (damping >= 1) return 1 - (1 + speed * t) * Math.exp(-speed * t);
  const d = speed * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * speed * t) * (Math.cos(d * t) + ((damping * speed) / d) * Math.sin(d * t));
};
const bump = (t: number, at: number, wide: number) => Math.exp(-Math.pow((t - at) / wide, 2));

/** The most his rise moves on in one picture, in seconds. */
const LONGEST_STEP = 0.1;
/** How long after the last movement he keeps watching the finger. */
const WATCHES = 1.4;
const BIG = 0.92, DROP = 62; // .vt-charbtn while it says hello: its scale, and how far below its box it stands

/**
 * Moves ResQNow-Thozhan and the light around the screen: one loop, writing only transforms and one canvas, that stops
 * whenever nothing is moving. The mood (eyes, brows) stays with the Thozhan component and its CSS.
 */
export class ThozhanMotion {
  private light = edgeLight();
  private moment: Moment = "rest";
  private small = false;
  private now: Look;
  private frame = 0;
  private last = 0;
  private lastTick = 0;
  private slow = 0;
  /** The shortest time between two pictures here: 16.7 ms on most phones, 8.3 on a 120 Hz one. */
  private beat = 99;
  private slept = 0;
  private nap: ReturnType<typeof setTimeout> | undefined;
  private glance: ReturnType<typeof setTimeout> | undefined;
  private written = new WeakMap<Element, Record<string, string>>();
  private parts: Partial<Record<"face" | "tilt" | "visor" | "glare" | "light", HTMLElement | null>> = {};
  private mic: HTMLElement | null = null;
  private width = 0;
  private height = 0;
  /** Where he stands when he isn't being moved: the middle of his button, before its own shift. */
  private stand: [number, number] = [0, 0];
  private observer: ResizeObserver | undefined;
  private calm = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;

  // Clocks, in seconds. `woke` counts from the moment he was called; far ahead when he wasn't.
  private started = false;
  private woke = 99;
  private since = 0;
  private time = 4;
  private turn = 1.2;
  private flow = 1;
  private quiet = 99;
  private press = 99;
  private tapped = 99;
  private age = 0;

  private finger: [number, number] = [0, 0];
  private tap: [number, number] = [0, 0];
  private down = false;
  private pull = 0;
  private level = 0;
  private kick = 0;
  private eyes = { x: 0, y: 0 };
  private head = { x: 0, y: 0 };
  private idle = { x: 0, y: 0, left: 1 };

  constructor(
    private root: HTMLElement,
    private holder: HTMLElement,
    private pop: HTMLElement,
    private options: { from: Point | null; onStage: (stage: "greet" | "open") => void },
  ) {
    this.now = { ...LOOKS[options.from ? "wake" : "away"] };
    if (options.from) this.woke = 0;
    this.light.attach(holder);
    if (this.light.tier) root.dataset.light = "lite";
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(() => this.measure());
      this.observer.observe(root);
    }
    this.measure();
    for (const [name, handler] of this.listeners) root.addEventListener(name, handler, { passive: true });
    this.calm?.addEventListener?.("change", this.run);
  }

  stop() {
    this.wakeUp();
    cancelAnimationFrame(this.frame);
    clearTimeout(this.glance);
    this.observer?.disconnect();
    this.calm?.removeEventListener?.("change", this.run);
    for (const [name, handler] of this.listeners) this.root.removeEventListener(name, handler);
    this.light.detach(this.holder);
  }

  show(moment: Moment, small: boolean) {
    if (moment !== this.moment) { this.moment = moment; this.since = 0; }
    this.small = small;
    this.run();
  }

  /** He was tapped, or an answer was: a small press, like a nod. */
  nudge() { this.press = 0; this.kick = 1; this.run(); }
  /** One thin ring of light from whatever was tapped. */
  ringFrom(element: Element) {
    if (this.calm?.matches) return;
    const box = element.getBoundingClientRect(), root = this.root.getBoundingClientRect();
    this.tap = [box.left + box.width / 2 - root.left, box.top + box.height / 2 - root.top];
    this.tapped = 0;
    this.run();
  }

  private point = (event: Event) => {
    const { clientX, clientY } = event as PointerEvent;
    const root = this.root.getBoundingClientRect();
    this.finger = [clientX - root.left, clientY - root.top];
    this.quiet = 0;
    this.run();
  };
  private listeners: Array<[string, (event: Event) => void]> = [
    ["pointermove", (event) => this.point(event)],
    ["pointerdown", (event) => { this.down = true; this.point(event); }],
    ["pointerup", () => { this.down = false; }],
    ["pointercancel", () => { this.down = false; this.quiet = 99; }],
    ["pointerleave", () => { this.down = false; this.quiet = Math.max(this.quiet, WATCHES - 0.3); }],
  ];

  private measure() {
    this.width = this.root.clientWidth;
    this.height = this.root.clientHeight;
    this.light.resize(this.width, this.height);
    let x = this.pop.offsetWidth / 2, y = this.pop.offsetHeight / 2;
    for (let element: HTMLElement | null = this.pop; element && element !== this.root; element = element.offsetParent as HTMLElement | null) { x += element.offsetLeft; y += element.offsetTop; }
    this.stand = [x, y];
    this.run();
  }

  private run = () => {
    clearTimeout(this.glance);
    this.wakeUp();
    if (this.calm?.matches) { this.settle(); return; }
    if (!this.frame) this.frame = requestAnimationFrame(this.step);
  };

  private wakeUp() { clearTimeout(this.nap); this.nap = undefined; }

  /**
   * The next picture, `wait` ms from the last one. Asking for every refresh of a 90 or 120 Hz screen only to skip most of
   * them keeps the phone busy for nothing, so it sleeps until just before the one it needs.
   */
  private later(wait: number) {
    const sleep = wait - 4;
    if (sleep <= this.beat - 4 || this.beat > 40) { this.slept = 0; this.frame = requestAnimationFrame(this.step); return; }
    this.slept = wait;
    this.nap = setTimeout(() => { this.nap = undefined; this.frame = requestAnimationFrame(this.step); }, sleep);
  }

  /** Reduce Motion: the light is lit and still, and so is he. */
  private settle() {
    this.wakeUp();
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.now = { ...LOOKS[this.moment] };
    this.level = this.kick = this.pull = 0;
    this.woke = this.tapped = 99;
    this.draw();
  }

  private step = (ms: number) => {
    this.frame = 0;
    // The first picture sets the clock: on a slow phone he starts when he can be seen, not while the page is being made.
    if (!this.started) { this.started = true; this.last = this.lastTick = ms - 16; }
    const gap = ms - this.lastTick;
    if (!this.slept && gap > 3) this.beat = Math.min(this.beat, gap);
    this.watchPace(gap - this.slept);
    this.slept = 0;
    this.lastTick = ms;
    const travels = this.woke < POPPED + 1.4, touched = this.quiet < WATCHES;
    const lively = travels || touched || this.press < 0.5 || this.tapped < 0.8 || this.level > 0.03 || this.moment === "think";
    // Every frame while he travels or a finger is down; 60 a second for the light; half that when it only drifts.
    const wait = travels || touched ? 0 : lively ? 12.5 : 28;
    if (ms - this.last < wait) { this.frame = requestAnimationFrame(this.step); return; }
    const passed = (ms - this.last) / 1000, dt = Math.min(passed, 0.05);
    this.last = ms;
    this.since += dt; this.quiet += dt; this.press += dt; this.tapped += dt; this.age += dt;
    // When the phone stalls while the page is being made, his rise waits: he never skips the middle of the screen.
    if (this.options.from) this.wake(this.woke + Math.min(passed, LONGEST_STEP));

    const look = LOOKS[this.moment], rests = this.moment === "rest";
    this.now.strength = near(this.now.strength, look.strength, dt, this.moment === "away" ? 0.12 : 0.42);
    this.now.width = near(this.now.width, look.width, dt, 0.38);
    this.now.speed = near(this.now.speed, look.speed, dt, 0.38);
    this.now.low = near(this.now.low, look.low, dt, 0.38);
    this.now.gathered = near(this.now.gathered, look.gathered, dt, 0.5);
    this.flow = near(this.flow, rests ? 0 : 1, dt, 0.4);
    this.time += dt * this.flow;
    this.turn += dt * this.now.speed;
    const heard = this.voice();
    this.level = near(this.level, heard, dt, heard > this.level ? 0.06 : 0.2);
    this.kick = near(this.kick, 0, dt, 0.3);
    const pull = this.quiet < WATCHES && this.moment !== "away" ? (this.down ? 1 : 0.62) : 0;
    this.pull = near(this.pull, pull, dt, pull > this.pull ? 0.12 : 0.4);

    this.place();
    const still = this.gaze(dt);
    const drawn = this.draw();
    if (still && !drawn && !lively && rests) this.pause();
    else this.later(wait);
  };

  /** Nothing is moving: the loop ends, and wakes for a small glance now and then. */
  private pause() {
    this.glance = setTimeout(() => {
      this.lookAround();
      this.last = this.lastTick = performance.now();
      this.run();
    }, 1300 + Math.random() * 2600);
  }

  private wake(seconds: number) {
    const before = this.woke;
    this.woke = seconds;
    if (before < AWAKE && seconds >= AWAKE) this.options.onStage("greet");
    if (before < POPPED && seconds >= POPPED) this.options.onStage("open");
  }

  /** A phone that can't keep up gets a lighter picture. Slow moments while a page is still loading don't count. */
  private watchPace(gap: number) {
    if (this.age < 2 || gap > 250) return;
    this.slow = Math.max(0, this.slow + (gap > 24 ? 1 : -0.5));
    if (this.slow < 40) return;
    this.slow = 0;
    if (this.light.easeOff()) this.root.dataset.light = "lite";
  }

  private voice(): number {
    if (this.moment === "open" || this.moment === "say") return voiceLevel() ?? 0;
    if (this.moment === "tell") return voiceLevel() ?? 0.6 * syllables(this.time);
    return 0;
  }

  private put(element: HTMLElement | null | undefined, property: "transform" | "opacity" | "scale", value: string) {
    if (!element) return;
    let was = this.written.get(element);
    if (!was) this.written.set(element, (was = {}));
    if (was[property] === value) return;
    was[property] = value;
    element.style[property] = value;
  }

  /**
   * Where he stands. Called by name, he leaves the badge that heard it, comes up to the middle of the screen and, as
   * Thozhan opens, travels on to his place at the top: one character the whole way.
   */
  private place() {
    const t = this.woke;
    const press = -0.075 * bump(this.press, 0.06, 0.045) + 0.04 * bump(this.press, 0.2, 0.07), breath = 1 + 0.022 * this.level;
    let sx = breath * (1 - press), sy = breath * (1 + press), move = "";
    if (this.options.from && t < POPPED + 1.4) {
      const from = this.options.from, middle = [this.width / 2, this.height * 0.53];
      // Always from his big place: .vt-charbtn itself brings him to the small one, so he makes no jump when the talk begins.
      const x = this.stand[0], y = this.stand[1] + DROP;
      const home = spring(t - POPPED, 9.5, 1), size = spring(t - 0.06, 14, 0.66), rise = spring(t - 0.06, 13, 0.8), across = spring(t - 0.06, 15, 1);
      const cx = from[0] + (middle[0] - from[0]) * across, cy = from[1] + (middle[1] - from[1]) * rise;
      const grown = (0.1 + 1.06 * size) * (1 - home) + home, give = 0.1 * bump(t, 0.17, 0.08) - 0.045 * bump(t, 0.38, 0.08);
      const left = ((cx + (x - cx) * home - x) / BIG).toFixed(2), top = ((cy + (y - cy) * home - y) / BIG).toFixed(2);
      move = `translate3d(${left}px,${top}px,0) rotate(${(-9 * bump(t, 0.19, 0.12)).toFixed(2)}deg) `;
      sx *= grown * (1 - give);
      sy *= grown * (1 + give);
      this.put(this.pop, "opacity", Math.min(1, t / 0.07).toFixed(3));
    }
    this.put(this.pop, "transform", `${move}scale(${sx.toFixed(3)},${sy.toFixed(3)})`);
  }

  private lookAround() {
    const answers = this.small && Math.random() < 0.35;
    this.idle = answers ? { x: 0.45, y: 0.7, left: 1.2 } : { x: (Math.random() - 0.5) * 0.3, y: (Math.random() - 0.5) * 0.2, left: 1.3 + Math.random() * 1.6 };
  }

  /** Where he looks. A finger comes first; else what matters now: your words, the tiles as they fill. Returns whether he has stopped moving. */
  private gaze(dt: number): boolean {
    const { moment, since } = this;
    let x = 0, y = 0;
    if (this.quiet < WATCHES && moment !== "wake") {
      const dx = this.finger[0] - this.stand[0], dy = this.finger[1] - this.stand[1] - (this.small ? 0 : DROP), away = Math.hypot(dx, dy) || 1, reach = Math.min(1, away / 170);
      x = (dx / away) * reach;
      y = (dy / away) * reach;
    } else if (moment !== "wake") {
      if (moment === "open" && !this.small && since > 0.9 && since < 1.5) y = 0.85;
      else if (moment === "say" && since % 2.1 < 1.45) { x = 0.4; y = 0.7; }
      else if (moment === "think") { x = 0.2 * Math.sin(this.time * 1.1); y = -0.3; }
      else if (moment === "tell" && since > 0.6 && since < 1.3) { x = -0.5; y = 0.85; }
      this.idle.left -= dt;
      if (this.idle.left < 0 && moment !== "rest") this.lookAround();
      x += this.idle.x;
      y += this.idle.y;
    }
    // Eyes first, then the head.
    const { eyes, head } = this;
    eyes.x = near(eyes.x, x, dt, 0.05); eyes.y = near(eyes.y, y, dt, 0.05);
    head.x = near(head.x, x, dt, 0.19); head.y = near(head.y, y, dt, 0.19);
    const parts = this.parts;
    if (!parts.face?.isConnected) for (const name of ["face", "tilt", "visor", "glare", "light"] as const) parts[name] = this.pop.querySelector<HTMLElement>(`.thz-${name}`);
    this.put(parts.face, "transform", `translate3d(${(eyes.x * 12).toFixed(2)}px,${(eyes.y * 7.5).toFixed(2)}px,0)`);
    this.put(parts.visor, "transform", `translate3d(${(head.x * 3).toFixed(2)}px,${(head.y * 2.2).toFixed(2)}px,0)`);
    this.put(parts.glare, "transform", `translate3d(${(-head.x * 6).toFixed(2)}px,${(-head.y * 2).toFixed(2)}px,0)`);
    this.put(parts.tilt, "transform", `perspective(560px) translate3d(${(head.x * 3).toFixed(2)}px,${(head.y * 2 + this.level * 2.6).toFixed(2)}px,0) rotateX(${(-head.y * 10 - this.level * 3).toFixed(2)}deg) rotateY(${(head.x * 16).toFixed(2)}deg)`);
    const speaks = moment === "open" || moment === "say" || moment === "tell";
    this.put(parts.light, "scale", speaks ? `${(1 + this.level * 2.3).toFixed(3)} ${(1 + this.level * 0.5).toFixed(3)}` : "");
    if (moment === "open" || moment === "say") {
      if (!this.mic?.isConnected) this.mic = this.root.querySelector<HTMLElement>(".vt-mic");
      const level = this.level.toFixed(2);
      if (this.mic && this.mic.style.getPropertyValue("--lv") !== level) this.mic.style.setProperty("--lv", level);
    }
    return head.x === x && head.y === y && eyes.x === x && eyes.y === y;
  }

  private draw(): boolean {
    const { now } = this, opening = this.options.from ? Math.min(this.woke / 1.25, 1) : 1, ring = Math.min(this.tapped / 0.75, 1);
    return this.light.draw({
      origin: this.options.from ?? [0, 0], finger: this.finger, tap: this.tap,
      pull: this.pull, ringSize: 30 + 230 * (1 - Math.pow(1 - ring, 2.4)), ring: ring < 1 ? Math.min(ring / 0.1, 1) * Math.pow(1 - ring, 1.2) : 0,
      strength: now.strength, width: now.width, gathered: now.gathered, low: now.low, level: Math.min(1, this.level + this.kick * 0.5),
      turn: this.turn, time: this.time,
      wave: opening < 1 ? (Math.hypot(this.width, this.height) + 300) * (1 - Math.pow(1 - opening, 2.1)) : 5000,
      waveStrength: opening < 1 ? Math.min(opening / 0.08, 1) * Math.pow(1 - opening, 0.7) : 0,
    });
  }
}
