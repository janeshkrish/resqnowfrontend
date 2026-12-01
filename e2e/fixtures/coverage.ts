import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { openPortal, portalWorld } from "./adminPortal";

// The coverage back end for browser tests: real place names and the real border of one district (OpenStreetMap,
// ODbL), with a handful of technicians, requests and prospects shaped as services/coverage sends them.

type Place = [ref: string, name: string, kind: string, lat: number, lng: number];
const district = JSON.parse(readFileSync(new URL("./coimbatore.json", import.meta.url), "utf8")) as { ref: string; name: string; state: string; outline: [number, number][][]; places: Place[] };
export const placeNamed = (name: string) => {
  const place = district.places.find((item) => item[1] === name);
  if (!place) throw new Error(`No place called ${name} in coimbatore.json`);
  return place;
};
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const techId = id;

const technician = (n: number, name: string, place: string | null, over: Record<string, unknown> = {}) => {
  const spot = place ? placeNamed(place) : null, point = spot ? { lat: spot[3], lng: spot[4] } : null;
  return {
    id: id(n), name, owner: null, phoneMasked: "+91 98••• ••210", base: point, baseSource: point ? "admin" : "none", live: point, liveAt: new Date().toISOString(),
    state: point ? "Tamil Nadu" : "Not set", district: point ? "Coimbatore" : "Not set", area: place ?? "Not set", placeRef: spot?.[0] ?? null, source: point ? "map" : "none",
    radiusKm: 10, radiusSet: true, services: ["flat-tire", "battery"], can: ["flat-tire|car", "flat-tire|bike", "battery|car"], blocked: [] as string[], trucks: [], now: "free", hidden: false, free: Array(24).fill(0.5), ...over,
  };
};

export function coverageWorld() {
  const annur = placeNamed("Annur")[0], gandhipuram = placeNamed("Gandhipuram")[0];
  return {
    map: {
      generatedAt: new Date().toISOString(),
      settings: { targetMinutes: 25, readyMinutes: 4 as number | null, readySetByAdmin: false, readyMeasured: { minutes: 4 as number | null, jobs: 38, needed: 10 }, goalPercent: 90, enough: 2, defaultRadiusKm: 10, usualRadiusKm: 40, readyMinJobs: 10, placeReachKm: 4, prospectKeepDays: 180 },
      services: ["towing", "flat-tire", "battery", "mechanical", "lockout"],
      districts: [{ ref: district.ref, name: district.name, state: district.state, status: "ready", outline: district.outline }],
      places: district.places.map(([ref, name, kind, lat, lng]) => ({ ref, name, kind, lat, lng, districtRef: district.ref })),
      technicians: [
        technician(1, "Selvam R", "Gandhipuram", { radiusKm: 12, services: ["towing"], can: ["towing|car|flatbed", "towing|bike|flatbed"], trucks: ["flatbed"] }),
        technician(2, "Arun Kumar", "Peelamedu", {}), technician(3, "Ravi N", "Gandhipuram", { now: "job" }), technician(4, "Vijay P", "Vadavalli", { now: "off" }),
        technician(5, "Kumar T", "Pollachi", { now: "off" }), technician(6, "Saravanan T", "Karamadai", { radiusKm: 15, baseSource: "last_seen" }),
        technician(7, "Muthu L", null), technician(8, "Bala S", "Pollachi", { hidden: true }), technician(9, "Dinesh M", "Pollachi", { radiusSet: false }),
      ],
      demand: {
        days: 90, total: 11, placed: 11,
        byPlace: {
          [annur]: [...Array(4).fill({ service: "towing", vehicle: "car", none: true, minutes: null }), { service: "towing", vehicle: "car", none: false, minutes: 48 }],
          [gandhipuram]: [...Array(4).fill({ service: "flat-tire", vehicle: "bike", none: false, minutes: 18 }), { service: "towing", vehicle: "car", none: false, minutes: 33 }, { service: "battery", vehicle: "car", none: false, minutes: null }],
        } as Record<string, unknown[]>,
      },
      travel: { times: {} as Record<string, Record<string, number>>, pace: 110 as number | null, paceByDistrict: {} as Record<string, number>, measured: 120 },
      traffic: { configured: true, providers: ["tomtom"], problems: [] as { provider: string; reason: string; at: string }[], provider: "tomtom" as string | null, measuredAt: new Date(Date.now() - 6 * 60_000).toISOString() as string | null, now: { [district.ref]: 1.2 } as Record<string, number>, nowByPlace: {} as Record<string, number>, byHour: { [district.ref]: Array.from({ length: 24 }, (_, hour) => (hour === 18 ? 1.8 : hour === 3 ? null : 1.1)) } as Record<string, (number | null)[]>, samples: 200 },
      prospects: { [annur]: 2 } as Record<string, number>,
      work: { running: false, importing: false, measuringRoads: false, districts: [{ ref: district.ref, name: district.name, state: district.state, status: "ready", error: null as string | null, importedAt: new Date().toISOString() }] },
    },
    prospects: [
      prospect(101, "Rajkumar S", { shop: "RK Crane Service", stage: "interested", services: ["towing"], towTrucks: ["flatbed"], vehicles: ["car"], radiusKm: 25, goesToCustomer: true, nextCallAt: new Date(Date.now() - 3_600_000).toISOString() }),
      prospect(102, "Mani T", { shop: "Mani Tyres", stage: "called", services: ["flat-tire"], nextCallAt: new Date(Date.now() + 5 * 86_400_000).toISOString() }),
      prospect(103, "Prabhu C", { stage: "joined", area: "Peelamedu", joinedTechnicianId: id(2) }),
      prospect(104, "Do not call", { stage: "dnc", phone: null, shop: null, services: [] }),
      prospect(105, "Sundar EV", { stage: "new", area: null, district: null, state: null, services: ["battery"] }),
    ],
  };
}
function prospect(n: number, name: string, over: Record<string, unknown> = {}) {
  return {
    id: id(n), name, shop: null as string | null, phone: `90000 000${String(n % 100).padStart(2, "0")}` as string | null, stage: "new", googlePlaceId: null, placeRef: placeNamed("Annur")[0], area: "Annur", district: "Coimbatore", state: "Tamil Nadu",
    services: [] as string[], vehicles: [] as string[], towTrucks: [] as string[], radiusKm: null as number | null, goesToCustomer: null as boolean | null, nextCallAt: null as string | null, source: "admin", owner: "ops@resqnow.test", joinedTechnicianId: null as string | null,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), events: [{ id: id(n + 500), outcome: "added", note: "Met at the shop", by: "ops@resqnow.test", at: new Date().toISOString() }], ...over,
  };
}
export type CoverageWorld = ReturnType<typeof coverageWorld>;

const STAGE_OF: Record<string, string> = { no_answer: "called", call_back: "called", interested: "interested", link_sent: "sent", not_interested: "no", do_not_call: "dnc" };

export async function openCoverage(page: Page, path: string, { coverage = coverageWorld(), fail = () => false as boolean | number, also = () => null, streets = true }: { coverage?: CoverageWorld; fail?: (path: string) => boolean | number; also?: (path: string, url: URL) => unknown; streets?: boolean } = {}) {
  // The streets are somebody else's server: a test gets empty ones, unless it is being looked at (COVERAGE_REAL_MAP=1).
  if (streets && !process.env.COVERAGE_REAL_MAP) await page.route(/tiles\.openfreemap\.org/, (route) => {
    const headers = { "access-control-allow-origin": "*" };
    if (new URL(route.request().url()).pathname === "/planet") return route.fulfill({ headers, json: { tilejson: "3.0.0", tiles: ["https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf"], minzoom: 0, maxzoom: 14, attribution: "OpenFreeMap © OpenMapTiles Data from OpenStreetMap" } });
    return route.fulfill({ status: 200, headers, contentType: "application/x-protobuf", body: "" });
  });
  const asked: URL[] = [];
  const world = portalWorld();
  const portal = await openPortal(page, path, {
    world,
    extra: async ({ path: p, url, method, body, reply }) => {
      const other = also(p, url);
      if (other) { await reply(200, other); return true; }
      if (!p.startsWith("/api/admin/coverage")) return false;
      asked.push(url);
      const broken = fail(p);
      if (broken) { await reply(typeof broken === "number" ? broken : 500, { error: "Could not load this. Try again." }); return true; }
      const input = (body ?? {}) as Record<string, unknown>;
      const one = /\/prospects\/([0-9a-f-]{36})(\/calls)?$/.exec(p);
      if (p.endsWith("/map")) await reply(200, coverage.map);
      else if (p.endsWith("/settings")) {
        Object.assign(coverage.map.settings, input, input.readyMinutes != null ? { readySetByAdmin: true } : {});
        await reply(200, coverage.map.settings);
      } else if (p.endsWith("/refresh")) await reply(200, { started: true });
      else if (p.endsWith("/arrivals")) {
        const ids = (url.searchParams.get("ids") || "").split(",").filter(Boolean);
        await reply(200, { at: new Date().toISOString(), readyMinutes: coverage.map.settings.readyMinutes, rows: ids.map((technicianId, i) => ({ technicianId, km: 2 + i, driveMinutes: 7 + i, trafficAware: true, provider: "tomtom" })) });
      } else if (p.endsWith("/base")) {
        const technicianId = p.split("/").at(-2), item = coverage.map.technicians.find((row) => row.id === technicianId)!;
        Object.assign(item, { base: { lat: Number(input.lat), lng: Number(input.lng) }, baseSource: "admin", state: "Tamil Nadu", district: "Coimbatore", area: "Gandhipuram", source: "map" });
        await reply(200, { ok: true });
      } else if (one) {
        const item = coverage.prospects.find((row) => row.id === one[1]);
        if (!item) await reply(404, { error: "Not found." });
        else {
          if (one[2]) {
            const stage = STAGE_OF[String(input.outcome)];
            Object.assign(item, { stage }, input.nextCallAt ? { nextCallAt: input.nextCallAt } : {}, stage === "dnc" ? { name: "Do not call", phone: null, shop: null, services: [], nextCallAt: null } : {});
            item.events = [{ id: id(900 + item.events.length), outcome: String(input.outcome), note: stage === "dnc" ? "" : String(input.note || ""), by: "ops@resqnow.test", at: new Date().toISOString() }, ...item.events];
          }
          await reply(200, item);
        }
      } else if (p.endsWith("/prospects") && method === "POST") {
        const taken = coverage.prospects.find((row) => row.phone?.replace(/\D/g, "") === String(input.phone).replace(/\D/g, ""));
        if (taken) await reply(400, { error: `${taken.name} is already in Prospects with this number.` });
        else {
          const added = prospect(200 + coverage.prospects.length, String(input.name), { phone: String(input.phone), stage: STAGE_OF[String(input.outcome)], services: input.services, towTrucks: input.towTrucks, radiusKm: input.radiusKm, placeRef: input.placeRef });
          coverage.prospects.push(added);
          const ref = String(input.placeRef);
          coverage.map.prospects[ref] = (coverage.map.prospects[ref] || 0) + 1;
          await reply(200, added);
        }
      } else if (p.endsWith("/prospects")) await reply(200, { now: new Date().toISOString(), rows: coverage.prospects });
      else await reply(404, { error: "Not found." });
      return true;
    },
  });
  return { ...portal, coverage, asked };
}
