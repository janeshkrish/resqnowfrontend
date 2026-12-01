import type { RecordId } from "@/lib/recordId";

export type LatLng = { lat: number; lng: number };
export type CoveragePlace = LatLng & { ref: string; name: string; kind: string; districtRef: string };
export type CoverageDistrict = { ref: string; name: string; state: string; status: string; outline: [number, number][][] };
export type CoverageTechnician = {
  id: RecordId; name: string; owner: string | null; phoneMasked: string | null;
  base: LatLng | null; baseSource: "admin" | "signup" | "last_seen" | "none"; live: LatLng | null; liveAt: string | null;
  state: string; district: string; area: string; placeRef: string | null; source: "map" | "typed" | "none";
  radiusKm: number; radiusSet: boolean; services: string[]; can: string[]; trucks: string[];
  /** Why dispatch would offer them nothing, in its own words; empty when it would. */
  blocked: string[];
  now: "free" | "duty" | "job" | "off"; hidden: boolean; free: number[];
};
export type DemandRow = { service: string; vehicle: string | null; none: boolean; minutes: number | null };
export type CoverageSettings = {
  targetMinutes: number; readyMinutes: number | null; readySetByAdmin: boolean; readyMeasured: { minutes: number | null; jobs: number; needed: number };
  goalPercent: number; enough: number; defaultRadiusKm: number; usualRadiusKm: number; readyMinJobs: number; placeReachKm: number; prospectKeepDays: number;
};
export type CoverageData = {
  generatedAt: string; settings: CoverageSettings; services: string[]; districts: CoverageDistrict[]; places: CoveragePlace[]; technicians: CoverageTechnician[];
  demand: { days: number; total: number; placed: number; byPlace: Record<string, DemandRow[]> };
  travel: { times: Record<string, Record<string, number>>; pace: number | null; paceByDistrict: Record<string, number>; measured: number };
  traffic: {
    configured: boolean; providers: string[]; problems: { provider: string; reason: "refused" | "quota" | "silent"; at: string }[]; provider: string | null; measuredAt: string | null; now: Record<string, number>; nowByPlace: Record<string, number>; byHour: Record<string, (number | null)[]>; samples: number;
  };
  prospects: Record<string, number>;
  work: { running: boolean; importing: boolean; measuringRoads: boolean; districts: { ref: string; name: string; state: string; status: string; error: string | null; importedAt: string | null }[] };
};
export type ArrivalRow = { technicianId: RecordId; km: number; driveMinutes: number | null; trafficAware: boolean; provider: string | null };
export type Arrivals = { at: string; readyMinutes: number | null; rows: ArrivalRow[] };

export type CoverageMode = "cover" | "time" | "density";
/** all: planning, everyone from their shop. duty and free: right now, from where they are. */
export type CoverageWho = "all" | "duty" | "free";
export type CoverageStatus = "none" | "slow" | "few" | "ok";
export type CoverageFilters = { mode: CoverageMode; who: CoverageWho; service: string; truck: string; vehicle: string; state: string; district: string; area: string; hour: number | null };
