import type { CoverageData, CoverageDistrict, CoverageFilters, CoveragePlace, CoverageStatus, CoverageTechnician, DemandRow, LatLng } from "./types";

// Everything the coverage map shows, worked out from what the server sent. Distances are straight lines, as in
// dispatch. Nothing here is a fixed number: radii, road times, traffic, free time and settings all come in the data.

const KM_PER_DEGREE = 110.574;
const MAX_CELLS = 7_000;
const DENSITY_KM = 6;
export const NOT_SET = "Not set";

export type Cell = { i: number; x: number; y: number; place: CoveragePlace; district: CoverageDistrict };
export type Grid = { cells: Cell[]; hexKm: number; origin: LatLng; cosLat: number; byPlace: Map<string, Cell[]> };
export type PlacedTechnician = { technician: CoverageTechnician; x: number; y: number; point: LatLng; share: number };

export const toXY = (grid: Pick<Grid, "origin" | "cosLat">, point: LatLng) => ({ x: (point.lng - grid.origin.lng) * grid.cosLat, y: -(point.lat - grid.origin.lat) * KM_PER_DEGREE });
export const toLatLng = (grid: Pick<Grid, "origin" | "cosLat">, x: number, y: number): LatLng => ({ lat: grid.origin.lat - y / KM_PER_DEGREE, lng: grid.origin.lng + x / grid.cosLat });

const inRing = (x: number, y: number, ring: [number, number][]) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
const inDistrict = (point: LatLng, district: CoverageDistrict) => district.outline.reduce((hit, ring) => hit !== inRing(point.lng, point.lat, ring), false);

/**
 * The land people need help on: small hexagons within a few kilometres of a named place, inside its district.
 * Forest and hills with no place near them are left out, so empty land never looks like a shortage.
 */
export function buildGrid(data: Pick<CoverageData, "places" | "districts" | "settings">): Grid {
  const places = data.places;
  const origin = places.length ? { lat: places.reduce((sum, place) => sum + place.lat, 0) / places.length, lng: places.reduce((sum, place) => sum + place.lng, 0) / places.length } : { lat: 0, lng: 0 };
  const cosLat = 111.32 * Math.cos((origin.lat * Math.PI) / 180);
  const grid: Grid = { cells: [], hexKm: 1, origin, cosLat, byPlace: new Map() };
  if (!places.length) return grid;
  const reach = data.settings.placeReachKm;
  const points = places.map((place) => ({ place, ...toXY(grid, place) }));
  const buckets = new Map<string, typeof points>();
  for (const point of points) {
    const key = `${Math.floor(point.x / reach)}:${Math.floor(point.y / reach)}`;
    const list = buckets.get(key);
    if (list) list.push(point);
    else buckets.set(key, [point]);
  }
  const nearest = (x: number, y: number) => {
    let best: (typeof points)[number] | null = null, min = reach;
    const bx = Math.floor(x / reach), by = Math.floor(y / reach);
    for (let cx = bx - 1; cx <= bx + 1; cx += 1) for (let cy = by - 1; cy <= by + 1; cy += 1) for (const point of buckets.get(`${cx}:${cy}`) || []) {
      const d = Math.hypot(point.x - x, point.y - y);
      if (d <= min) { min = d; best = point; }
    }
    return best?.place ?? null;
  };
  const districts = new Map(data.districts.map((district) => [district.ref, district]));
  const [minX, maxX, minY, maxY] = points.reduce(([a, b, c, d], point) => [Math.min(a, point.x), Math.max(b, point.x), Math.min(c, point.y), Math.max(d, point.y)], [Infinity, -Infinity, Infinity, -Infinity]);
  // Finer hexagons for one district, coarser ones for many, so the page stays quick.
  const area = Math.min((maxX - minX + 2 * reach) * (maxY - minY + 2 * reach), places.length * Math.PI * reach * reach);
  grid.hexKm = Math.max(0.8, Math.sqrt(area / MAX_CELLS / 2.6));
  const w = grid.hexKm * Math.sqrt(3), h = grid.hexKm * 1.5;
  for (let row = 0, y = minY - reach; y <= maxY + reach; y += h, row += 1) {
    for (let x = minX - reach + (row % 2 ? w / 2 : 0); x <= maxX + reach; x += w) {
      const place = nearest(x, y);
      const district = place ? districts.get(place.districtRef) : null;
      if (!place || !district || !inDistrict(toLatLng(grid, x, y), district)) continue;
      const cell = { i: grid.cells.length, x, y, place, district };
      grid.cells.push(cell);
      const list = grid.byPlace.get(place.ref);
      if (list) list.push(cell);
      else grid.byPlace.set(place.ref, [cell]);
    }
  }
  // In a city the suburbs are closer together than the hexagons: one without its own belongs to the hexagon it is in.
  for (const point of points) {
    if (grid.byPlace.has(point.place.ref)) continue;
    let near: Cell | null = null, min = grid.hexKm * 1.5;
    for (const cell of grid.cells) { const d = Math.hypot(cell.x - point.x, cell.y - point.y); if (d < min && cell.district.ref === point.place.districtRef) { min = d; near = cell; } }
    if (near) grid.byPlace.set(point.place.ref, [near]);
  }
  return grid;
}

/** Can dispatch offer this kind of job to them? The keys are dispatch's own answers: service|vehicle|truck. */
export const canTake = (technician: CoverageTechnician, filters: Pick<CoverageFilters, "service" | "vehicle" | "truck">) =>
  technician.can.some((key) => {
    const [service, vehicle, truck] = key.split("|");
    return (!filters.service || service === filters.service) && (!filters.vehicle || vehicle === filters.vehicle) && (!filters.truck || truck === filters.truck);
  });
export const isOut = (technician: CoverageTechnician, who: CoverageFilters["who"]) => (who === "all" ? true : who === "duty" ? technician.now !== "off" : technician.now === "free");
export const counts = (technician: CoverageTechnician, filters: CoverageFilters) => !technician.hidden && isOut(technician, filters.who) && canTake(technician, filters);

export const istHourOf = (ms: number) => new Date(ms + 330 * 60_000).getUTCHours();

/** How likely it is that one of them is free: one minus the chance that every one of them is not. */
export const chanceOf = (shares: number[]) => 1 - shares.reduce((none, share) => none * (1 - share), 1);
/** How many are needed for one to be free this often, when each is free this much of the time. */
export const neededFor = (goal: number, share: number) => (share <= 0 ? null : share >= 1 ? 1 : Math.max(1, Math.ceil(Math.log(1 - goal) / Math.log(1 - share) - 1e-9)));

export type Reach = PlacedTechnician & { km: number; inRadius: boolean; minutes: number | null; inTime: boolean };
export type AreaView = {
  place: CoveragePlace; district: CoverageDistrict; cells: Cell[]; status: CoverageStatus; reach: Reach[]; here: Reach[]; inTime: Reach[];
  fastest: number | null; chance: number; need: number | null; add: number | null; share: number; requests: number; none: number; arrivals: number; arrivedInTime: number; prospects: number; based: number;
};
export type Spot = { area: AreaView; cells: number; none: number; places: string[] };
export type CoverageView = {
  filters: CoverageFilters; grid: Grid; technicians: PlacedTechnician[]; areas: AreaView[]; scope: AreaView[]; byPlace: Map<string, AreaView>; inScope: (cell: Cell) => boolean;
  cover: Int16Array; quick: Int16Array; nobody: Float64Array; dense: Int16Array; level: (cell: Cell) => CoverageStatus; percent: number; based: number;
  totals: Record<CoverageStatus, number>; none: number; arrivals: number; arrivedInTime: number; cells: Cell[]; spots: Spot[]; timeKnown: boolean; trafficKnown: boolean; hour: number; usualShare: number;
};

export function scopeTest(filters: Pick<CoverageFilters, "state" | "district" | "area">) {
  return (place: CoveragePlace, district: CoverageDistrict) =>
    (!filters.state || district.state === filters.state) && (!filters.district || district.name === filters.district) && (!filters.area || place.name === filters.area);
}

const wants = (row: DemandRow, filters: CoverageFilters) => (!filters.service || row.service === filters.service) && (!filters.vehicle || row.vehicle === filters.vehicle);

export function createTimer(data: CoverageData, grid: Grid, filters: CoverageFilters) {
  const { travel, traffic, settings } = data;
  const ready = settings.readyMinutes ?? 0;
  const trafficAt = (place: CoveragePlace) => (filters.hour == null ? traffic.nowByPlace[place.ref] ?? traffic.now[place.districtRef] : traffic.byHour[place.districtRef]?.[filters.hour]) ?? null;
  const xy = new Map(data.places.map((place) => [place.ref, toXY(grid, place)]));
  /** Minutes from dispatch to arrival; null when no road around here has been measured yet. */
  const minutes = (from: { x: number; y: number; technician?: CoverageTechnician }, to: { x: number; y: number; place: CoveragePlace }) => {
    const pace = travel.paceByDistrict[to.place.districtRef] ?? travel.pace;
    const km = Math.hypot(from.x - to.x, from.y - to.y);
    // The measured time to the nearest named place, plus or minus the last stretch. From the shop only: nobody has measured the road from where they are now.
    const known = filters.who === "all" && from.technician ? travel.times[String(from.technician.id)]?.[to.place.ref] : undefined;
    const spot = known == null ? null : xy.get(to.place.ref);
    let seconds: number | null = null;
    if (known != null && spot) seconds = Math.max(0, known + (km - Math.hypot(from.x - spot.x, from.y - spot.y)) * (pace ?? 0));
    else if (pace != null) seconds = km * pace;
    return seconds == null ? null : ready + (seconds * (trafficAt(to.place) ?? 1)) / 60;
  };
  return { minutes, trafficAt };
}

export function buildView(data: CoverageData, grid: Grid, filters: CoverageFilters, at = Date.now()): CoverageView {
  const { settings } = data;
  const timed = filters.mode === "time";
  const goal = settings.goalPercent / 100;
  const hour = filters.hour ?? istHourOf(at);
  const timer = createTimer(data, grid, filters);
  const technicians: PlacedTechnician[] = [];
  for (const technician of data.technicians) {
    const point = filters.who === "all" ? technician.base : technician.live;
    if (!point || !counts(technician, filters)) continue;
    // Planning: how much of this hour they are usually free. Right now: they are, or they are not.
    const share = filters.who === "all" ? technician.free[hour] ?? 0 : technician.now === "free" ? 1 : 0;
    technicians.push({ technician, point, share, ...toXY(grid, point) });
  }
  const size = grid.cells.length;
  const cover = new Int16Array(size), quick = new Int16Array(size), dense = new Int16Array(size), nobody = new Float64Array(size).fill(1);
  let timeKnown = !timed;
  for (const item of technicians) for (const cell of grid.cells) {
    const dx = item.x - cell.x, dy = item.y - cell.y, km = Math.sqrt(dx * dx + dy * dy);
    if (km <= DENSITY_KM) dense[cell.i] += 1;
    if (km > item.technician.radiusKm) continue;
    cover[cell.i] += 1;
    if (!timed) continue;
    const minutes = timer.minutes(item, cell);
    if (minutes == null) continue;
    timeKnown = true;
    if (minutes > settings.targetMinutes) continue;
    quick[cell.i] += 1;
    nobody[cell.i] *= 1 - item.share;
  }
  const test = scopeTest(filters);
  // A hexagon is in the chosen place when any place that belongs to it is: one can hold several suburbs.
  const inside = new Set<number>();
  const districts = new Map(data.districts.map((district) => [district.ref, district]));
  for (const place of data.places) { const district = districts.get(place.districtRef); if (district && test(place, district)) for (const cell of grid.byPlace.get(place.ref) || []) inside.add(cell.i); }
  const inScope = (cell: Cell) => inside.has(cell.i);
  const level = (cell: Cell): CoverageStatus => {
    if (!cover[cell.i]) return "none";
    if (!timed) return cover[cell.i] >= settings.enough ? "ok" : "few";
    if (!quick[cell.i]) return "slow";
    return 1 - nobody[cell.i] >= goal ? "ok" : "few";
  };
  const usual = technicians.length ? technicians.reduce((sum, item) => sum + item.share, 0) / technicians.length : 0;
  const based = new Map<string, number>();
  for (const { technician } of technicians) if (technician.placeRef) based.set(technician.placeRef, (based.get(technician.placeRef) || 0) + 1);
  const areas: AreaView[] = [];
  for (const place of data.places) {
    const cells = grid.byPlace.get(place.ref), district = districts.get(place.districtRef);
    if (!cells || !district) continue;
    const spot = toXY(grid, place);
    const reach = technicians.map((item): Reach => {
      const km = Math.hypot(item.x - spot.x, item.y - spot.y), inRadius = km <= item.technician.radiusKm;
      const minutes = timed ? timer.minutes(item, { ...spot, place }) : null;
      return { ...item, km, inRadius, minutes, inTime: inRadius && minutes != null && minutes <= settings.targetMinutes };
    }).sort((a, b) => Number(b.inRadius) - Number(a.inRadius) || (a.inRadius ? (a.minutes ?? a.km) - (b.minutes ?? b.km) : a.km - a.technician.radiusKm - (b.km - b.technician.radiusKm)));
    const here = reach.filter((item) => item.inRadius), inTime = here.filter((item) => item.inTime);
    const chance = chanceOf(inTime.map((item) => item.share));
    const share = inTime.length ? inTime.reduce((sum, item) => sum + item.share, 0) / inTime.length : usual;
    const need = timed ? neededFor(goal, share) : settings.enough;
    const status: CoverageStatus = !here.length ? "none" : timed ? (!inTime.length ? "slow" : chance >= goal ? "ok" : "few") : here.length >= settings.enough ? "ok" : "few";
    const rows = (data.demand.byPlace[place.ref] || []).filter((row) => wants(row, filters)), arrived = rows.filter((row) => row.minutes != null);
    areas.push({
      place, district, cells, status, reach, here, inTime, chance, need, share,
      fastest: here.reduce<number | null>((min, item) => (item.minutes == null ? min : min == null ? item.minutes : Math.min(min, item.minutes)), null),
      add: status === "ok" ? 0 : need == null ? null : Math.max(1, need - (timed ? inTime : here).length),
      requests: rows.length, none: rows.filter((row) => row.none).length, arrivals: arrived.length, arrivedInTime: arrived.filter((row) => (row.minutes as number) <= settings.targetMinutes).length,
      prospects: data.prospects[place.ref] || 0, based: based.get(place.ref) || 0,
    });
  }
  const scope = areas.filter((area) => test(area.place, area.district));
  const totals = { none: 0, slow: 0, few: 0, ok: 0 };
  for (const area of scope) totals[area.status] += 1;
  const cells = [...new Set(scope.flatMap((area) => area.cells))], good = timed ? quick : cover;
  const sum = (read: (area: AreaView) => number) => scope.reduce((total, area) => total + read(area), 0);
  const view: CoverageView = {
    filters, grid, technicians, areas, scope, byPlace: new Map(areas.map((area) => [area.place.ref, area])), inScope, cover, quick, nobody, dense, level,
    percent: cells.length ? cells.filter((cell) => good[cell.i] > 0).length / cells.length : 0, based: sum((area) => area.based), totals, none: sum((area) => area.none), arrivals: sum((area) => area.arrivals), arrivedInTime: sum((area) => area.arrivedInTime),
    cells, spots: [], timeKnown, trafficKnown: scope.some((area) => timer.trafficAt(area.place) != null), hour, usualShare: usual,
  };
  view.spots = suggest(data, view);
  return view;
}

/** What one more technician at a point would add: land that nobody reaches (in time) today. */
export function gainOf(data: CoverageData, view: CoverageView, point: LatLng, radiusKm: number, taken?: Uint8Array) {
  const { grid, filters } = view, timed = filters.mode === "time", timer = createTimer(data, grid, { ...filters, who: "all" });
  const from = toXY(grid, point), good = timed ? view.quick : view.cover;
  const cells: Cell[] = [], seen = new Map<string, number>();
  for (const cell of grid.cells) {
    if (good[cell.i] > 0 || taken?.[cell.i] || !view.inScope(cell)) continue;
    if (Math.abs(cell.x - from.x) > radiusKm || Math.abs(cell.y - from.y) > radiusKm || Math.hypot(cell.x - from.x, cell.y - from.y) > radiusKm) continue;
    if (timed) {
      const minutes = timer.minutes(from, cell);
      if (minutes == null || minutes > data.settings.targetMinutes) continue;
    }
    cells.push(cell);
    seen.set(cell.place.ref, (seen.get(cell.place.ref) || 0) + 1);
  }
  const places = [...seen].sort((a, b) => b[1] - a[1]);
  // A request with no technician counts in the share of its place that this point would reach.
  const none = places.reduce((total, [ref, n]) => { const area = view.byPlace.get(ref); return area ? total + area.none * (n / area.cells.length) : total; }, 0);
  return { cells, none: Math.round(none), places: places.map(([ref]) => view.byPlace.get(ref)?.place.name ?? "").filter(Boolean) };
}

/** Where one more technician helps most: take the best place, count its land as covered, look again. */
function suggest(data: CoverageData, view: CoverageView): Spot[] {
  const taken = new Uint8Array(view.grid.cells.length), radius = data.settings.defaultRadiusKm, good = view.filters.mode === "time" ? view.quick : view.cover;
  const open = view.scope.map((area) => ({ area, gaps: area.cells.filter((cell) => !good[cell.i]).length })).filter(({ gaps }) => gaps > 0);
  const weight = (area: AreaView) => ({ city: 6, town: 4, suburb: 2 })[area.place.kind] ?? 1;
  // Places people know and ask from come first; a hamlet is only tried when nothing bigger is near the gap.
  const candidates = open.sort((a, b) => (b.gaps + b.area.none * 20) * weight(b.area) - (a.gaps + a.area.none * 20) * weight(a.area)).slice(0, 80).map(({ area }) => area);
  const spots: Spot[] = [];
  while (spots.length < 5) {
    let best: (Spot & { score: number; list: Cell[] }) | null = null;
    for (const area of candidates) {
      if (spots.some((spot) => spot.area === area)) continue;
      const gain = gainOf(data, view, area.place, radius, taken);
      // A customer who found no one says more than empty land does: each counts for as much as 40 square kilometres.
      const score = gain.cells.length * view.grid.hexKm ** 2 * 2.6 + gain.none * 40 + weight(area) * 2;
      if (gain.cells.length * view.grid.hexKm ** 2 >= 4 && (!best || score > best.score)) best = { area, cells: gain.cells.length, none: gain.none, places: gain.places, score, list: gain.cells };
    }
    if (!best) break;
    for (const cell of best.list) taken[cell.i] = 1;
    spots.push({ area: best.area, cells: best.cells, none: best.none, places: best.places });
  }
  return spots;
}

/** A nearby technician who would reach this place by going a little further than they chose. */
export function nudgeOf(area: AreaView): Reach | null {
  const closest = area.reach.filter((item) => !item.inRadius).sort((a, b) => a.km - a.technician.radiusKm - (b.km - b.technician.radiusKm))[0];
  return closest && closest.km - closest.technician.radiusKm <= Math.max(5, closest.technician.radiusKm * 0.4) ? closest : null;
}

export type Choice = { value: string; label: string; count: number };
/** The choices of every filter, each with the number of technicians it would leave. */
export function buildChoices(data: CoverageData, filters: CoverageFilters, name: { service: (key: string) => string; truck: (key: string) => string; vehicle: (key: string) => string }) {
  const here = (technician: CoverageTechnician, skip: string[] = []) => (skip.includes("state") || !filters.state || technician.state === filters.state)
    && (skip.includes("district") || !filters.district || technician.district === filters.district) && (skip.includes("area") || !filters.area || technician.area === filters.area);
  const able = (technician: CoverageTechnician, change: Partial<CoverageFilters> = {}) => counts(technician, { ...filters, ...change });
  const tally = (list: CoverageTechnician[], read: (technician: CoverageTechnician) => string, all: string[]) => {
    const map = new Map(all.map((value) => [value, 0]));
    for (const technician of list) map.set(read(technician), (map.get(read(technician)) || 0) + 1);
    return [...map].map(([value, count]) => ({ value, label: value, count })).sort((a, b) => Number(a.value === NOT_SET) - Number(b.value === NOT_SET) || b.count - a.count || a.label.localeCompare(b.label));
  };
  const byRef = new Map(data.districts.map((district) => [district.ref, district]));
  const inState = data.districts.filter((district) => !filters.state || district.state === filters.state);
  const inPlace = data.places.filter((place) => { const district = byRef.get(place.districtRef); return district && (!filters.state || district.state === filters.state) && (!filters.district || district.name === filters.district); });
  const states = data.technicians.filter((technician) => able(technician)), districts = states.filter((technician) => here(technician, ["district", "area"])), areas = states.filter((technician) => here(technician, ["area"]));
  const count = (change: Partial<CoverageFilters>) => data.technicians.filter((technician) => here(technician) && able(technician, change)).length;
  const trucks = [...new Set(data.technicians.flatMap((technician) => technician.trucks))], vehicles = [...new Set(data.technicians.flatMap((technician) => technician.can.map((key) => key.split("|")[1])))];
  const option = (value: string, label: string, n: number): Choice => ({ value, label, count: n });
  return {
    state: { total: states.length, list: tally(states, (technician) => technician.state, data.districts.map((district) => district.state)) },
    district: { total: districts.length, list: tally(districts, (technician) => technician.district, inState.map((district) => district.name)) },
    area: { total: areas.length, list: tally(areas, (technician) => technician.area, inPlace.map((place) => place.name)) },
    service: { total: count({ service: "", truck: "" }), list: data.services.map((value) => option(value, name.service(value), count({ service: value, truck: "" }))).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)) },
    truck: { total: count({ truck: "" }), list: trucks.map((value) => option(value, name.truck(value), count({ truck: value }))) },
    vehicle: { total: count({ vehicle: "" }), list: vehicles.map((value) => option(value, name.vehicle(value), count({ vehicle: value }))).sort((a, b) => b.count - a.count) },
  };
}
