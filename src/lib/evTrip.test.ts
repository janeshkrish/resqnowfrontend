import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_PREFS,
  TripError,
  acKwFromHours,
  checkEvTrip,
  clockText,
  durationText,
  googleMapsTripUrl,
  loadTripPrefs,
  saveTripPrefs,
  tripNotes,
  tripVerdict,
  vehicleSummary,
  type TripResult,
} from "@/lib/evTrip";

const result = (patch: Partial<TripResult> = {}): TripResult => ({
  status: "direct",
  checkedAt: "2026-12-06T09:00:00.000Z",
  from: { lat: 11.01, lng: 76.95, label: "Home" },
  to: { lat: 12.97, lng: 77.59, label: "Bengaluru" },
  distanceKm: 362,
  driveMinutes: 395,
  trafficDelayMinutes: 0,
  chargeMinutes: 0,
  arriveAt: "2026-12-06T16:28:00.000Z",
  arrivePct: 17.4,
  reservePct: 10,
  chargeToPct: 80,
  vehicle: { batteryKWh: 40, plugs: ["CCS2"], curveUsed: false },
  stops: [],
  route: [[11.01, 76.95], [12.97, 77.59]],
  sources: { route: "TomTom" },
  ...patch,
});
const stop = (id: string, lat: number, lng: number) => ({
  id, name: id, lat, lng, atKm: 100, detourMinutes: 2, plug: { type: "CCS2", current: "DC" as const, kw: 60 }, arrivePct: 20, leavePct: 80, chargeMinutes: 30,
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("EV trip check words", () => {
  it("says durations and times the way people read them", () => {
    expect(durationText(40)).toBe("40 min");
    expect(durationText(60)).toBe("1 h");
    expect(durationText(395)).toBe("6 h 35 min");
    expect(durationText(-3)).toBe("0 min");
    expect(clockText("not a date")).toBe("");
  });

  it("describes the car in one line", () => {
    expect(vehicleSummary({ kind: "car", batteryKWh: 30.2, plugs: ["CCS2", "Type 2"], maxDcKW: 50 })).toBe("30.2 kWh · CCS2 + Type 2 · fast charges at 50 kW");
    expect(vehicleSummary({ kind: "two-wheeler", batteryKWh: 3, plugs: ["Home socket"] })).toBe("3 kWh · Home socket");
  });

  it("gives a plain answer for each kind of trip", () => {
    expect(tripVerdict(result())).toMatchObject({ title: "Yes, you’ll make it", tone: "ok" });
    expect(tripVerdict(result()).sub).toMatch(/^Arrive with about 17% · /);
    expect(tripVerdict(result({ status: "stops", stops: [stop("a", 11.3, 77.7)] })).title).toBe("You’ll make it with 1 charging stop");
    expect(tripVerdict(result({ status: "stops", stops: [stop("a", 11.3, 77.7), stop("b", 12.5, 78.2)] })).title).toBe("You’ll make it with 2 charging stops");
    const short = tripVerdict(result({ status: "unreachable", arrivePct: undefined, arriveAt: undefined, reserveAtKm: 131.4, runsOutAtKm: 148 }));
    expect(short).toMatchObject({ title: "Not on this charge", tone: "no" });
    expect(short.sub).toBe("Your battery gets to 10% around 131 km, with no charger for your plug before it.");
  });
});

describe("EV trip check notes", () => {
  it("works out a two-wheeler's charging speed from how long a full charge takes", () => {
    expect(acKwFromHours(3.7, 5)).toBe(0.74);
    expect(acKwFromHours(4, 8)).toBe(0.5);
  });

  it("says what hills, a fast road and charging limits mean, with a one-tap bigger reserve", () => {
    const notes = tripNotes(result({ energy: { hills: true, hillsPct: 6.4, weightKg: 1655 }, avgSpeedKmh: 72, notes: ["fast_road", "no_curve", "ac_rate_unknown"] }), { reservePct: 10 });
    expect(notes.map((note) => note.id)).toEqual(["hills", "fast_road", "no_curve", "ac_rate_unknown"]);
    expect(notes[0].text).toBe("Hills on the way take about 6% more battery. This is already counted.");
    expect(notes[1].text).toBe("Mostly fast highway (about 72 km/h). At speed, the battery drains faster than your dashboard range shows.");
    expect(notes[1].action).toEqual({ label: "Keep 20% spare instead", patch: { reservePct: 20 } });
    // Already keeping 20%: nothing more to offer.
    expect(tripNotes(result({ notes: ["fast_road"] }), { reservePct: 20 })[0].action).toBeUndefined();
    expect(tripNotes(result({ energy: { hills: true, hillsPct: -3.2 } }), { reservePct: 10 })[0].text).toBe("The road is mostly downhill, so it takes about 3% less battery. This is already counted.");
    // Flat roads and older answers say nothing extra.
    expect(tripNotes(result({ energy: { hills: true, hillsPct: 0.4 } }), { reservePct: 10 })).toEqual([]);
    expect(tripNotes(result(), { reservePct: 10 })).toEqual([]);
  });
});

describe("EV trip check links and storage", () => {
  it("opens the whole trip in Google Maps through each stop in order", () => {
    const url = new URL(googleMapsTripUrl(result({ stops: [stop("a", 11.3, 77.7), stop("b", 12.5, 78.2)] })));
    expect(url.origin + url.pathname).toBe("https://www.google.com/maps/dir/");
    expect(url.searchParams.get("origin")).toBe("11.01,76.95");
    expect(url.searchParams.get("destination")).toBe("12.97,77.59");
    expect(url.searchParams.get("waypoints")).toBe("11.3,77.7|12.5,78.2");
    expect(new URL(googleMapsTripUrl(result())).searchParams.has("waypoints")).toBe(false);
  });

  it("remembers the car and charging choices on the phone, never the battery reading", () => {
    expect(loadTripPrefs()).toEqual(DEFAULT_PREFS);
    saveTripPrefs({ vehicle: { kind: "car", batteryKWh: 30.2, plugs: ["CCS2"] }, reservePct: 15, chargeToPct: 90 });
    expect(loadTripPrefs()).toEqual({ vehicle: { kind: "car", batteryKWh: 30.2, plugs: ["CCS2"] }, reservePct: 15, chargeToPct: 90 });
    expect(localStorage.getItem("resqnow_ev_trip")).not.toMatch(/chargePct|rangeKm/);
    localStorage.setItem("resqnow_ev_trip", "{broken");
    expect(loadTripPrefs()).toEqual(DEFAULT_PREFS);
  });

  it("reports the server's own message when a check fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ error: "There’s no road route to that place.", code: "ev_trip_no_route" }), { status: 422 }));
    const request = { from: { lat: 1, lng: 1 }, to: { lat: 2, lng: 2 }, chargePct: 50, rangeKm: 100, reservePct: 10, chargeToPct: 80, vehicle: { kind: "car" as const, batteryKWh: 30, plugs: ["CCS2"] } };
    await expect(checkEvTrip(request)).rejects.toMatchObject({ message: "There’s no road route to that place.", code: "ev_trip_no_route", status: 422 });
    await expect(checkEvTrip(request)).rejects.toBeInstanceOf(TripError);
  });
});
