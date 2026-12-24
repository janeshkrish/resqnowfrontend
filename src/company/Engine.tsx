import { Fragment, type ReactNode } from "react";

import { mark } from "./data/shapes";
import { picture } from "./kit";

/** Who asks, in their words, and the help that sets off. What happens in between stays ours, and is not explained. */
const CASES = [
  { vehicle: "v-bike", name: "Two-wheeler", says: "My back tyre is flat", icon: "i-flat-tire", help: "Tyre help" },
  { vehicle: "v-car", name: "Car", says: "It won’t start", icon: "i-battery", help: "Battery help" },
  { vehicle: "v-truck", name: "Commercial vehicle", says: "Brakes feel wrong", icon: "i-mechanical", help: "A truck mechanic" },
  { vehicle: "v-ev", name: "Electric vehicle", says: "Out of charge", icon: "i-ev-charging", help: "A mobile charger" },
];
const ROWS = [84, 236, 392, 552];
const W = 1392, H = 640;
const at = (x: number, y: number) => ({ left: `${(x / W * 100).toFixed(3)}%`, top: `${(y / H * 100).toFixed(3)}%` });

/** The Intelligent Dispatch Engine: a vehicle asks, the engine turns, help sets off. */
export function Engine({ small = false }: { small?: boolean }) {
  const [cx, cy, size, ox, oy] = small ? [624, 322, 620, 1172, 500] : [716, 312, 660, 1214, 312];
  return (
    <div className={`eng${small ? " sml" : ""}`} data-eng={[cx, cy, size, ox, oy].join(",")}>
      <canvas className="el" data-el aria-hidden="true" />
      <i className="esh" style={{ ...at(cx, cy + size * 0.455), width: `${(size * 0.62 / W * 100).toFixed(2)}%` }} />
      <span className="eg" style={{ ...at(cx, cy), width: `${(size / W * 100).toFixed(3)}%` }}>
        <img src={picture("eng.webp")} alt="The Intelligent Dispatch Engine" />
        <canvas data-eg aria-hidden="true" />
      </span>
      {CASES.map((each, i) => (
        <Fragment key={each.name}>
          <button type="button" className="ev" data-ev={i} aria-label={each.name} style={at(150, ROWS[i])}><img src={picture(`${each.vehicle}.webp`)} alt="" className={i ? undefined : "bk"} /></button>
          <span className="eb" data-eb style={at(276, ROWS[i])}>{each.says}</span>
        </Fragment>
      ))}
      {CASES.map((each) => (
        <span key={each.name} className="eo" data-eo style={at(ox, oy)}><img src={picture(`${each.icon}.webp`)} alt="" /><b>{each.help}</b><i>On the way</i></span>
      ))}
    </div>
  );
}

/* ---------- four quiet line drawings ---------- */
const r = (value: number) => +value.toFixed(1);
const count = (n: number) => Array.from({ length: n }, (_, i) => i);
const drawing = (children: ReactNode) => <svg viewBox="0 0 280 220" aria-hidden="true">{children}</svg>;

const precise = drawing(count(17).map((i) => {
  const u = i / 16;
  return <circle key={i} cx={r(116 + 68 * u)} cy={r(112 - 34 * u)} r={r(98 * Math.pow(1 - u, 0.86) + 5)} className={i === 16 ? "rf" : i > 13 ? "rs" : undefined} />;
}));
const live = drawing(count(19).map((i) => {
  const y = 34 + i * 9.4;
  const points = count(64).map((k) => {
    const x = 14 + k * 4, near = Math.exp(-Math.pow((x - 140 - 34 * Math.sin(i * 0.5)) / 46, 2));
    return `${x} ${r(y - near * (22 + 16 * Math.sin(i * 1.3)) - near * 8 * Math.sin(x / 9 + i))}`;
  });
  return <path key={i} d={`M${points.join("L")}`} className={i === 11 ? "rs k" : undefined} />;
}));
const always = drawing(
  <>
    {count(96).map((i) => {
      const a = i / 96 * Math.PI * 2 - Math.PI / 2, day = Math.max(0, Math.sin(a)), end = 74 + 26 * Math.pow(day, 0.8) + (i % 8 ? 0 : 6);
      return <line key={i} x1={r(140 + 58 * Math.cos(a))} y1={r(112 + 58 * Math.sin(a))} x2={r(140 + end * Math.cos(a))} y2={r(112 + end * Math.sin(a))} />;
    })}
    <g className="hand"><line className="rs k" x1="140" y1="112" x2="140" y2="12" /><circle className="rf" cx="140" cy="112" r="5" /></g>
  </>,
);
const ours = drawing(
  <g transform="translate(140 110)">
    {count(9).map((i) => <path key={i} d={mark.body} transform={`scale(${(0.245 - i * 0.0165).toFixed(4)}) translate(-357 -412)`} className={i ? undefined : "rs"} />)}
    <path d={mark.blade} transform="scale(.235) translate(-357 -412)" className="rf" />
  </g>,
);
const DRAWINGS = { precise, live, always, ours };
/** One of the four line drawings beside the engine. */
export const Drawing = ({ of }: { of: keyof typeof DRAWINGS }) => DRAWINGS[of];
