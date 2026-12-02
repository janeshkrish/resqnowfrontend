import { WORDMARK_INK, WORDMARK_LETTERS, WORDMARK_Q_BLADE, WORDMARK_Q_BODY, WORDMARK_RED } from "./wordmark";

/**
 * The opening: the letters give way, the stroke drives in and brakes, and that is the Q.
 * Every frame is drawn from one time value, in seconds, so a frame can be checked on its own.
 */
export const SPLASH = { give: [0.2, 0.62], go: [0.38, 1.02], cut: 1.45 } as const;
/** When the closed name is fully there: what the phone's own launch picture already shows. */
export const SPLASH_READY = 0.12;

type Point = readonly [number, number];
type Table = { points: Point[]; along: number[]; length: number };

/** Android's launch picture can only be 192dp wide, so the name starts a little smaller than it ends. */
const START = 0.27;
const END = 0.3;
const CENTRE_X = 751.5;
const CENTRE_Y = 460;
const CLOSED_BY = 90;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const seg = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

const ease = (x1: number, y1: number, x2: number, y2: number) => (x: number) => {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let t = x;
  for (let i = 0; i < 8; i += 1) {
    const q = 1 - t;
    const value = 3 * q * q * t * x1 + 3 * q * t * t * x2 + t * t * t - x;
    const slope = 3 * q * q * x1 + 6 * q * t * (x2 - x1) + 3 * t * t * (1 - x2);
    t -= value / (slope || 1e-6);
  }
  const q = 1 - t;
  return 3 * q * q * t * y1 + 3 * q * t * t * y2 + t * t * t;
};
const move = ease(0.7, 0, 0.12, 1);
const brake = (u: number) => 1 - (1 - u) ** 2.7;
/** A small push that rises and settles, without swinging back. */
const nudge = (t: number, at: number, size: number) => {
  const u = (t - at) / 0.075;
  return u <= 0 ? 0 : size * u * Math.exp(1 - u);
};

const table = (points: Point[]): Table => {
  const along = [0];
  for (let i = 1; i < points.length; i += 1) along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return { points, along, length: along[along.length - 1] };
};
const curve = (a: Point, b: Point, c: Point, d: Point, steps = 120): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const q = 1 - t;
    const on = (k: 0 | 1) => q * q * q * a[k] + 3 * q * q * t * b[k] + 3 * q * t * t * c[k] + t * t * t * d[k];
    return [on(0), on(1)] as const;
  });
const at = (path: Table, distance: number): Point => {
  const s = Math.max(0, Math.min(path.length, distance));
  let lo = 0;
  let hi = path.along.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path.along[mid] <= s) lo = mid;
    else hi = mid;
  }
  const f = (s - path.along[lo]) / (path.along[hi] - path.along[lo] || 1);
  return [mix(path.points[lo][0], path.points[hi][0], f), mix(path.points[lo][1], path.points[hi][1], f)];
};

export type SplashMark = { draw: (context: CanvasRenderingContext2D, t: number) => void };

/** Lays the opening out for one screen size, in CSS pixels. */
export function createSplashMark(width: number, height: number): SplashMark {
  const cx = width / 2;
  const cy = height / 2;
  const letters = WORDMARK_LETTERS.map((letter) => ({ ...letter, shape: new Path2D(letter.path) }));
  const body = new Path2D(WORDMARK_Q_BODY);
  const blade = new Path2D(WORDMARK_Q_BLADE);
  const unit = END / 4;
  const q = (x: number, y: number): Point => [cx + (637 + x / 4 - CENTRE_X) * END, cy + (380 + y / 4 - CENTRE_Y) * END];

  // The way in: from below the screen to the widest part of the blade, then along it and round.
  const entry = q(256, 602);
  const toward = q(330, 515);
  const span = Math.hypot(toward[0] - entry[0], toward[1] - entry[1]);
  const direction: Point = [(toward[0] - entry[0]) / span, (toward[1] - entry[1]) / span];
  const bottom = Math.max(entry[1] + 498, height + 60);
  const way = table(curve([cx - 229, bottom], [cx - 185, mix(entry[1], bottom, 0.52)], [entry[0] - direction[0] * 150, entry[1] - direction[1] * 150], entry));
  const ribbon = table(curve(q(256, 602), q(345, 500), q(430, 424), q(560, 398)));
  const ring = table(
    Array.from({ length: 161 }, (_, i) => {
      const angle = 0.1 - (i / 160) * 6.5;
      return q(357 + Math.cos(angle) * 254, 370 + Math.sin(angle) * 290);
    }),
  );
  const foot = table([q(420, 640), q(660, 752)]);
  const total = way.length + ribbon.length + ring.length;
  const tip = way.length - 19;

  const scale = 4;
  const corner = q(-20, -20);
  let layer: HTMLCanvasElement | null = null;
  const masked = (context: CanvasRenderingContext2D, shape: Path2D, reveal: (g: CanvasRenderingContext2D) => void) => {
    if (!layer) {
      layer = document.createElement("canvas");
      layer.width = 90 * scale;
      layer.height = 100 * scale;
    }
    const g = layer.getContext("2d");
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, layer.width, layer.height);
    g.setTransform(scale, 0, 0, scale, -corner[0] * scale, -corner[1] * scale);
    reveal(g);
    g.globalCompositeOperation = "source-in";
    g.setTransform(scale * unit, 0, 0, scale * unit, 20 * unit * scale, 20 * unit * scale);
    g.fillStyle = WORDMARK_RED;
    g.fill(shape);
    context.drawImage(layer, corner[0], corner[1], 90, 100);
  };
  const run = (g: CanvasRenderingContext2D, path: Table, distance: number, lineWidth: number) => {
    if (distance <= 0) return;
    const steps = Math.max(2, Math.ceil((distance / path.length) * 120));
    g.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const p = at(path, (distance * i) / steps);
      if (i) g.lineTo(p[0], p[1]);
      else g.moveTo(p[0], p[1]);
    }
    g.lineWidth = lineWidth;
    g.lineCap = "butt";
    g.lineJoin = "round";
    g.strokeStyle = "#000";
    g.stroke();
  };
  const flood = (g: CanvasRenderingContext2D) => {
    g.fillStyle = "#000";
    g.fillRect(corner[0], corner[1], 90, 100);
  };
  const whole = (context: CanvasRenderingContext2D, shape: Path2D) => {
    const origin = q(0, 0);
    context.save();
    context.translate(origin[0], origin[1]);
    context.scale(unit, unit);
    context.fillStyle = WORDMARK_RED;
    context.fill(shape);
    context.restore();
  };

  const drawLetters = (context: CanvasRenderingContext2D, t: number) => {
    const shown = seg(t, 0, SPLASH_READY);
    const size = mix(START, END, move(seg(t, SPLASH.give[0], SPLASH.give[1])));
    letters.forEach((letter, index) => {
      const open = move(seg(t, SPLASH.give[0] + letter.order * 0.016, SPLASH.give[1] - (2 - letter.order) * 0.016));
      const shift = -letter.side * CLOSED_BY * (1 - open);
      const push = letter.side > 0 ? nudge(t, 0.84 + (2 - letter.order) * 0.035, 1.5) : 0;
      context.save();
      context.globalAlpha = shown;
      context.translate(cx + push, cy);
      context.scale(size, size);
      context.translate(shift - CENTRE_X, -CENTRE_Y);
      context.fillStyle = WORDMARK_INK;
      context.fill(letter.shape, "evenodd");
      if (index === letters.length - 1) {
        context.globalAlpha = shown * seg(t, 1, 1.2);
        context.strokeStyle = WORDMARK_INK;
        context.lineWidth = 2.2;
        context.beginPath();
        context.arc(1200, 443, 11, 0, Math.PI * 2);
        context.stroke();
        context.font = "700 15px Manrope, sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText("R", 1200.4, 443.8);
      }
      context.restore();
    });
  };

  const drawStroke = (context: CanvasRenderingContext2D, head: number, tail: number) => {
    const end = Math.min(head, way.length + 10);
    if (end <= tail || tail >= tip - 0.5) return;
    const left: Point[] = [];
    const right: Point[] = [];
    for (let i = 0; i <= 64; i += 1) {
      const s = mix(tail, end, i / 64);
      const onWay = Math.min(s, way.length);
      const p = s <= way.length ? at(way, s) : at(ribbon, s - way.length);
      const next = s + 1 <= way.length ? at(way, s + 1) : at(ribbon, s + 1 - way.length);
      const step = Math.hypot(next[0] - p[0], next[1] - p[1]) || 1;
      // Wider where the road is close to you, and drawn to a point at its tail.
      const near = 1 + 2.6 * (1 - onWay / way.length) ** 1.4;
      const point = clamp((s - tail) / Math.max(19, (way.length - tail) * 0.8)) ** 0.75;
      const half = 3.6 * near * point * (s > way.length ? 1 - (s - way.length) * 0.012 : 1);
      const nx = -(next[1] - p[1]) / step;
      const ny = (next[0] - p[0]) / step;
      left.push([p[0] + nx * half, p[1] + ny * half]);
      right.unshift([p[0] - nx * half, p[1] - ny * half]);
    }
    context.beginPath();
    left.concat(right).forEach((p, i) => (i ? context.lineTo(p[0], p[1]) : context.moveTo(p[0], p[1])));
    context.closePath();
    context.fillStyle = WORDMARK_RED;
    context.fill();
  };

  const draw = (context: CanvasRenderingContext2D, t: number) => {
    context.fillStyle = "#FFFFFF";
    context.fillRect(0, 0, width, height);
    drawLetters(context, t);

    const u = seg(t, SPLASH.go[0], SPLASH.go[1]);
    if (u <= 0) return;
    if (u >= 1) {
      whole(context, blade);
      whole(context, body);
      return;
    }
    const head = brake(u) * total;
    const tail = mix(0, tip, move(seg(t, SPLASH.go[0] + 0.03, SPLASH.go[1] - 0.12)));
    drawStroke(context, head, tail);
    const inside = head - way.length;
    if (inside <= 0) return;
    masked(context, blade, (g) => (tail >= tip - 0.5 ? flood(g) : run(g, ribbon, inside, 22)));
    const round = inside - ribbon.length * 0.86;
    if (round <= 0) return;
    const k = clamp(round / (total - way.length - ribbon.length * 0.86));
    masked(context, body, (g) => {
      run(g, ring, ring.length * k, 21);
      run(g, foot, foot.length * seg(k, 0.86, 1), 15);
      if (k > 0.96) {
        g.globalAlpha = seg(k, 0.96, 1);
        flood(g);
        g.globalAlpha = 1;
      }
    });
  };

  return { draw };
}
