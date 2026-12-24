/* eslint-disable @typescript-eslint/no-explicit-any -- the drawings this drives are plain JavaScript */
import { useEffect, useRef, useState } from "react";

import { flow } from "./lines";
import { reel } from "./reel";
import { rides } from "./ride";
import { thozhan } from "./thozhan";

type Frame = (now: number) => void;
type Start = (stage: Stage, still: boolean) => void;

/**
 * One page's motion. Everything it starts (observers, loops, timers, listeners) is stopped when the page is left, and
 * nothing is drawn while it is out of sight. With "reduce motion" on, each page shows its finished picture instead.
 */
export class Stage {
  root: any = null;
  state: any = {};
  /** Choices a visitor has made: a list that moves on by itself stops once someone picks from it. */
  held: Record<string, boolean> = {};
  offs: Array<() => void> = [];
  /** Draws the still picture again after a choice, when motion is reduced. */
  redo?: () => void;
  [extra: string]: any;

  private observers: IntersectionObserver[] = [];
  private animations: Animation[] = [];
  private timers: number[] = [];
  private loops = new Set<Frame>();
  private frame = 0;

  constructor(private change: (update: any) => void) {}

  setState(update: any) { this.change(update); }
  still() { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
  all(selector: string): any[] { return this.root ? [...this.root.querySelectorAll(selector)] : []; }
  one(selector: string): any { return this.root?.querySelector(selector) ?? null; }
  cl = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
  out = (x: number) => 1 - Math.pow(1 - x, 4);
  io = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  /** Plays an element in from somewhere; it ends where the page already puts it. */
  run(element: any, frames: Keyframe[], options: KeyframeAnimationOptions = {}) {
    if (!element?.animate) return null;
    const animation = element.animate(frames, { easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards", ...options });
    this.animations.push(animation);
    return animation;
  }

  /** Calls back when an element comes into sight and leaves it; with `once`, only the first time. */
  see(element: any, callback: (seen: any, element?: any) => void, threshold = 0, once = false) {
    if (!element) return;
    const observer = new IntersectionObserver((entries) => {
      const seen = entries[entries.length - 1].isIntersecting;
      if (!once) callback(seen, element);
      else if (seen) { observer.disconnect(); callback(element); }
    }, { threshold });
    observer.observe(element);
    this.observers.push(observer);
  }

  /** An event listener that goes away with the page. */
  listen(target: EventTarget, type: string, callback: (event: any) => void, options?: AddEventListenerOptions) {
    target.addEventListener(type, callback, options);
    this.offs.push(() => target.removeEventListener(type, callback, options));
  }

  /** Runs on every frame until the returned function is called. The page shares one frame loop. */
  loop(callback: Frame) {
    this.loops.add(callback);
    if (!this.frame) {
      const tick = (now: number) => {
        this.frame = this.loops.size ? requestAnimationFrame(tick) : 0;
        this.loops.forEach((each) => each(now));
      };
      this.frame = requestAnimationFrame(tick);
    }
    return () => { this.loops.delete(callback); };
  }

  /** Every few seconds, while the element is in sight and the tab is open. */
  every(element: any, ms: number, callback: () => void) {
    if (!element || this.still()) return;
    let seen = false;
    this.see(element, (now) => { seen = now; }, 0.35);
    this.timers.push(window.setInterval(() => { if (seen && !document.hidden) callback(); }, ms));
  }

  mount(root: HTMLElement, start?: Start) {
    this.root = root;
    const still = this.still();
    if (!still) {
      this.all("[data-in]").forEach((element) => this.see(element, () => this.run(element, [{ opacity: 0, transform: "translateY(28px)" }, { opacity: 1, transform: "none" }], { duration: 900, delay: 90 * Number(element.getAttribute("data-in") || 0) }), 0.1, true));
      this.all("[data-line]").forEach((element) => this.see(element, () => {
        element.querySelectorAll(".wd").forEach((word: Element, i: number) => this.run(word.firstElementChild, [{ transform: "translateY(108%)" }, { transform: "none" }], { duration: 1000, delay: 60 + i * 65 }));
      }, 0.2, true));
    }
    this.all("canvas[data-fx]").forEach((canvas) => flow(this, canvas));
    this.all("[data-stack]").forEach((box) => reel(this, box));
    this.all("[data-rides]").forEach((box) => rides(this, box));
    this.all("canvas[data-tz]").forEach((canvas) => thozhan(this, canvas));
    start?.(this, still);
  }

  unmount() {
    this.observers.forEach((observer) => observer.disconnect());
    this.animations.forEach((animation) => animation.cancel());
    this.offs.forEach((off) => off());
    this.timers.forEach((timer) => clearInterval(timer));
    cancelAnimationFrame(this.frame);
    this.observers = []; this.animations = []; this.offs = []; this.timers = [];
    this.loops.clear();
    this.frame = 0;
    this.redo = undefined;
  }
}

/** Every group of buttons starts on its first choice, unless the page says otherwise. */
const FIRST = { a: 0, b: 0, c: 0, d: 0, e: 0 };

/** A page's motion and its choices. `on`, `is` and `set` give a group of buttons its look, its state and its click. */
export function useStage(start?: Start, initial: Record<string, any> = {}) {
  const [state, setAll] = useState<Record<string, any>>({ ...FIRST, ...initial });
  const root = useRef<any>(null);
  const change = (update: any) => setAll((now) => ({ ...now, ...(typeof update === "function" ? update(now) : update) }));
  const [stage] = useState(() => new Stage(change));
  stage.state = state;
  // The motion belongs to the markup, so it starts once with it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { stage.mount(root.current, start); return () => stage.unmount(); }, []);
  useEffect(() => { stage.redo?.(); }, [stage, state]);
  return {
    root, state, stage, change,
    on: (key: string, value: unknown) => (state[key] === value ? "on" : ""),
    is: (key: string, value: unknown) => state[key] === value,
    set: (key: string, value: unknown) => () => { stage.held[key] = true; change({ [key]: value }); },
  };
}
export type Ui = ReturnType<typeof useStage>;
