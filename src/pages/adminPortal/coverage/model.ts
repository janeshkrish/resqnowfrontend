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

// Things on the ground sorted into squares, so a look around a point never goes through all of them.
const bucketOf = (cx: number, cy: number) => (cx + 50_000) * 100_000 + cy + 50_000;
const bucketed = <T extends { x: number; y: number }>(list: T[], size: number) => {
  const map = new Map<number, T[]>();
  for (const item of list) {
    const key = bucketOf(Math.floor(item.x / size), Math.floor(item.y / size)), known = map.get(key);
    if (known) known.push(item);
    else map.set(key, [item]);
  }
  return map;
};
const around = <T>(map: Map<number, T[]>, size: number, x: number, y: number, see: (item: T) => void) => {
  const bx = Math.floor(x / size), by = Math.floor(y / size);
  for (let cx = bx - 1; cx <= bx + 1; cx += 1) for (let cy = by - 1; cy <= by + 1; cy += 1) map.get(bucketOf(cx, cy))?.forEach(see);
};

/**
 * The land people need help on: small hexagons within a few kilometres of a named place, inside its district.
 * Forest and hills with no place near them are left out, so empty land never looks like a shortage.
 */
export function buildGrid(data: Pick<CoverageData, "places" | "districts"> & { settings: Pick<CoverageData["settings"], "placeReachKm"> }): Grid {
  const places = data.places;
  const origin = places.length ? { lat: places.reduce((sum, place) => sum + place.lat, 0) / places.length, lng: places.reduce((sum, place) => sum + place.lng, 0) / places.length } : { lat: 0, lng: 0 };
  const cosLat = 111.32 * Math.cos((origin.lat * Math.PI) / 180);
  const grid: Grid = { cells: [], hexKm: 1, origin, cosLat, byPlace: new Map() };
  if (!places.length) return grid;
  const reach = data.settings.placeReachKm;
  const points = places.map((place) => ({ place, ...toXY(grid, place) }));
  const buckets = bucketed(points, reach);
  const nearest = (x: number, y: number) => {
    let best: CoveragePlace | null = null, min = reach;
    around(buckets, reach, x, y, (point) => {
      const d = Math.hypot(point.x - x, point.y - y);
      if (d <= min) { min = d; best = point.place; }
    });
    return best as CoveragePlace | null;
  };
  const districts = new Map(data.districts.map((district) => [district.ref, district]));
  const [minX, maxX, minY, maxY] = points.reduce(([a, b, c, d], point) => [Math.min(a, point.x), Math.max(b, point.x), Math.min(c, point.y), Math.max(d, point.y)], [Infinity, -Infinity, Infinity, -Infinity]);
  // Finer hexagons for one district, coarser ones for many, so the page stays quick. What counts is the land near the
  // places, not the rectangle around them: a district with a piece far away must not make everyone's hexagons large.
  const fine = reach / 2, land = new Set<number>();
  for (const point of points) for (let cx = Math.floor((point.x - reach) / fine); cx * fine < point.x + reach; cx += 1) for (let cy = Math.floor((point.y - reach) / fine); cy * fine < point.y + reach; cy += 1) {
    if (Math.hypot((cx + 0.5) * fine - point.x, (cy + 0.5) * fine - point.y) <= reach) land.add(bucketOf(cx, cy));
  }
  grid.hexKm = Math.max(0.8, Math.sqrt((land.size * fine * fine) / MAX_CELLS / 2.6));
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
  const close = grid.hexKm * 1.5, cells = bucketed(grid.cells, close);
  for (const point of points) {
    if (grid.byPlace.has(point.place.ref)) continue;
    let near = null as Cell | null, min = close;
    around(cells, close, point.x, point.y, (cell) => { const d = Math.hypot(cell.x - point.x, cell.y - point.y); if (d < min && cell.district.ref === point.place.districtRef) { min = d; near = cell; } });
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
  place: CoveragePlace; district: CoverageDistrict; cells: Cell[]; status: CoverageStatus; hereCount: number; inTimeCount: number;
  /** Who they are, the closest first. Worked out when asked: thousands of places are counted, a few are opened. */
  readonly reach: Reach[]; readonly here: Reach[]; readonly inTime: Reach[];
  fastest: number | null; chance: number; need: number | null; add: number | null; share: number; requests: number; none: number; arrivals: number; arrivedInTime: number; prospects: number; based: number;
};
export type Spot = { area: AreaView; cells: number; none: number; places: string[] };
export type CoverageView = {
  filters: CoverageFilters; grid: Grid; technicians: PlacedTechnician[]; areas: AreaView[]; scope: AreaView[]; byPlace: Map<string, AreaView>; inScope: (cell: Cell) => boolean;
  cover: Int16Array; quick: Int16Array; nobody: Float64Array; dense: Int16Array; level: (cell: Cell) => CoverageStatus; percent: number; based: number;
  totals: Record<CoverageStatus, number>; none: number; arrivals: number; arrivedInTime: number; cells: Cell[]; spots: Spot[]; timer: Timer; timeKnown: boolean; trafficKnown: boolean; hour: number; usualShare: number;
};

export function scopeTest(filters: Pick<CoverageFilters, "state" | "district" | "area">) {
  return (place: CoveragePlace, district: CoverageDistrict) =>
    (!filters.state || district.state === filters.state) && (!filters.district || district.name === filters.district) && (!filters.area || place.name === filters.area);
}

const wants = (row: DemandRow, filters: CoverageFilters) => (!filters.service || row.service === filters.service) && (!filters.vehicle || row.vehicle === filters.vehicle);

type Timer = ReturnType<typeof createTimer>;
export function createTimer(data: CoverageData, grid: Grid, filters: Pick<CoverageFilters, "who" | "hour">) {
  const { travel, traffic, settings } = data;
  const ready = settings.readyMinutes ?? 0;
  const trafficAt = (place: CoveragePlace) => (filters.hour == null ? traffic.nowByPlace[place.ref] ?? traffic.now[place.districtRef] : traffic.byHour[place.districtRef]?.[filters.hour]) ?? null;
  type Known = { x: number; y: number; pace: number | null; slower: number };
  const spots = new Map<CoveragePlace, Known>();
  const spotOf = (place: CoveragePlace): Known => {
    const kept = spots.get(place);
    if (kept) return kept;
    const spot = { ...toXY(grid, place), pace: travel.paceByDistrict[place.districtRef] ?? travel.pace, slower: trafficAt(place) ?? 1 };
    spots.set(place, spot);
    return spot;
  };
  /** Minutes from dispatch to arrival; null when no road around here has been measured yet. */
  const minutes = (from: { x: number; y: number; technician?: CoverageTechnician }, to: { x: number; y: number; place: CoveragePlace }) => {
    const spot = spotOf(to.place), { pace } = spot;
    const dx = from.x - to.x, dy = from.y - to.y, km = Math.sqrt(dx * dx + dy * dy);
    // The measured time to the nearest named place, plus or minus the last stretch. From the shop only: nobody has measured the road from where they are now.
    const known = filters.who === "all" && from.technician ? travel.times[String(from.technician.id)]?.[to.place.ref] : undefined;
    let seconds: number | null = null;
    if (known != null) seconds = Math.max(0, known + (km - Math.hypot(from.x - spot.x, from.y - spot.y)) * (pace ?? 0));
    else if (pace != null) seconds = km * pace;
    return seconds == null ? null : ready + (seconds * spot.slower) / 60;
  };
  return { minutes, trafficAt };
}

type Core = Pick<CoverageView, "technicians" | "areas" | "byPlace" | "cover" | "quick" | "nobody" | "dense" | "timer" | "timeKnown" | "hour" | "usualShare">;
/** Who reaches what. It does not depend on the state, district or area chosen, so choosing one does not work it out again. */
function buildCore(data: CoverageData, grid: Grid, filters: CoverageFilters, hour: number): Core {
  const { settings } = data;
  const timed = filters.mode === "time";
  const goal = settings.goalPercent / 100;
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
  const districts = new Map(data.districts.map((district) => [district.ref, district]));
  const usualShare = technicians.length ? technicians.reduce((sum, item) => sum + item.share, 0) / technicians.length : 0;
  const based = new Map<string, number>();
  for (const { technician } of technicians) if (technician.placeRef) based.set(technician.placeRef, (based.get(technician.placeRef) || 0) + 1);
  const areas: AreaView[] = [];
  for (const place of data.places) {
    const cells = grid.byPlace.get(place.ref), district = districts.get(place.districtRef);
    if (!cells || !district) continue;
    const spot = { ...toXY(grid, place), place };
    let hereCount = 0, inTimeCount = 0, shares = 0, none = 1, fastest: number | null = null;
    for (const item of technicians) {
      const dx = item.x - spot.x, dy = item.y - spot.y;
      if (Math.sqrt(dx * dx + dy * dy) > item.technician.radiusKm) continue;
      hereCount += 1;
      if (!timed) continue;
      const minutes = timer.minutes(item, spot);
      if (minutes == null) continue;
      if (fastest == null || minutes < fastest) fastest = minutes;
      if (minutes > settings.targetMinutes) continue;
      inTimeCount += 1;
      shares += item.share;
      none *= 1 - item.share;
    }
    const chance = 1 - none;
    const share = inTimeCount ? shares / inTimeCount : usualShare;
    const need = timed ? neededFor(goal, share) : settings.enough;
    const status: CoverageStatus = !hereCount ? "none" : timed ? (!inTimeCount ? "slow" : chance >= goal ? "ok" : "few") : hereCount >= settings.enough ? "ok" : "few";
    const rows = (data.demand.byPlace[place.ref] || []).filter((row) => wants(row, filters)), arrived = rows.filter((row) => row.minutes != null);
    let list: Reach[] | null = null;
    const reach = () => (list ??= technicians.map((item): Reach => {
      const km = Math.hypot(item.x - spot.x, item.y - spot.y), inRadius = km <= item.technician.radiusKm;
      const minutes = timed ? timer.minutes(item, spot) : null;
      return { ...item, km, inRadius, minutes, inTime: inRadius && minutes != null && minutes <= settings.targetMinutes };
    }).sort((a, b) => Number(b.inRadius) - Number(a.inRadius) || (a.inRadius ? (a.minutes ?? a.km) - (b.minutes ?? b.km) : a.km - a.technician.radiusKm - (b.km - b.technician.radiusKm))));
    areas.push({
      place, district, cells, status, hereCount, inTimeCount, chance, need, share, fastest,
      get reach() { return reach(); }, get here() { return reach().filter((item) => item.inRadius); }, get inTime() { return reach().filter((item) => item.inTime); },
      add: status === "ok" ? 0 : need == null ? null : Math.max(1, need - (timed ? inTimeCount : hereCount)),
      requests: rows.length, none: rows.filter((row) => row.none).length, arrivals: arrived.length, arrivedInTime: arrived.filter((row) => (row.minutes as number) <= settings.targetMinutes).length,
      prospects: data.prospects[place.ref] || 0, based: based.get(place.ref) || 0,
    });
  }
  return { technicians, areas, byPlace: new Map(areas.map((area) => [area.place.ref, area])), cover, quick, nobody, dense, timer, timeKnown, hour, usualShare };
}
const cores = new WeakMap<CoverageData, { grid: Grid; key: string; core: Core }>();

export function buildView(data: CoverageData, grid: Grid, filters: CoverageFilters, at = Date.now()): CoverageView {
  const { settings } = data;
  const timed = filters.mode === "time";
  const goal = settings.goalPercent / 100;
  const hour = filters.hour ?? istHourOf(at);
  const key = [filters.mode, filters.who, filters.service, filters.truck, filters.vehicle, filters.hour, hour].join("|");
  let known = cores.get(data);
  if (!known || known.grid !== grid || known.key !== key) {
    known = { grid, key, core: buildCore(data, grid, filters, hour) };
    cores.set(data, known);
  }
  const { core } = known, { cover, quick, nobody, timer } = core;
  const test = scopeTest(filters);
  const scope = core.areas.filter((area) => test(area.place, area.district));
  // A hexagon is in the chosen place when any place that belongs to it is: one can hold several suburbs.
  const inside = new Uint8Array(grid.cells.length), cells: Cell[] = [];
  for (const area of scope) for (const cell of area.cells) if (!inside[cell.i]) { inside[cell.i] = 1; cells.push(cell); }
  const level = (cell: Cell): CoverageStatus => {
    if (!cover[cell.i]) return "none";
    if (!timed) return cover[cell.i] >= settings.enough ? "ok" : "few";
    if (!quick[cell.i]) return "slow";
    return 1 - nobody[cell.i] >= goal ? "ok" : "few";
  };
  const totals = { none: 0, slow: 0, few: 0, ok: 0 };
  for (const area of scope) totals[area.status] += 1;
  const good = timed ? quick : cover;
  const sum = (read: (area: AreaView) => number) => scope.reduce((total, area) => total + read(area), 0);
  const view: CoverageView = {
    ...core, filters, grid, scope, inScope: (cell) => inside[cell.i] === 1, level,
    percent: cells.length ? cells.filter((cell) => good[cell.i] > 0).length / cells.length : 0, based: sum((area) => area.based), totals, none: sum((area) => area.none), arrivals: sum((area) => area.arrivals), arrivedInTime: sum((area) => area.arrivedInTime),
    cells, spots: [], trafficKnown: scope.some((area) => timer.trafficAt(area.place) != null),
  };
  view.spots = suggest(data, view);
  return view;
}

/** The places one technician reaches: all of them, those they are the only one for, and those they reach in time. */
export function servedBy(data: CoverageData, view: CoverageView, item: PlacedTechnician) {
  const reached: AreaView[] = [], only: AreaView[] = [], quick: AreaView[] = [];
  for (const area of view.areas) {
    const spot = { ...toXY(view.grid, area.place), place: area.place };
    const dx = item.x - spot.x, dy = item.y - spot.y;
    if (Math.sqrt(dx * dx + dy * dy) > item.technician.radiusKm) continue;
    reached.push(area);
    if (area.hereCount === 1) only.push(area);
    const minutes = view.filters.mode === "time" ? view.timer.minutes(item, spot) : null;
    if (minutes != null && minutes <= data.settings.targetMinutes) quick.push(area);
  }
  return { reached, only, quick };
}

/** Whose record leaves them out of the map, or makes it look better than it is. Only pointed out: the map follows dispatch. */
export function toFix(data: CoverageData) {
  const offered = data.technicians.filter((item) => !item.hidden);
  return {
    missing: data.technicians.filter((item) => !item.base),
    guessed: data.technicians.filter((item) => item.base && item.baseSource === "last_seen"),
    noJobs: offered.filter((item) => !item.can.length),
    far: offered.filter((item) => item.radiusSet && item.radiusKm > data.settings.usualRadiusKm).sort((a, b) => b.radiusKm - a.radiusKm),
  };
}

/** The land among these gaps that a point would add: within its radius, and not too slow to get to. */
function gapsAround(data: CoverageData, view: CoverageView, gaps: Cell[], point: LatLng, radiusKm: number) {
  const timed = view.filters.mode === "time", from = toXY(view.grid, point), limit = radiusKm * radiusKm;
  return gaps.filter((cell) => {
    const dx = cell.x - from.x, dy = cell.y - from.y;
    if (dx * dx + dy * dy > limit) return false;
    if (!timed) return true;
    const minutes = view.timer.minutes(from, cell);
    return minutes != null && minutes <= data.settings.targetMinutes;
  });
}
/** The land in view that nobody reaches (in time) today. */
const gapsOf = (view: CoverageView) => { const good = view.filters.mode === "time" ? view.quick : view.cover; return view.cells.filter((cell) => !good[cell.i]); };
function gainIn(view: CoverageView, cells: Cell[]) {
  const seen = new Map<string, number>();
  for (const cell of cells) seen.set(cell.place.ref, (seen.get(cell.place.ref) || 0) + 1);
  // A request with no technician counts in the share of its place that this point would reach.
  let none = 0;
  for (const [ref, n] of seen) { const area = view.byPlace.get(ref); if (area) none += area.none * (n / area.cells.length); }
  return { cells, none: Math.round(none), seen };
}
const namesOf = (view: CoverageView, seen: Map<string, number>) => [...seen].sort((a, b) => b[1] - a[1]).map(([ref]) => view.byPlace.get(ref)?.place.name ?? "").filter(Boolean);

/** What one more technician at a point would add: land that nobody reaches (in time) today. */
export function gainOf(data: CoverageData, view: CoverageView, point: LatLng, radiusKm: number) {
  const { cells, none, seen } = gainIn(view, gapsAround(data, view, gapsOf(view), point, radiusKm));
  return { cells, none, places: namesOf(view, seen) };
}

/** Where one more technician helps most: take the best place, count its land as covered, look again. */
function suggest(data: CoverageData, view: CoverageView): Spot[] {
  const gaps = gapsOf(view);
  if (!gaps.length) return [];
  const gap = new Uint8Array(view.grid.cells.length), radius = data.settings.defaultRadiusKm;
  for (const cell of gaps) gap[cell.i] = 1;
  const open = view.scope.map((area) => ({ area, n: area.cells.reduce((sum, cell) => sum + gap[cell.i], 0) })).filter(({ n }) => n > 0);
  const weight = (area: AreaView) => ({ city: 6, town: 4, suburb: 2 })[area.place.kind] ?? 1;
  const first = ({ area, n }: (typeof open)[number]) => (n + area.none * 20) * weight(area);
  // Places people know and ask from come first; a hamlet is only tried when nothing bigger is near the gap.
  const candidates = open.sort((a, b) => first(b) - first(a)).slice(0, 80).map(({ area }) => ({ area, cells: gapsAround(data, view, gaps, area.place, radius) }));
  const spots: Spot[] = [];
  while (spots.length < 5) {
    let best: { area: AreaView; gain: ReturnType<typeof gainIn>; score: number } | null = null;
    for (const candidate of candidates) {
      if (spots.some((spot) => spot.area === candidate.area)) continue;
      const gain = gainIn(view, candidate.cells.filter((cell) => gap[cell.i]));
      // A customer who found no one says more than empty land does: each counts for as much as 40 square kilometres.
      const score = gain.cells.length * view.grid.hexKm ** 2 * 2.6 + gain.none * 40 + weight(candidate.area) * 2;
      if (gain.cells.length * view.grid.hexKm ** 2 >= 4 && (!best || score > best.score)) best = { area: candidate.area, gain, score };
    }
    if (!best) break;
    for (const cell of best.gain.cells) gap[cell.i] = 0;
    spots.push({ area: best.area, cells: best.gain.cells.length, none: best.gain.none, places: namesOf(view, best.gain.seen) });
  }
  return spots;
}

/** A nearby technician who would reach this place by going a little further than they chose. */
export function nudgeOf(area: AreaView): Reach | null {
  const closest = area.reach.filter((item) => !item.inRadius).sort((a, b) => a.km - a.technician.radiusKm - (b.km - b.technician.radiusKm))[0];
  return closest && closest.km - closest.technician.radiusKm <= Math.max(5, closest.technician.radiusKm * 0.4) ? closest : null;
}

const { compare } = new Intl.Collator("en");
export type Choice = { value: string; label: string; count: number };
/** The choices of every filter, each with the number of technicians it would leave. */
export function buildChoices(data: CoverageData, filters: CoverageFilters, name: { service: (key: string) => string; truck: (key: string) => string; vehicle: (key: string) => string }) {
  const here = (technician: CoverageTechnician, skip: string[] = []) => (skip.includes("state") || !filters.state || technician.state === filters.state)
    && (skip.includes("district") || !filters.district || technician.district === filters.district) && (skip.includes("area") || !filters.area || technician.area === filters.area);
  const able = (technician: CoverageTechnician, change: Partial<CoverageFilters> = {}) => counts(technician, { ...filters, ...change });
  const tally = (list: CoverageTechnician[], read: (technician: CoverageTechnician) => string, all: string[]) => {
    const map = new Map(all.map((value) => [value, 0]));
    for (const technician of list) map.set(read(technician), (map.get(read(technician)) || 0) + 1);
    return [...map].map(([value, count]) => ({ value, label: value, count })).sort((a, b) => Number(a.value === NOT_SET) - Number(b.value === NOT_SET) || b.count - a.count || compare(a.label, b.label));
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
    service: { total: count({ service: "", truck: "" }), list: data.services.map((value) => option(value, name.service(value), count({ service: value, truck: "" }))).sort((a, b) => b.count - a.count || compare(a.label, b.label)) },
    truck: { total: count({ truck: "" }), list: trucks.map((value) => option(value, name.truck(value), count({ truck: value }))) },
    vehicle: { total: count({ vehicle: "" }), list: vehicles.map((value) => option(value, name.vehicle(value), count({ vehicle: value }))).sort((a, b) => b.count - a.count) },
  };
}
