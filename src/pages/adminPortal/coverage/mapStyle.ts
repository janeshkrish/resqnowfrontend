import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";

import { DENSITY_STEPS } from "./names";
import { NOTHING } from "./mapData";

// Our own look for the map: quiet ground, green hills, white roads and dark names, so the coverage stands out.
// The streets and names are OpenStreetMap, from OpenFreeMap's tiles (free, no key).
export const TILES = "https://tiles.openfreemap.org/planet";
const GLYPHS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
const INK = "#283048";
export const COLORS = { none: "#B01F2A", slow: "#F3BDB1", few: "#F0A93B", ok: "#7F9CCB" };

const name: ExpressionSpecification = ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]];
const byZoom = (...stops: number[]): ExpressionSpecification => ["interpolate", ["exponential", 1.5], ["zoom"], ...stops] as unknown as ExpressionSpecification;
const road = (id: string, classes: string[], minzoom: number, color: string, casing: string, width: number[]): LayerSpecification[] => [["casing", 1.7], ["fill", 0]].map(([part, extra]) => ({
  id: `road-${id}-${part}`, type: "line", source: "base", "source-layer": "transportation", minzoom, filter: ["match", ["get", "class"], classes, true, false], layout: { "line-cap": "round", "line-join": "round" },
  paint: { "line-color": part === "fill" ? color : casing, "line-width": byZoom(...width.map((value, i) => (i % 2 ? value + Number(extra) : value))) },
}) as LayerSpecification);
const roads = {
  minor: road("minor", ["minor", "service", "track"], 12.5, "#FFFFFF", "#DDE1E8", [12.5, 0.4, 14, 2, 17, 10]),
  tertiary: road("tertiary", ["tertiary"], 10.5, "#FFFFFF", "#D9DEE6", [10.5, 0.5, 13, 2.2, 17, 13]),
  secondary: road("secondary", ["secondary"], 8.5, "#FFFFFF", "#D3D9E2", [8.5, 0.5, 11, 1.6, 17, 16]),
  primary: road("primary", ["primary"], 6.5, "#FFFFFF", "#CBD2DD", [6.5, 0.5, 10, 1.8, 17, 18]),
  main: road("main", ["motorway", "trunk"], 5, "#FFF0C9", "#E3C98D", [5, 0.5, 10, 2.4, 17, 20]),
};
const layersOf = (part: "casing" | "fill") => (["minor", "tertiary", "secondary", "primary", "main"] as const).map((key) => roads[key].find((layer) => layer.id.endsWith(part))!);

const label = (id: string, classes: string[], minzoom: number, maxzoom: number, size: number[], color = INK, font = "Noto Sans Bold"): LayerSpecification => ({
  id: `label-${id}`, type: "symbol", source: "base", "source-layer": "place", minzoom, maxzoom, filter: ["match", ["get", "class"], classes, true, false],
  layout: { "text-field": name, "text-font": [font], "text-size": byZoom(...size), "text-max-width": 8, "text-padding": 6, "symbol-sort-key": ["coalesce", ["get", "rank"], 99] },
  paint: { "text-color": color, "text-halo-color": "rgba(255,255,255,.94)", "text-halo-width": 1.6 },
});

const inside = (on: number, off: number): ExpressionSpecification => ["case", ["==", ["get", "in"], 1], on, off];
const opacity = (by: number): ExpressionSpecification => ["match", ["get", "kind"], "none", inside(0.6 * by, 0.12 * by), "slow", inside(0.88 * by, 0.12 * by), "few", inside(0.68 * by, 0.12 * by), "ok", inside(0.72 * by, 0.12 * by), inside(0.86 * by, 0.12 * by)];
// Close up the streets matter as much as the coverage, so its colour thins out.
const kindOpacity: ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 10, opacity(1), 13.5, opacity(0.5)];
const kindColor = ["match", ["get", "kind"], ...Object.entries(COLORS).flat(), ...DENSITY_STEPS.flatMap((step, i) => [`d${i + 1}`, step.color]), "#DCE1EA"] as unknown as ExpressionSpecification;

export const coverageStyle = (): StyleSpecification => ({
  version: 8,
  glyphs: GLYPHS,
  sources: {
    base: { type: "vector", url: TILES },
    // No smoothing of the shapes: rounding off a hexagon's corners leaves pale lines between it and the next.
    cells: { type: "geojson", data: NOTHING, tolerance: 0 },
    borders: { type: "geojson", data: NOTHING },
    outline: { type: "geojson", data: NOTHING, tolerance: 0 },
    radius: { type: "geojson", data: NOTHING },
    chosen: { type: "geojson", data: NOTHING },
    plan: { type: "geojson", data: NOTHING },
    requests: { type: "geojson", data: NOTHING },
    technicians: { type: "geojson", data: NOTHING },
    heaps: { type: "geojson", data: NOTHING, cluster: true, clusterRadius: 36, clusterMaxZoom: 17 },
  },
  layers: [
    { id: "ground", type: "background", paint: { "background-color": "#F0F2F5" } },
    { id: "green", type: "fill", source: "base", "source-layer": "landcover", filter: ["match", ["get", "class"], ["wood", "grass", "wetland"], true, false], paint: { "fill-color": ["match", ["get", "class"], "wood", "#D3E5CD", "#E1EBDA"], "fill-antialias": false } },
    { id: "park", type: "fill", source: "base", "source-layer": "park", minzoom: 9, paint: { "fill-color": "#D9E9D2", "fill-opacity": 0.7 } },
    { id: "town", type: "fill", source: "base", "source-layer": "landuse", minzoom: 9, filter: ["match", ["get", "class"], ["residential", "commercial", "industrial", "retail"], true, false], paint: { "fill-color": "#E6E9EF", "fill-opacity": 0.8 } },
    { id: "water", type: "fill", source: "base", "source-layer": "water", paint: { "fill-color": "#B4D4EC" } },
    { id: "river", type: "line", source: "base", "source-layer": "waterway", minzoom: 8, paint: { "line-color": "#B4D4EC", "line-width": byZoom(8, 0.6, 14, 3) } },
    { id: "building", type: "fill", source: "base", "source-layer": "building", minzoom: 14.5, paint: { "fill-color": "#DDE1E8" } },

    { id: "cells", type: "fill", source: "cells", paint: { "fill-color": kindColor, "fill-opacity": kindOpacity, "fill-antialias": false } },
    // Gaps carry stripes and late land carries dots, so colour is never the only sign.
    { id: "cells-none", type: "fill", source: "cells", filter: ["all", ["==", ["get", "kind"], "none"], ["==", ["get", "in"], 1]], paint: { "fill-pattern": "stripes" } },
    { id: "cells-slow", type: "fill", source: "cells", filter: ["all", ["==", ["get", "kind"], "slow"], ["==", ["get", "in"], 1]], paint: { "fill-pattern": "dots" } },

    ...layersOf("casing"),
    ...layersOf("fill"),
    { id: "rail", type: "line", source: "base", "source-layer": "transportation", minzoom: 10, filter: ["==", ["get", "class"], "rail"], paint: { "line-color": "#B9C0CD", "line-width": 1, "line-dasharray": [4, 3] } },
    { id: "state", type: "line", source: "base", "source-layer": "boundary", filter: ["all", ["<=", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]], paint: { "line-color": "#8D97AB", "line-width": byZoom(5, 0.8, 12, 1.8), "line-dasharray": [4, 2, 1, 2] } },
    { id: "borders", type: "line", source: "borders", paint: { "line-color": "#5D6880", "line-width": byZoom(6, 0.8, 12, 2), "line-opacity": 0.75 } },

    { id: "radius-fill", type: "fill", source: "radius", paint: { "fill-color": "#5F83BD", "fill-opacity": 0.05 } },
    { id: "radius", type: "line", source: "radius", paint: { "line-color": "#283048", "line-opacity": 0.4, "line-width": 1.1 } },
    { id: "chosen-fill", type: "fill", source: "chosen", paint: { "fill-color": INK, "fill-opacity": 0.14 } },
    { id: "chosen", type: "line", source: "chosen", paint: { "line-color": INK, "line-width": 2 } },
    { id: "plan-fill", type: "fill", source: "plan", paint: { "fill-color": "#FFFFFF", "fill-opacity": 0.22 } },
    { id: "plan", type: "line", source: "plan", paint: { "line-color": INK, "line-width": 2, "line-dasharray": [3, 2] } },
    { id: "outline", type: "line", source: "outline", layout: { "line-cap": "round" }, paint: { "line-color": INK, "line-width": 2.4 } },
    { id: "requests", type: "circle", source: "requests", paint: { "circle-radius": ["get", "r"], "circle-color": INK, "circle-opacity": 0.26, "circle-stroke-color": INK, "circle-stroke-opacity": 0.65, "circle-stroke-width": 1.2 } },
    { id: "requests-none", type: "circle", source: "requests", filter: [">", ["get", "red"], 0], paint: { "circle-radius": ["get", "red"], "circle-color": COLORS.none } },

    label("village", ["village", "suburb"], 10.2, 18, [10, 10.5, 14, 13], "#4A5468", "Noto Sans Regular"),
    label("small", ["hamlet", "quarter", "neighbourhood"], 12.5, 18, [12, 10.5, 16, 13], "#5D6880", "Noto Sans Regular"),
    label("town", ["town"], 7.5, 18, [7, 10.5, 12, 15]),
    label("city", ["city"], 4.5, 18, [4, 11, 10, 17]),
    label("state", ["state"], 3.5, 6.5, [4, 11, 7, 15], "#6B7489"),

    { id: "technicians", type: "circle", source: "technicians", paint: { "circle-radius": ["case", ["==", ["get", "on"], 1], 9, 6], "circle-color": INK, "circle-stroke-color": "#FFFFFF", "circle-stroke-width": ["case", ["==", ["get", "on"], 1], 3, 2] } },
    { id: "technicians-now", type: "circle", source: "technicians", filter: ["!=", ["get", "now"], "off"], paint: { "circle-radius": ["case", ["==", ["get", "on"], 1], 3.6, 2.6], "circle-color": ["match", ["get", "now"], "free", "#32D583", "#F79009"] } },
    { id: "heaps", type: "circle", source: "heaps", paint: { "circle-radius": ["+", 10, ["*", 2.2, ["sqrt", ["coalesce", ["get", "point_count"], 1]]]], "circle-color": INK, "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 2 } },
    { id: "heaps-count", type: "symbol", source: "heaps", layout: { "text-field": ["to-string", ["coalesce", ["get", "point_count"], 1]], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-allow-overlap": true, "text-ignore-placement": true }, paint: { "text-color": "#FFFFFF" } },
  ],
});

/** Two small tiles that repeat over the land. Drawn at twice the size so they stay sharp. */
export function pattern(kind: "stripes" | "dots"): ImageData | null {
  const size = 16, canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (!g) return null;
  if (kind === "stripes") {
    g.strokeStyle = "rgba(255,255,255,.3)";
    g.lineWidth = 2;
    for (const shift of [-size, 0, size]) { g.beginPath(); g.moveTo(shift, 0); g.lineTo(shift + size, size); g.stroke(); }
  } else {
    g.fillStyle = "rgba(176,31,42,.62)";
    for (const [x, y] of [[4, 4], [12, 12]]) { g.beginPath(); g.arc(x, y, 1.9, 0, Math.PI * 2); g.fill(); }
  }
  return g.getImageData(0, 0, size, size);
}
