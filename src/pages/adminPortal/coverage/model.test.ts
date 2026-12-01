import { describe, expect, it } from "vitest";
import { buildChoices, buildGrid, buildView, chanceOf, gainOf, istHourOf, neededFor, nudgeOf, servedBy, toFix, toLatLng, toXY } from "./model";
import { percent, trafficProblem, whyNoJobs } from "./names";
import type { CoverageData, CoverageFilters, CoverageTechnician } from "./types";

const square = (lat: number, lng: number, size = 1): [number, number][][] => [[[lng, lat], [lng + size, lat], [lng + size, lat + size], [lng, lat + size], [lng, lat]]];
const place = (ref: string, name: string, lat: number, lng: number, districtRef = "1", kind = "town") => ({ ref, name, lat, lng, districtRef, kind });
const tech = (id: number, lat: number, lng: number, over: Partial<CoverageTechnician> = {}): CoverageTechnician => ({
  id, name: `T${id}`, owner: null, phoneMasked: null, base: { lat, lng }, baseSource: "admin", live: { lat, lng }, liveAt: null, state: "Tamil Nadu", district: "Coimbatore", area: "Alpha", placeRef: "a", source: "map",
  radiusKm: 10, radiusSet: true, services: ["towing"], can: ["towing|car|flatbed", "battery|car"], blocked: [], trucks: ["flatbed"], now: "free", hidden: false, free: Array(24).fill(0.5), ...over,
});
const data = (over: Partial<CoverageData> = {}): CoverageData => ({
  generatedAt: "2026-11-29T00:00:00Z", services: ["towing", "battery"],
  settings: { targetMinutes: 25, readyMinutes: 5, readySetByAdmin: false, readyMeasured: { minutes: 5, jobs: 12, needed: 10 }, goalPercent: 90, enough: 2, defaultRadiusKm: 10, usualRadiusKm: 40, readyMinJobs: 10, placeReachKm: 4, prospectKeepDays: 180 },
  districts: [{ ref: "1", name: "Coimbatore", state: "Tamil Nadu", status: "ready", outline: square(10.5, 76.5) }, { ref: "2", name: "Palakkad", state: "Kerala", status: "ready", outline: square(10.5, 75.5) }],
  places: [place("a", "Alpha", 11, 77), place("b", "Beta", 11.06, 77), place("c", "Gamma", 11.4, 77), place("k", "Kappa", 11, 76.2, "2", "village")],
  technicians: [], demand: { days: 90, total: 0, placed: 0, byPlace: {} }, travel: { times: {}, pace: 100, paceByDistrict: {}, measured: 5 },
  traffic: { configured: true, providers: ["tomtom"], problems: [], provider: "tomtom", measuredAt: null, now: {}, nowByPlace: {}, byHour: {}, samples: 0 }, prospects: {},
  work: { running: false, importing: false, measuringRoads: false, districts: [] }, ...over,
});
const filters = (over: Partial<CoverageFilters> = {}): CoverageFilters => ({ mode: "cover", who: "all", service: "", truck: "", vehicle: "", state: "", district: "", area: "", hour: 12, ...over });
const view = (d: CoverageData, f: Partial<CoverageFilters> = {}, at?: number) => buildView(d, buildGrid(d), filters(f), at);
const area = (v: ReturnType<typeof view>, name: string) => v.areas.find((item) => item.place.name === name)!;

describe("the land that counts", () => {
  it("is only near a named place, and only inside that place's own district", () => {
    const d = data(), grid = buildGrid(d);
    expect(grid.cells.length).toBeGreaterThan(50);
    for (const cell of grid.cells) {
      const spot = toXY(grid, cell.place);
      expect(Math.hypot(spot.x - cell.x, spot.y - cell.y)).toBeLessThanOrEqual(4.001);
      const point = toLatLng(grid, cell.x, cell.y), west = cell.district.ref === "2";
      expect(point.lng < 76.5).toBe(west);
    }
    expect(new Set(grid.cells.map((cell) => cell.place.ref))).toEqual(new Set(["a", "b", "c", "k"]));
  });
  it("is empty, not broken, before any place is imported", () => {
    const v = view(data({ places: [], districts: [] }));
    expect([v.areas.length, v.percent, v.spots.length]).toEqual([0, 0, 0]);
  });
  it("gives every place some land, even suburbs packed closer together than the hexagons", () => {
    const places = [place("a", "Alpha", 11, 77), place("s1", "Suburb 1", 11.002, 77, "1", "suburb"), place("s2", "Suburb 2", 11.0005, 77.0005, "1", "suburb"), ...Array.from({ length: 60 }, (_, i) => place(`f${i}`, `Far ${i}`, 10.6 + (i % 8) * 0.1, 76.6 + Math.floor(i / 8) * 0.1))];
    const d = data({ places, technicians: [tech(1, 11, 77)] }), v = view(d);
    expect(v.areas).toHaveLength(places.length);
    expect(area(v, "Suburb 2").status).toBe("few");
    const one = view(d, { area: "Suburb 2" });
    expect(one.cells.length).toBeGreaterThan(0);
    expect(one.percent).toBe(1);
    expect(one.scope).toHaveLength(1);
  });
  it("stays a size a browser can draw, however many places there are", () => {
    const places = Array.from({ length: 2500 }, (_, i) => place(`p${i}`, `P${i}`, 10.52 + (i % 50) * 0.019, 76.52 + Math.floor(i / 50) * 0.019));
    const grid = buildGrid(data({ places }));
    expect(grid.cells.length).toBeLessThan(12_000);
    expect(grid.cells.length).toBeGreaterThan(1_000);
  });
  it("a piece of a district far away does not make everyone's hexagons large", () => {
    const places = Array.from({ length: 900 }, (_, i) => place(`p${i}`, `P${i}`, 10.52 + (i % 30) * 0.03, 76.52 + Math.floor(i / 30) * 0.03));
    const alone = buildGrid(data({ places }));
    const districts = [...data().districts, { ref: "9", name: "Puducherry", state: "Puducherry", status: "ready", outline: square(16.5, 82) }];
    const both = buildGrid(data({ places: [...places, place("y", "Yanam", 16.73, 82.21, "9")], districts }));
    expect(both.byPlace.has("y")).toBe(true);
    expect(both.hexKm).toBeLessThan(alone.hexKm * 1.05);
  });
  it("choosing a place does not work out again who reaches what, choosing a service does", () => {
    const d = data({ technicians: [tech(1, 11, 77)] }), grid = buildGrid(d), all = buildView(d, grid, filters());
    expect(buildView(d, grid, filters({ area: "Alpha" })).areas).toBe(all.areas);
    expect(buildView(d, grid, filters({ area: "Alpha" })).scope).toHaveLength(1);
    expect(buildView(d, grid, filters({ service: "towing" })).areas).not.toBe(all.areas);
    expect(buildView({ ...d, technicians: [] }, grid, filters()).areas[0].hereCount).toBe(0);
    expect(buildView(d, grid, filters({ mode: "time", hour: 3 })).areas).not.toBe(buildView(d, grid, filters({ mode: "time", hour: 4 })).areas);
  });
  it("a name in a list of thousands is sorted as fast as it is read", () => {
    const places = Array.from({ length: 6_500 }, (_, i) => place(`p${i}`, `Village ${(i * 7919) % 6500}`, 10.52 + (i % 80) * 0.012, 76.52 + Math.floor(i / 80) * 0.012));
    const { list } = buildChoices(data({ places }), filters(), { service: String, truck: String, vehicle: String }).area;
    expect(list).toHaveLength(6_500);
    expect(list.slice(0, 3).map((item) => item.label)).toEqual(["Village 0", "Village 1", "Village 10"]);
  });
});

describe("coverage", () => {
  it("counts everyone whose radius reaches, the way dispatch does, wherever they are based", () => {
    const d = data({ technicians: [tech(1, 11, 77), tech(2, 11.01, 77, { radiusKm: 5 }), tech(3, 11, 76.45, { radiusKm: 30, district: "Palakkad", state: "Kerala" })] });
    const v = view(d, { district: "Coimbatore" });
    expect(area(v, "Alpha").here.map((item) => item.technician.id).sort()).toEqual([1, 2]);
    expect(area(v, "Beta").here.map((item) => item.technician.id)).toEqual([1]);
    expect([area(v, "Alpha").status, area(v, "Beta").status, area(v, "Gamma").status]).toEqual(["ok", "few", "none"]);
    expect(v.totals).toEqual({ none: 1, slow: 0, few: 1, ok: 1 });
    expect(area(v, "Gamma").add).toBe(2);
    expect(area(v, "Beta").add).toBe(1);
  });
  it("leaves out people who are hidden, cannot do the work, or have no place on the map", () => {
    const d = data({ technicians: [tech(1, 11, 77, { hidden: true }), tech(2, 11, 77, { can: ["battery|bike"] }), tech(3, 11, 77, { base: null }), tech(4, 11, 77)] });
    expect(area(view(d, { service: "towing" }), "Alpha").here.map((item) => item.technician.id)).toEqual([4]);
    expect(area(view(d, { vehicle: "bike" }), "Alpha").here.map((item) => item.technician.id)).toEqual([2]);
    expect(area(view(d, { service: "towing", truck: "wheel-lift" }), "Alpha").status).toBe("none");
    expect(area(view(d, { service: "battery", vehicle: "bike" }), "Alpha").here).toHaveLength(1);
    expect(area(view(d, { service: "towing", vehicle: "bike" }), "Alpha").here).toHaveLength(0);
  });
  it("right now: only those on duty, or free, and from where they are", () => {
    const far = { lat: 11.4, lng: 77 };
    const d = data({ technicians: [tech(1, 11, 77, { live: far }), tech(2, 11, 77, { now: "job" }), tech(3, 11, 77, { now: "off" })] });
    expect(area(view(d), "Alpha").here).toHaveLength(3);
    expect(area(view(d, { who: "duty" }), "Alpha").here.map((item) => item.technician.id)).toEqual([2]);
    expect(area(view(d, { who: "free" }), "Alpha").here).toHaveLength(0);
    expect(area(view(d, { who: "free" }), "Gamma").here.map((item) => item.technician.id)).toEqual([1]);
  });
  it("counts requests for the chosen service and vehicle only", () => {
    const byPlace = { a: [{ service: "towing", vehicle: "car", none: true, minutes: null }, { service: "towing", vehicle: "car", none: false, minutes: 20 }, { service: "battery", vehicle: "bike", none: false, minutes: 40 }] };
    const d = data({ demand: { days: 90, total: 3, placed: 3, byPlace } });
    const all = area(view(d), "Alpha"), one = area(view(d, { service: "battery" }), "Alpha");
    expect([all.requests, all.none, all.arrivals, all.arrivedInTime]).toEqual([3, 1, 2, 1]);
    expect([one.requests, one.none, one.arrivals, one.arrivedInTime]).toEqual([1, 0, 1, 0]);
  });
});

describe("in time", () => {
  const one = (over: Partial<CoverageData> = {}, extra: Partial<CoverageTechnician> = {}) => data({ technicians: [tech(1, 11, 77, { radiusKm: 60, ...extra })], ...over });
  it("uses the measured road time, plus the time to accept and set off", () => {
    const d = one({ travel: { times: { 1: { b: 900 } }, pace: 100, paceByDistrict: {}, measured: 1 } });
    expect(area(view(d, { mode: "time" }), "Beta").fastest).toBeCloseTo(5 + 15, 3);
    expect(area(view({ ...d, settings: { ...d.settings, readyMinutes: 12 } }, { mode: "time" }), "Beta").status).toBe("slow");
  });
  it("lays live traffic over it: the place's own first, then its district's, or that hour's history", () => {
    const travel = { times: { 1: { b: 600 } }, pace: 100, paceByDistrict: {}, measured: 1 };
    const traffic = { configured: true, providers: ["tomtom"], problems: [], provider: "tomtom", measuredAt: "x", now: { 1: 1.5 }, nowByPlace: {}, byHour: { 1: Array(24).fill(null).map((_, h) => (h === 18 ? 2 : null)) }, samples: 3 };
    const minutes = (t: typeof traffic, hour: number | null) => area(view(one({ travel, traffic: t }), { mode: "time", hour }), "Beta").fastest;
    expect(minutes(traffic, null)).toBeCloseTo(20, 3);
    expect(minutes({ ...traffic, nowByPlace: { b: 1.2 } }, null)).toBeCloseTo(17, 3);
    expect(minutes(traffic, 18)).toBeCloseTo(25, 3);
    expect(minutes(traffic, 3)).toBeCloseTo(15, 3);
    expect(view(one({ travel, traffic }), { mode: "time", hour: 3 }).trafficKnown).toBe(false);
    expect(view(one({ travel, traffic }), { mode: "time", hour: 18 }).trafficKnown).toBe(true);
  });
  it("says it does not know, instead of guessing, when no road has been measured", () => {
    const v = view(one({ travel: { times: {}, pace: null, paceByDistrict: {}, measured: 0 } }), { mode: "time" });
    expect([v.timeKnown, area(v, "Alpha").fastest]).toEqual([false, null]);
  });
  it("from where they are now, the shop's measured times do not apply", () => {
    const d = one({ travel: { times: { 1: { c: 60 } }, pace: 100, paceByDistrict: {}, measured: 1 } });
    expect(area(view(d, { mode: "time" }), "Gamma").status).not.toBe("slow");
    expect(area(view(d, { mode: "time", who: "free" }), "Gamma").status).toBe("slow");
  });
  it("is enough only when someone is likely to be free: at this hour, from their own history", () => {
    const free = Array(24).fill(0.5);
    free[2] = 0.1;
    const d = data({ technicians: [1, 2, 3, 4].map((id) => tech(id, 11, 77, { free })) });
    const noon = area(view(d, { mode: "time", hour: 12 }), "Alpha"), night = area(view(d, { mode: "time", hour: 2 }), "Alpha");
    expect([noon.status, Math.round(noon.chance * 10000)]).toEqual(["ok", 9375]);
    expect([night.status, night.need, night.add]).toEqual(["few", 22, 18]);
    expect(area(view({ ...d, settings: { ...d.settings, goalPercent: 95 } }, { mode: "time", hour: 12 }), "Alpha").add).toBe(1);
    const nobody = data({ technicians: [tech(1, 11, 77, { free: Array(24).fill(0) })] });
    expect(area(view(nobody, { mode: "time" }), "Alpha")).toMatchObject({ status: "few", need: null, add: null, chance: 0 });
  });
  it("now means this hour in India", () => {
    const at = Date.parse("2026-11-29T20:30:00Z"); // 2:00 in the morning in India
    const free = Array(24).fill(0);
    free[2] = 1;
    expect(istHourOf(at)).toBe(2);
    expect(area(view(data({ technicians: [tech(1, 11, 77, { free })] }), { mode: "time", hour: null }, at), "Alpha").status).toBe("ok");
  });
  it("a person free right now is free; a person on a job is not", () => {
    const d = data({ technicians: [tech(1, 11, 77, { free: Array(24).fill(0) })] });
    expect(area(view(d, { mode: "time", who: "free" }), "Alpha").status).toBe("ok");
    expect(area(view(data({ technicians: [tech(1, 11, 77, { now: "job" })] }), { mode: "time", who: "duty" }), "Alpha")).toMatchObject({ status: "few", chance: 0 });
  });
  it("someone who reaches but is late is too slow, and someone out of their radius does not count", () => {
    const v = view(data({ technicians: [tech(1, 11, 77, { radiusKm: 60 })] }), { mode: "time" });
    expect(area(v, "Gamma").status).toBe("slow");
    expect(area(view(data({ technicians: [tech(1, 11.36, 77, { radiusKm: 2 })] }), { mode: "time" }), "Gamma").status).toBe("none");
  });
  it("the sums behind it", () => {
    expect(chanceOf([])).toBe(0);
    expect(chanceOf([0.5, 0.5])).toBe(0.75);
    expect([neededFor(0.9, 1), neededFor(0.9, 0.9), neededFor(0.9, 0.34), neededFor(0.9, 0)]).toEqual([1, 1, 6, null]);
  });
});

describe("what one more technician would do", () => {
  it("counts only land nobody reaches today, inside the chosen place", () => {
    const d = data({ technicians: [tech(1, 11, 77)], demand: { days: 90, total: 2, placed: 2, byPlace: { c: [{ service: "towing", vehicle: "car", none: true, minutes: null }, { service: "towing", vehicle: "car", none: true, minutes: null }] } } });
    const v = view(d);
    const gain = gainOf(d, v, { lat: 11.4, lng: 77 }, 10);
    expect(gain.places).toEqual(["Gamma"]);
    expect(gain.none).toBe(2);
    expect(gainOf(d, v, { lat: 11, lng: 77 }, 5).cells).toHaveLength(0);
    expect(gainOf(d, view(d, { state: "Kerala" }), { lat: 11.4, lng: 77 }, 10).cells).toHaveLength(0);
  });
  it("in time mode a wide radius is no use if the road is too long", () => {
    const d = data({ technicians: [] }), v = view(d, { mode: "time" });
    const near = gainOf(d, v, { lat: 11.4, lng: 77 }, 4).cells.length, wide = gainOf(d, v, { lat: 11.4, lng: 77 }, 60).places;
    expect(near).toBeGreaterThan(0);
    expect(wide).not.toContain("Alpha");
    expect(gainOf(d, view(d), { lat: 11.4, lng: 77 }, 60).places).toContain("Alpha");
  });
  it("the suggestions are the gaps, the most useful first, and never the same land twice", () => {
    const v = view(data({ technicians: [tech(1, 11, 77), tech(2, 11, 77)] }));
    expect(v.spots.map((spot) => spot.area.place.name).sort()).toEqual(["Gamma", "Kappa"]);
    expect(view(data({ technicians: [tech(1, 11, 77, { radiusKm: 400 })] })).spots).toEqual([]);
  });
  it("names the person who is only just short", () => {
    const v = view(data({ technicians: [tech(1, 11, 77, { radiusKm: 5 }), tech(2, 11.4, 77, { radiusKm: 1 })] }));
    expect(nudgeOf(area(v, "Beta"))?.technician.id).toBe(1);
    expect(nudgeOf(area(v, "Kappa"))).toBeNull();
  });
});

describe("what makes the map wrong", () => {
  it("names who is left out and whose radius is unusual, and still counts as dispatch does", () => {
    const d = data({ technicians: [tech(1, 11, 77), tech(2, 11, 77, { radiusKm: 300 }), tech(3, 11, 77, { radiusKm: 1000, can: [], blocked: ["tow_truck_unavailable"] }), tech(4, 11, 77, { radiusKm: 500, hidden: true, can: [] }), tech(5, 11, 77, { base: null, baseSource: "none" }), tech(6, 11, 77, { baseSource: "last_seen", radiusKm: 41, radiusSet: false })] });
    const ids = (list: CoverageTechnician[]) => list.map((item) => item.id), fix = toFix(d);
    expect([ids(fix.missing), ids(fix.guessed), ids(fix.noJobs), ids(fix.far)]).toEqual([[5], [6], [3], [3, 2]]);
    expect(ids(toFix({ ...d, settings: { ...d.settings, usualRadiusKm: 300 } }).far)).toEqual([3]);
    expect(area(view(d), "Gamma").here.map((item) => item.technician.id), "the map still follows dispatch").toEqual([2]);
  });
  it("says why in plain words, the first thing to put right first, and never a code", () => {
    expect(whyNoJobs(["vehicle_mismatch", "tow_truck_profile_missing"])).toBe("No tow truck saved · Their vehicle types do not fit their services");
    expect(whyNoJobs(["tow_truck_unavailable"])).toBe("Their tow truck is marked not available");
    expect(whyNoJobs(["ev_charging_compatibility_missing", "ev_brand_mismatch"])).toBe("Their EV details are not complete");
    for (const codes of [[], ["something_new"]]) expect(whyNoJobs(codes)).toBe("None of their services can be booked");
  });
  it("never rounds up to all of it, nor down to none", () => {
    expect([1, 0.9996, 0.5, 0.004, 0, 1.2].map((value) => percent(value))).toEqual(["100%", "99%", "50%", "<1%", "0%", "100%"]);
    expect(percent(1, false), "all the land, but a place in it is missed").toBe("99%");
    expect(percent(0.1 + 0.2 + 0.7)).toBe("100%");
  });
  it("says what is wrong with live traffic", () => {
    const problem = (reason: "refused" | "quota" | "silent", provider = "tomtom") => ({ provider, reason, at: "" });
    expect(trafficProblem({ providers: ["mappls"], problems: [] })).toBe("Live traffic is set up with Mappls, but has not been measured here in the last hour.");
    expect(trafficProblem({ providers: ["tomtom"], problems: [problem("quota")] })).toBe("TomTom says we have used up our limit.");
    expect(trafficProblem({ providers: ["tomtom", "mappls"], problems: [problem("refused"), problem("silent", "mappls")] })).toBe("TomTom refused our key or account, and Mappls is not answering.");
  });
  it("the places one technician serves, those only they serve, and those they reach in time", () => {
    const d = data({ technicians: [tech(1, 11, 77, { radiusKm: 60 }), tech(2, 11, 77, { radiusKm: 8 })] }), v = view(d, { mode: "time" });
    const served = servedBy(d, v, v.technicians[0]), names = (list: { place: { name: string } }[]) => list.map((item) => item.place.name);
    expect([names(served.reached), names(served.only), names(served.quick)]).toEqual([["Alpha", "Beta", "Gamma"], ["Gamma"], ["Alpha", "Beta"]]);
  });
});

describe("the filters", () => {
  const name = { service: (key: string) => key, truck: (key: string) => key, vehicle: (key: string) => key };
  const d = data({ technicians: [tech(1, 11, 77), tech(2, 11.06, 77, { area: "Beta" }), tech(3, 11, 76.2, { state: "Kerala", district: "Palakkad", area: "Kappa", can: ["battery|bike"], trucks: [] }), tech(4, 0, 0, { base: null, state: "Not set", district: "Not set", area: "Not set" }), tech(5, 11, 77, { hidden: true })] });
  it("every choice carries the number it would leave, and they add up", () => {
    const choices = buildChoices(d, filters(), name);
    expect(choices.state).toEqual({ total: 4, list: [{ value: "Tamil Nadu", label: "Tamil Nadu", count: 2 }, { value: "Kerala", label: "Kerala", count: 1 }, { value: "Not set", label: "Not set", count: 1 }] });
    for (const key of ["state", "district", "area"] as const) expect(choices[key].list.reduce((sum, item) => sum + item.count, 0)).toBe(choices[key].total);
    const south = buildChoices(d, filters({ state: "Tamil Nadu", district: "Coimbatore" }), name);
    expect(south.area.list.map((item) => [item.value, item.count])).toEqual([["Alpha", 1], ["Beta", 1], ["Gamma", 0]]);
    expect(south.service.list.map((item) => [item.value, item.count])).toEqual([["battery", 2], ["towing", 2]]);
    expect(buildChoices(d, filters({ state: "Kerala" }), name).service.list.find((item) => item.value === "towing")?.count).toBe(0);
  });
});
