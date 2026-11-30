import { describe, expect, it } from "vitest";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";

import { boundsOf, cellShapes, circle, frameOf, outlineShapes, requestShapes } from "./mapData";
import { coverageStyle } from "./mapStyle";
import { buildGrid, buildView } from "./model";
import type { CoverageData, CoverageFilters } from "./types";

const ring: [number, number][] = [[76.8, 10.8], [77.2, 10.8], [77.2, 11.2], [76.8, 11.2], [76.8, 10.8]];
const data = (over: Partial<CoverageData> = {}) => ({
  settings: { targetMinutes: 25, readyMinutes: 4, readySetByAdmin: false, readyMeasured: { minutes: 4, jobs: 3 }, goalPercent: 90, enough: 1, defaultRadiusKm: 10, placeReachKm: 4, prospectKeepDays: 180 },
  services: ["battery"], districts: [{ ref: "1", name: "Coimbatore", state: "Tamil Nadu", status: "ready", outline: [ring] }],
  places: [{ ref: "11", name: "Near", kind: "town", lat: 11, lng: 77, districtRef: "1" }, { ref: "12", name: "Far", kind: "town", lat: 11.15, lng: 77.15, districtRef: "1" }],
  technicians: [{ id: "t1", state: "Tamil Nadu", district: "Coimbatore", area: "Near", placeRef: "11", base: { lat: 11, lng: 77 }, live: null, radiusKm: 5, can: ["battery|car"], now: "free", hidden: false, free: Array(24).fill(1), trucks: [] }],
  demand: { days: 90, total: 4, placed: 4, byPlace: { 12: [{ service: "battery", vehicle: "car", none: true, minutes: null }] } },
  travel: { times: {}, pace: null, paceByDistrict: {}, measured: 0 }, traffic: { configured: false, provider: null, measuredAt: null, now: {}, nowByPlace: {}, byHour: {}, samples: 0 }, prospects: {}, ...over,
}) as unknown as CoverageData;
const filters: CoverageFilters = { mode: "cover", who: "all", service: "", truck: "", vehicle: "", state: "", district: "", area: "", hour: null };
const viewOf = (source: CoverageData, change: Partial<CoverageFilters> = {}) => buildView(source, buildGrid(source), { ...filters, ...change });

describe("what the map draws", () => {
  it("is a style the map library accepts, with no key and nothing but the open streets in it", () => {
    expect(validateStyleMin(coverageStyle()).map((error) => error.message)).toEqual([]);
    expect(JSON.stringify(coverageStyle()).match(/https?:\/\/[^/"]+/g)).toEqual(expect.arrayContaining(["https://tiles.openfreemap.org"]));
    expect(new Set(JSON.stringify(coverageStyle()).match(/https?:\/\/[^/"]+/g))).toEqual(new Set(["https://tiles.openfreemap.org"]));
  });
  it("gives every hexagon its closed shape, its answer, and whether it is in the chosen place", () => {
    const source = data(), view = viewOf(source, { area: "Near" }), { features } = cellShapes(source, view, null);
    expect(features).toHaveLength(view.grid.cells.length);
    expect(features[0].geometry.coordinates[0]).toHaveLength(7);
    expect(features[0].geometry.coordinates[0][0]).toEqual(features[0].geometry.coordinates[0][6]);
    expect(new Set(features.map(({ properties }) => properties?.kind))).toEqual(new Set(["ok", "none"]));
    expect(features.some(({ properties }) => properties?.in === 1) && features.some(({ properties }) => properties?.in === 0)).toBe(true);
    const planned = cellShapes(source, viewOf(source), { point: { lat: 11.15, lng: 77.15 }, radiusKm: 5 });
    expect(planned.features.some(({ properties }) => properties?.kind === "few")).toBe(true);
  });
  it("density shows how many are near, not how well it is served", () => {
    const source = data();
    expect(new Set(cellShapes(source, viewOf(source, { mode: "density" }), null).features.map(({ properties }) => properties?.kind))).toEqual(new Set(["d0", "d1"]));
  });
  it("outlines a place once, and marks where no one was found", () => {
    const source = data(), view = viewOf(source), area = view.byPlace.get("12")!;
    expect(outlineShapes(view, null).features).toEqual([]);
    expect(outlineShapes(view, area).features.length).toBeLessThan(area.cells.length * 6);
    const [request] = requestShapes(view).features;
    expect(request.properties?.red).toBeGreaterThan(0);
    expect(requestShapes(view).features).toHaveLength(1);
  });
  it("a circle is as wide as it says", () => {
    const [[w, s], [e, n]] = boundsOf(circle({ lat: 11, lng: 77 }, 10).geometry.coordinates[0].map(([lng, lat]) => ({ lng, lat })))!;
    expect((n - s) * 110.574).toBeCloseTo(20, 1);
    expect((e - w) * 111.32 * Math.cos((11 * Math.PI) / 180)).toBeCloseTo(20, 1);
  });
  it("looks at the chosen land, or the border while names load, or the technicians, and never at nothing", () => {
    const full = data();
    const [[w], [e]] = frameOf(full, viewOf(full, { area: "Far" }))!;
    expect(w).toBeGreaterThan(77.05);
    expect(e).toBeLessThan(77.25);
    const loading = data({ places: [] });
    expect(frameOf(loading, viewOf(loading, { state: "Tamil Nadu", district: "Coimbatore" }))).toEqual([[76.8, 10.8], [77.2, 11.2]]);
    const bare = data({ places: [], districts: [] }), [[west], [east]] = frameOf(bare, viewOf(bare, { state: "Tamil Nadu" }))!;
    expect(west).toBeLessThan(77);
    expect(east).toBeGreaterThan(77);
    const nobody = data({ places: [], districts: [], technicians: [] });
    expect(frameOf(nobody, viewOf(nobody))).toBeNull();
  });
});
