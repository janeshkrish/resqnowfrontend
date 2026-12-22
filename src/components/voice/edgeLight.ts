import { FRAGMENT, VERTEX } from "./edgeLightShader";

export type LightFrame = {
  /** Where the wave starts, the finger, and the last tap, in CSS pixels. */
  origin: readonly [number, number]; finger: readonly [number, number]; tap: readonly [number, number];
  pull: number; ringSize: number; ring: number;
  strength: number; width: number; gathered: number; low: number; level: number;
  turn: number; time: number; wave: number; waveStrength: number;
};
const PAIRS = ["R", "O", "T", "K"] as const;
const NUMBERS = ["tp", "tr", "ta", "D", "rad", "ph", "tt", "en", "w", "lvl", "gat", "low", "wv", "wa"] as const;
type Uniform = (typeof PAIRS)[number] | (typeof NUMBERS)[number];

const touchPhone = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
/** Screens cut the light off at their own rounded corners only when the page fills them: the app, or added to the home screen. */
const fillsScreen = () => typeof matchMedia === "function" && matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
/** A phone with little to spare starts on the light version instead of finding out by stuttering. */
const modest = () => {
  const { deviceMemory, hardwareConcurrency } = navigator as Navigator & { deviceMemory?: number };
  return (deviceMemory !== undefined && deviceMemory <= 3) || (hardwareConcurrency !== undefined && hardwareConcurrency <= 4);
};

/**
 * The light, drawn on one canvas that is made once and kept: preparing it takes a moment the first time, so it is ready
 * before "Hey ResQNow" is ever said (warmThozhan.ts). Without WebGL, or with only the slow software kind, the holder
 * shows a still red edge instead (.vt-light.is-plain).
 */
export class EdgeLight {
  readonly canvas = document.createElement("canvas");
  /** 0 full · 1 fewer pixels and no frosted glass over the light · 2 fewer still. It only ever steps down. */
  tier = 0;
  private gl: WebGLRenderingContext | null = null;
  private at: Partial<Record<Uniform, WebGLUniformLocation | null>> = {};
  private holder: HTMLElement | null = null;
  private width = 0;
  private height = 0;
  private last = "";

  constructor() {
    if (touchPhone() && modest()) this.tier = 1;
    this.canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); this.gl = null; });
    this.canvas.addEventListener("webglcontextrestored", () => { this.last = ""; this.holder?.style.removeProperty("opacity"); this.prepare(); });
    this.prepare();
    this.canvas.dataset.plain = String(!this.gl);
  }

  private prepare() {
    if (typeof WebGLRenderingContext === "undefined") return;
    const gl = this.canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true, powerPreference: "low-power" });
    const program = gl?.createProgram();
    if (!gl || !program) return;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type);
      if (!shader) return;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    for (const name of [...PAIRS, ...NUMBERS]) this.at[name] = gl.getUniformLocation(program, name);
    this.gl = gl;
  }

  attach(holder: HTMLElement) {
    this.holder = holder;
    this.last = "";
    const plain = this.canvas.dataset.plain === "true";
    holder.classList.toggle("is-plain", plain);
    if (!plain) holder.append(this.canvas);
  }

  /** Off the screen it keeps its preparation but not its picture's memory. */
  detach(holder: HTMLElement) {
    if (this.holder !== holder) return;
    this.holder = null;
    this.canvas.remove();
    this.canvas.width = this.canvas.height = 1;
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.last = "";
  }

  /** This device can't keep up: draw less. Returns whether there was anything left to give up. */
  easeOff() {
    if (this.tier >= 2) return false;
    this.tier++;
    this.last = "";
    return true;
  }

  /** Draws only when something has changed; returns whether it did. */
  draw(frame: LightFrame) {
    const { width, height, gl } = this;
    if (!width || !height) return false;
    const values = [frame.strength, frame.width, frame.gathered, frame.low, frame.level, frame.turn, frame.time, frame.pull, frame.ring, frame.ring ? frame.ringSize : 0,
      frame.waveStrength, frame.waveStrength ? frame.wave : 0, frame.pull ? frame.finger[0] : 0, frame.pull ? frame.finger[1] : 0];
    const now = values.map((value) => value.toFixed(3)).join();
    if (now === this.last) return false;
    this.last = now;
    if (!gl) {
      if (this.holder) this.holder.style.opacity = Math.min(1, frame.strength * (0.8 + 0.2 * frame.level)).toFixed(2);
      return true;
    }
    const sharp = Math.min(window.devicePixelRatio || 1, touchPhone() ? 1.5 : 2);
    const scale = [sharp, Math.min(sharp, 1), 0.7][this.tier];
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const wide = width > 700;
    const pair = (name: Uniform, [x, y]: readonly [number, number]) => gl.uniform2f(this.at[name] ?? null, x, y);
    const number = (name: Uniform, value: number) => gl.uniform1f(this.at[name] ?? null, value);
    pair("R", [width, height]); pair("O", frame.origin); pair("T", frame.finger); pair("K", frame.tap);
    number("D", h / height); number("rad", !wide && fillsScreen() ? 44 : 0);
    number("tp", frame.pull); number("tr", frame.ringSize); number("ta", frame.ring);
    number("en", frame.strength); number("w", frame.width * (wide ? 1.3 : 1)); number("gat", frame.gathered); number("low", frame.low); number("lvl", frame.level);
    number("ph", frame.turn); number("tt", frame.time); number("wv", frame.wave); number("wa", frame.waveStrength);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  /** One small invisible drawing, so the graphics chip has everything prepared. */
  warm() {
    if (this.holder || !this.gl) return;
    this.resize(64, 64);
    this.draw({ origin: [0, 0], finger: [0, 0], tap: [0, 0], pull: 0, ringSize: 0, ring: 0, strength: 1, width: 6, gathered: 0, low: 0.5, level: 0.2, turn: 1, time: 1, wave: 500, waveStrength: 0 });
    this.canvas.width = this.canvas.height = 1;
  }
}

let light: EdgeLight | null = null;
export const edgeLight = () => (light ??= new EdgeLight());
