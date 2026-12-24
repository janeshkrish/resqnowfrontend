/* eslint-disable react-refresh/only-export-components -- small drawing helpers used inside other markup, not components of their own */
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { CHAPTERS, SCREENS } from "./data/film";
import { flow, line, mark as logo, ridePath, siteCode, street } from "./data/shapes";

/** A picture of this website. They are only fetched on the desktop site. */
export const picture = (name: string) => `/company/${name}`;

/** The ResQNow name in its own colours. The big one at the end of every page has parts that move. */
export const mark = (className = "", big = false) => (
  <svg className={`mark ${className}`} viewBox="312 372 878 212" role="img" aria-label="ResQNow">
    {logo.L.map((letter, i) => (
      <path key={i} className={`lw ${big ? `ltr o${letter.order}` : ""}`} fill="#162249" fillRule="evenodd" d={letter.d} />
    ))}
    <g transform="translate(637 380) scale(.25)" className={big ? "qbody" : undefined}>
      <path fill="#C5021E" d={logo.body} />
      <path fill="#C5021E" d={logo.blade} />
    </g>
  </svg>
);

export const appIcon = (className = "") => (
  <svg className={className} viewBox="0 0 512 512" role="img" aria-label="ResQNow app">
    <rect width="512" height="512" rx="114" fill="#fff" />
    <g transform="translate(113 90) scale(.4)">
      <path fill="#C5021E" d={logo.body} />
      <path fill="#C5021E" d={logo.blade} />
    </g>
  </svg>
);

const GLYPHS = {
  go: "M4 10h12M11 5l5 5-5 5", down: "M5 8l5 5 5-5", play: "M6 4l10 6-10 6z", pause: "M6 4h3v12H6zM11 4h3v12h-3z", again: "M15.5 8A6 6 0 1 0 16 11M16 4v4.5h-4.5",
};
export const ic = (name: keyof typeof GLYPHS, className = "") => (
  <svg className={`ic ${className}${name === "play" || name === "pause" ? " f" : ""}`} viewBox="0 0 20 20" aria-hidden="true"><path d={GLYPHS[name]} /></svg>
);
export const go = (text: string, to: string) => <Link className="go" to={to}>{text}{ic("go")}</Link>;
export const tick = <span className="okk"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>;

/** A headline whose words rise into place one after another. <br> starts a new line. */
export const rise = (text: string) => text.split("<br>").map((row, r) => (
  <Fragment key={r}>
    {r > 0 ? <br /> : null}
    {row.split(" ").map((word, i) => (
      <Fragment key={i}><span className="wd"><span>{word}</span></span>{" "}</Fragment>
    ))}
  </Fragment>
));

const LINES = { top: "1440/470", foot: "1440/760" };
/** Fine lines of light: a still picture, with light running along some of the lines. */
export const fx = (kind: keyof typeof LINES, className = "") => (
  <div className={`fx ${className}`} style={{ aspectRatio: LINES[kind] }} aria-hidden="true">
    <img src={picture(`fx-${kind}.webp`)} alt="" />
    <canvas data-fx={kind} />
  </div>
);

/* ---------- the phone ---------- */
const statusBar = (color: string) => (
  <div className="sb" style={{ color }} aria-hidden="true">
    <span>6:10</span>
    <u />
    <svg viewBox="0 0 64 12" fill="currentColor">
      <rect x="0" y="8" width="3" height="4" rx="1" /><rect x="4.6" y="5.5" width="3" height="6.5" rx="1" /><rect x="9.2" y="3" width="3" height="9" rx="1" /><rect x="13.8" y="0" width="3" height="12" rx="1" />
      <path d="M29 2c2.900 0 5.600 1.100 7.600 3l-1.400 1.500a9 9 0 0 0-12.400 0L21.400 5A11 11 0 0 1 29 2zm0 3.800c1.900 0 3.600.7 4.900 1.900l-1.500 1.500a5 5 0 0 0-6.800 0l-1.500-1.500A7.200 7.200 0 0 1 29 5.800zm0 3.700c.8 0 1.500.300 2.100.800L29 12.400l-2.100-2.100c.6-.5 1.300-.8 2.100-.8z" />
      <rect x="41" y=".6" width="20" height="10.8" rx="3.2" fill="none" stroke="currentColor" strokeWidth="1.1" opacity=".55" /><rect x="42.7" y="2.3" width="14" height="7.4" rx="1.8" />
    </svg>
  </div>
);

type PhoneOptions = { cls?: string; st?: CSSProperties; c?: string };
/** A phone `width` pixels wide around a screen drawn at 390 by 848. */
export const phone = (width: number, screen: ReactNode, { cls = "", st = {}, c = "#1B2440" }: PhoneOptions = {}) => {
  const edge = +(width * 0.0275).toFixed(2), scale = (width - 2 * edge) / 390;
  return (
    <div className={`p4 ${cls}`} style={{ width, height: +(848 * scale + 2 * edge).toFixed(1), "--u": `${(width / 360).toFixed(4)}px`, ...st } as CSSProperties}>
      <div className="gl" style={{ inset: edge }}>
        <div className="in" style={{ transform: `scale(${scale.toFixed(5)})` }}>{screen}{statusBar(c)}</div>
      </div>
    </div>
  );
};
/** A real screen of the app. */
export const scr = (name: string, alt = "") => <img className="si" src={picture(`s-${name}.webp`)} alt={alt} loading="lazy" decoding="async" />;

/* ---------- the ride: the same one on the app's own map, on the fine-line city and on the quiet road ---------- */
export const ride = () => (
  <div className="rd" data-ride>
    {scr("ridebase", "ResQNow live tracking: Arun is on the way")}
    <svg viewBox="0 0 390 848"><path className="r0" data-p d={line(ridePath)} /><path className="r1" data-d d={line(ridePath)} /></svg>
    <i className="you" style={{ left: 283, top: 221 }}><b>You</b></i>
    <span className="mv" data-mv><b data-min>8 min</b><i><img src={picture("mk-bike.webp")} alt="" /></i></span>
    <div className="eta"><b data-eta>8 min</b><span data-by>Arrives by 6:18 pm</span><small data-km>1.6 km away · live traffic</small></div>
  </div>
);
const rider = <span className="fmv" data-fmv><b><em>Arun</em><u data-fmin>8 min</u></b><i><img src={picture("mk-bike.webp")} alt="" /></i></span>;
const you = (x: number, y: number) => <span className="fyou" style={{ left: `${x.toFixed(2)}%`, top: `${y.toFixed(2)}%` }}><b>You</b></span>;
export const fine = (extra: ReactNode = null) => {
  const path = street.track, [w, h] = street.size.track, end = path[path.length - 1];
  return (
    <div className="fm" data-fine style={{ aspectRatio: `${w}/${h}` }}>
      <img src={picture("fine-track.webp")} alt="Streets around Avinashi Road, Coimbatore" />
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none"><path className="f0" data-p d={line(path)} /><path className="f1" data-d d={line(path)} /></svg>
      {you(end[0] / w * 100, end[1] / h * 100)}{rider}{extra}
    </div>
  );
};
const quietRoad = flow.road[0].filter(([x]) => x > 96 && x < 812), quietEnd = quietRoad[quietRoad.length - 1];
export const way = () => (
  <div className="fm" data-fine style={{ aspectRatio: "1000/560" }}>
    <img src={picture("fx-road.webp")} alt="" />
    <svg viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true"><path className="f0" data-p d={line(quietRoad)} /><path className="f1" data-d d={line(quietRoad)} /></svg>
    {you(quietEnd[0] / 10, quietEnd[1] / 5.6)}{rider}
  </div>
);
export const osm = <span className="osm">Map data © OpenStreetMap contributors</span>;

/* ---------- the product film: the real app, from request to payment ---------- */
export const reel = (width: number) => phone(width, (
  <div className="re" data-stack>
    {SCREENS.map(([, name], i) => (
      <div key={name} className="ly" data-ly={i}>
        {name === "ride" ? ride() : <img className="si" src={picture(`s-${name}.webp`)} alt={i ? "" : "The ResQNow app: Get help"} />}
        {name === "finding" ? <svg className="rg" viewBox="0 0 390 848"><circle data-rg cx="195" cy="243" r="40" /><circle data-rg cx="195" cy="243" r="40" /></svg> : null}
        {name === "form3a" ? slider : null}
      </div>
    ))}
    <i className="tap" data-tap />
  </div>
));
const slider = (
  <div className="sld">
    <s data-sf /><span data-st>Slide to find technician</span>
    <b data-kn><svg viewBox="0 0 24 24"><path d="M6 6l6 6-6 6M12.5 6l6 6-6 6" /></svg></b>
  </div>
);
export { CHAPTERS };

/** Woven rings around one point, drawn by the same hand as the engine. */
export const rings = (cx: number, cy: number, count = 22, first = 96, step = 24, flat = 0.84) => (
  <g className="rgs">
    {Array.from({ length: count }, (_, i) => (
      <ellipse key={i} cx={cx} cy={cy} rx={(first + i * step).toFixed(1)} ry={((first + i * step) * flat).toFixed(1)} transform={`rotate(${(i * 7.5).toFixed(1)} ${cx} ${cy})`} opacity={(0.62 * Math.pow(1 - i / count, 0.7)).toFixed(2)} />
    ))}
  </g>
);

/** The code that opens the website on a phone. */
export const openOnPhone = (
  <div className="qr">
    <svg viewBox="0 0 25 25" shapeRendering="crispEdges" role="img" aria-label="Code that opens www.resqnow.org"><path fill="#0B1228" d={siteCode} /></svg>
    <span><b style={{ fontWeight: 600 }}>Scan to open</b><br /><span className="sm" style={{ fontSize: 14 }}>www.resqnow.org</span></span>
  </div>
);
/** Goes to the "keep ResQNow with you" panel of the page, which every company page ends with. */
export const toApp = () => {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById("app")?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
};
