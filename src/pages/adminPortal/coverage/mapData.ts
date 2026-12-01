import type { Feature, FeatureCollection, LineString, Point, Polygon, Position } from "geojson";

import { gainOf, toLatLng, toXY, type AreaView, type CoverageView, type Grid, type PlacedTechnician } from "./model";
import { DENSITY_STEPS } from "./names";
import type { CoverageData, LatLng } from "./types";

// What the map draws, as shapes on the ground. No drawing here, so it can be tested without a screen.

export type Plan = { point: LatLng; radiusKm: number } | null;
export type Bounds = [[number, number], [number, number]];

const list = <G extends Point | Polygon | LineString>(features: Feature<G>[]): FeatureCollection<G> => ({ type: "FeatureCollection", features });
export const NOTHING: FeatureCollection = { type: "FeatureCollection", features: [] };
const KM_PER_DEGREE = 110.574;

const ringOf = ({ lat, lng }: LatLng, km: number, steps = 72): Position[] => {
  const wide = 111.32 * Math.cos((lat * Math.PI) / 180);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = ((i % steps) / steps) * Math.PI * 2;
    return [lng + (km * Math.cos(angle)) / wide, lat + (km * Math.sin(angle)) / KM_PER_DEGREE];
  });
};
export const circle = (point: LatLng, km: number, properties: Record<string, unknown> = {}): Feature<Polygon> => ({ type: "Feature", properties, geometry: { type: "Polygon", coordinates: [ringOf(point, km)] } });

// The hexagons stay where they are while the filters change: their corners are worked out once.
const hexagons = new WeakMap<Grid, Position[][]>();
function hexagonsOf(grid: Grid) {
  const kept = hexagons.get(grid);
  if (kept) return kept;
  const corners = Array.from({ length: 7 }, (_, i) => { const angle = Math.PI / 6 + ((i % 6) * Math.PI) / 3; return [grid.hexKm * Math.cos(angle), grid.hexKm * Math.sin(angle)]; });
  const rings = grid.cells.map((cell) => corners.map(([dx, dy]) => { const at = toLatLng(grid, cell.x + dx, cell.y + dy); return [at.lng, at.lat]; }));
  hexagons.set(grid, rings);
  return rings;
}

/** Every hexagon with what it shows: how well it is served, or how many technicians are near. */
export function cellShapes(data: CoverageData, view: CoverageView, plan: Plan): FeatureCollection<Polygon> {
  const { grid, filters } = view, dense = filters.mode === "density";
  const added = new Set(plan ? gainOf(data, view, plan.point, plan.radiusKm).cells.map((cell) => cell.i) : []);
  const rings = hexagonsOf(grid);
  return list(grid.cells.map((cell) => {
    const near = view.dense[cell.i];
    const kind = dense ? `d${near ? DENSITY_STEPS.reduce((best, step, i) => (near >= step.from ? i : best), 0) + 1 : 0}` : added.has(cell.i) ? "few" : view.level(cell);
    return { type: "Feature", properties: { kind, in: view.inScope(cell) ? 1 : 0 }, geometry: { type: "Polygon", coordinates: [rings[cell.i]] } };
  }));
}

export const technicianShapes = (view: CoverageView, chosen: PlacedTechnician | null): FeatureCollection<Point> =>
  list(view.technicians.map(({ technician, point }) => ({ type: "Feature", properties: { id: String(technician.id), now: technician.now, on: chosen?.technician.id === technician.id ? 1 : 0 }, geometry: { type: "Point", coordinates: [point.lng, point.lat] } })));

export const radiusShapes = (view: CoverageView): FeatureCollection<Polygon> => list(view.technicians.map(({ technician, point }) => circle(point, technician.radiusKm)));

/** Where help was asked for. The red middle is the share no one was found for. */
export const requestShapes = (view: CoverageView): FeatureCollection<Point> =>
  list(view.scope.filter((area) => area.requests).map((area) => {
    const r = 5 + Math.sqrt(area.requests) * 1.8;
    return { type: "Feature", properties: { r, red: area.none ? Math.max(2.5, r * Math.sqrt(area.none / area.requests)) : 0 }, geometry: { type: "Point", coordinates: [area.place.lng, area.place.lat] } };
  }));

/** The edge of a place: only the sides no other hexagon of the same place shares. */
export function outlineShapes(view: CoverageView, area: AreaView | null): FeatureCollection<LineString> {
  if (!area) return list<LineString>([]);
  const { grid } = view, side = grid.hexKm * Math.sqrt(3);
  const own = new Set(area.cells.map((cell) => `${cell.x.toFixed(3)},${cell.y.toFixed(3)}`)), features: Feature<LineString>[] = [];
  for (const cell of area.cells) for (let i = 0; i < 6; i += 1) {
    const angle = (i * Math.PI) / 3;
    if (own.has(`${(cell.x + side * Math.cos(angle)).toFixed(3)},${(cell.y + side * Math.sin(angle)).toFixed(3)}`)) continue;
    const corner = (turn: number) => { const at = toLatLng(grid, cell.x + grid.hexKm * Math.cos(angle + turn), cell.y + grid.hexKm * Math.sin(angle + turn)); return [at.lng, at.lat]; };
    features.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [corner(-Math.PI / 6), corner(Math.PI / 6)] } });
  }
  return list(features);
}

export const borderShapes = (data: CoverageData): FeatureCollection<LineString> =>
  list(data.districts.flatMap((district) => district.outline.map((ring): Feature<LineString> => ({ type: "Feature", properties: { name: district.name }, geometry: { type: "LineString", coordinates: ring } }))));

export function boundsOf(points: LatLng[]): Bounds | null {
  if (!points.length) return null;
  return points.reduce<Bounds>(([[w, s], [e, n]], { lat, lng }) => [[Math.min(w, lng), Math.min(s, lat)], [Math.max(e, lng), Math.max(n, lat)]], [[Infinity, Infinity], [-Infinity, -Infinity]]);
}
const corners = (point: LatLng, km: number): LatLng[] => ringOf(point, km, 4).map(([lng, lat]) => ({ lat, lng }));

const APART_KM = 25;
/**
 * A district can have a small piece hundreds of kilometres away. Looking at everything, the map is not stretched
 * to it unless someone works there, help was asked for there, or it is a good part of the land.
 */
function mainLand(view: CoverageView) {
  const squareOf = ({ x, y }: { x: number; y: number }) => [Math.floor(x / APART_KM), Math.floor(y / APART_KM)], key = (cx: number, cy: number) => `${cx}:${cy}`;
  const squares = new Map<string, { cells: CoverageView["cells"]; cx: number; cy: number; part: number }>();
  for (const cell of view.cells) {
    const [cx, cy] = squareOf(cell), known = squares.get(key(cx, cy));
    if (known) known.cells.push(cell);
    else squares.set(key(cx, cy), { cells: [cell], cx, cy, part: -1 });
  }
  const parts: { cells: CoverageView["cells"]; wanted: boolean }[] = [];
  for (const start of squares.values()) {
    if (start.part >= 0) continue;
    const part = { cells: [] as CoverageView["cells"], wanted: false }, open = [start];
    start.part = parts.length;
    while (open.length) {
      const { cells, cx, cy } = open.pop()!;
      part.cells.push(...cells);
      for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) {
        const next = squares.get(key(cx + dx, cy + dy));
        if (next && next.part < 0) { next.part = parts.length; open.push(next); }
      }
    }
    part.wanted = part.cells.length >= view.cells.length * 0.1;
    parts.push(part);
  }
  if (parts.length < 2) return view.cells;
  const want = (at: { x: number; y: number }) => { const [cx, cy] = squareOf(at), square = squares.get(key(cx, cy)); if (square) parts[square.part].wanted = true; };
  view.technicians.forEach(want);
  view.scope.forEach((area) => { if (area.requests) want(toXY(view.grid, area.place)); });
  const wanted = parts.filter((part) => part.wanted).flatMap((part) => part.cells);
  return wanted.length ? wanted : view.cells;
}

/**
 * What the chosen filters are about, for the map to glide to: the land itself, or while the place names are
 * still loading the district's border, or the technicians, or everyone.
 */
export function frameOf(data: CoverageData, view: CoverageView): Bounds | null {
  const { filters, grid } = view;
  // A district or an area is shown whole: that is what was asked for.
  if (view.cells.length) return boundsOf((filters.district || filters.area ? view.cells : mainLand(view)).map((cell) => toLatLng(grid, cell.x, cell.y)));
  const districts = data.districts.filter((district) => (!filters.state || district.state === filters.state) && (!filters.district || district.name === filters.district));
  const border = filters.state || filters.district ? districts.flatMap((district) => district.outline.flat().map(([lng, lat]) => ({ lat, lng }))) : [];
  if (border.length) return boundsOf(border);
  const here = view.technicians.filter(({ technician }) => (!filters.state || technician.state === filters.state) && (!filters.district || technician.district === filters.district) && (!filters.area || technician.area === filters.area));
  return boundsOf((here.length ? here : view.technicians).flatMap(({ point }) => corners(point, data.settings.placeReachKm)));
}

export const areaFrame = (view: CoverageView, area: AreaView) => boundsOf([...area.cells.map((cell) => toLatLng(view.grid, cell.x, cell.y)), ...corners(area.place, 3)]);
export const circleFrame = (point: LatLng, km: number) => boundsOf(corners(point, km));
