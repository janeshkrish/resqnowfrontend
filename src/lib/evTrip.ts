import { apiFetch, readJsonSafely } from "@/lib/api";

// "Will I make it?": the EV trip check on the live radar. The server looks everything up live
// (route and traffic, chargers on the way, which are free now); this file only carries the
// driver's readings there and keeps their car's details on the phone for next time.

/** The plugs a driver can pick, in the words used at Indian chargers. */
export const TRIP_PLUGS = ["CCS2", "Type 2", "GB/T", "CHAdeMO", "Type 1", "CCS1", "Tesla", "Home socket"] as const;
export type TripPlug = (typeof TRIP_PLUGS)[number];

export type EvModel = {
  id: string;
  name: string;
  detail?: string;
  kind: "car" | "two-wheeler";
  batteryKWh: number;
  plugs: string[];
  maxDcKW?: number;
  maxAcKW?: number;
};

/** The driver's car: a model from Open EV Data, or details they typed themselves. */
export type TripVehicle = {
  modelId?: string;
  name?: string;
  kind: "car" | "two-wheeler";
  batteryKWh?: number;
  plugs: string[];
  maxDcKW?: number;
  maxAcKW?: number;
};

export type TripPlace = { lat: number; lng: number; label?: string };

export type TripRequest = {
  from: TripPlace;
  to: TripPlace;
  chargePct: number;
  rangeKm: number;
  reservePct: number;
  chargeToPct: number;
  vehicle: TripVehicle;
};

export type TripStop = {
  id: string;
  name: string;
  brand?: string;
  address?: string;
  phone?: string;
  lat: number;
  lng: number;
  atKm: number;
  detourMinutes: number;
  plug: { type: string; current?: "AC" | "DC"; kw: number };
  arrivePct: number;
  leavePct: number;
  chargeMinutes: number;
  live?: { available: number; total: number };
};

export type TripResult = {
  status: "direct" | "stops" | "unreachable";
  checkedAt: string;
  from: TripPlace;
  to: TripPlace;
  distanceKm: number;
  driveMinutes: number;
  trafficDelayMinutes: number;
  chargeMinutes: number;
  totalMinutes?: number;
  arriveAt?: string;
  arrivePct?: number;
  reservePct: number;
  chargeToPct: number;
  vehicle: { name?: string; batteryKWh: number; plugs: string[]; curveUsed: boolean };
  stops: TripStop[];
  runsOutAtKm?: number;
  reserveAtKm?: number;
  runsOutAt?: { lat: number; lng: number };
  chargersSearched?: number;
  chargersFound?: number;
  /** Average speed on the road, without traffic hold-ups. */
  avgSpeedKmh?: number;
  /** Hills: extra battery the climbs take (estimated for a vehicle of `weightKg`). */
  energy?: { hills: boolean; hillsPct?: number; weightKg?: number };
  /** Things the driver should know: a fast road, charging times that may run long. */
  notes?: string[];
  route: Array<[number, number]>;
  sources: { route: string; chargers?: string; specs?: string };
};

export class TripError extends Error {
  constructor(message: string, public readonly code: string | null, public readonly status: number) {
    super(message);
    this.name = "TripError";
  }
}

export async function checkEvTrip(request: TripRequest, signal?: AbortSignal): Promise<TripResult> {
  const response = await apiFetch("/api/public/ev-trip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });
  const data = await readJsonSafely<TripResult & { error?: string; code?: string }>(response);
  if (!response.ok || !data || !Array.isArray(data.route)) {
    throw new TripError(data?.error || "The trip check didn’t work. Try again.", data?.code ?? null, response.status);
  }
  return data;
}

export async function searchEvModels(query: string, signal?: AbortSignal): Promise<{ models: EvModel[]; attribution?: { label: string; url: string } }> {
  const response = await apiFetch(`/api/public/ev-models?q=${encodeURIComponent(query.trim())}&limit=8`, { signal });
  const data = await readJsonSafely<{ models?: EvModel[]; attribution?: { label: string; url: string }; error?: string; code?: string }>(response);
  if (!response.ok || !data) throw new TripError(data?.error || "Car models are unavailable right now.", data?.code ?? null, response.status);
  return { models: Array.isArray(data.models) ? data.models : [], attribution: data.attribution };
}

// ---------- Saved on the phone ----------

const STORAGE_KEY = "resqnow_ev_trip";
export type TripPrefs = { vehicle?: TripVehicle; reservePct: number; chargeToPct: number };
export const DEFAULT_PREFS: TripPrefs = { reservePct: 10, chargeToPct: 80 };

export function loadTripPrefs(): TripPrefs {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!saved || typeof saved !== "object") return DEFAULT_PREFS;
    const vehicle = saved.vehicle && Array.isArray(saved.vehicle.plugs) ? saved.vehicle as TripVehicle : undefined;
    return {
      vehicle,
      reservePct: Number.isFinite(saved.reservePct) ? saved.reservePct : DEFAULT_PREFS.reservePct,
      chargeToPct: Number.isFinite(saved.chargeToPct) ? saved.chargeToPct : DEFAULT_PREFS.chargeToPct,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveTripPrefs(prefs: TripPrefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Private browsing can refuse storage; the trip still works, it just isn't remembered.
  }
}

// ---------- Words ----------

/** "1 h 25 min", "40 min". */
export function durationText(minutes: number) {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** "7:45 pm" in the phone's own time zone. */
export function clockText(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)$/i, (m) => ` ${m.trim().toLowerCase()}`);
}

export const pctText = (pct: number) => `${Math.max(0, Math.round(pct))}%`;

export function vehicleSummary(vehicle: TripVehicle) {
  return [
    vehicle.batteryKWh ? `${vehicle.batteryKWh} kWh` : null,
    vehicle.plugs.join(" + ") || null,
    vehicle.maxDcKW ? `fast charges at ${vehicle.maxDcKW} kW` : null,
  ].filter(Boolean).join(" · ");
}

/** A two-wheeler's charging speed from how long a full charge takes at home. */
export function acKwFromHours(batteryKWh: number, hours: number) {
  return Math.round((batteryKWh / hours) * 100) / 100;
}

export type TripNote = { id: string; text: string; action?: { label: string; patch: Partial<TripRequest> } };

/** What the driver should know about this answer, in plain words, most useful first. */
export function tripNotes(result: TripResult, request: Pick<TripRequest, "reservePct">): TripNote[] {
  const notes: TripNote[] = [];
  const said = new Set(result.notes ?? []);
  const hills = result.energy?.hills ? result.energy.hillsPct : undefined;
  if (hills !== undefined && Math.abs(hills) >= 1) {
    notes.push({
      id: "hills",
      text: hills > 0
        ? `Hills on the way take about ${pctText(hills)} more battery. This is already counted.`
        : `The road is mostly downhill, so it takes about ${pctText(-hills)} less battery. This is already counted.`,
    });
  }
  if (said.has("fast_road")) {
    notes.push({
      id: "fast_road",
      text: `Mostly fast highway${result.avgSpeedKmh ? ` (about ${result.avgSpeedKmh} km/h)` : ""}. At speed, the battery drains faster than your dashboard range shows.`,
      action: request.reservePct < 20 ? { label: "Keep 20% spare instead", patch: { reservePct: 20 } } : undefined,
    });
  }
  if (said.has("no_curve")) notes.push({ id: "no_curve", text: "Charging slows down near full, so times above 80% may be longer than shown." });
  if (said.has("ac_rate_unknown")) notes.push({ id: "ac_rate_unknown", text: "Slow-charger times use the charger’s own speed; your car may take longer." });
  return notes;
}

/** The whole trip in Google Maps, through each charging stop in order. */
export function googleMapsTripUrl(result: Pick<TripResult, "from" | "to" | "stops">) {
  const at = (p: { lat: number; lng: number }) => `${p.lat},${p.lng}`;
  const params = new URLSearchParams({ api: "1", origin: at(result.from), destination: at(result.to), travelmode: "driving" });
  if (result.stops.length) params.set("waypoints", result.stops.map(at).join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** The trip check's answer in a few words: a headline, a line under it, a tone and an icon. */
export function tripVerdict(result: TripResult): { title: string; sub: string; tone: "ok" | "stop" | "no"; icon: string } {
  const arrive = [result.arrivePct !== undefined ? `Arrive with about ${pctText(result.arrivePct)}` : null, result.arriveAt ? clockText(result.arriveAt) : null].filter(Boolean).join(" · ");
  if (result.status === "direct") return { title: "Yes, you’ll make it", sub: arrive, tone: "ok", icon: "check_circle" };
  if (result.status === "stops") {
    const n = result.stops.length;
    return { title: `You’ll make it with ${n} charging stop${n === 1 ? "" : "s"}`, sub: arrive, tone: "stop", icon: "ev_charger" };
  }
  return {
    title: "Not on this charge",
    sub: result.stops.length
      ? `Even with ${result.stops.length === 1 ? "a stop" : `${result.stops.length} stops`}, there’s no charger for your plug close enough after that.`
      : `Your battery gets to ${pctText(result.reservePct)} around ${Math.round(result.reserveAtKm ?? 0)} km, with no charger for your plug before it.`,
    tone: "no",
    icon: "warning",
  };
}
