import type { RecordId } from "@/lib/recordId";
import { adminApi } from "@/pages/adminExtended/api/adminExtendedApi";
import type { Arrivals, CoverageData, CoverageSettings } from "../coverage/types";

// Where technicians can reach, and the people we are asking to join. Everything comes from the server.

export const getCoverage = async () => (await adminApi.get<CoverageData>("/coverage/map")).data;
export const refreshCoverage = async () => (await adminApi.post<{ started: boolean }>("/coverage/refresh")).data;
export const getArrivals = async (params: { lat: number; lng: number; ids: string; from: "base" | "live" }) => (await adminApi.get<Arrivals>("/coverage/arrivals", { params })).data;
export const saveCoverageSettings = async (change: Partial<Pick<CoverageSettings, "targetMinutes" | "readyMinutes" | "goalPercent" | "enough" | "usualRadiusKm">>) => (await adminApi.put("/coverage/settings", change)).data;
export const setTechnicianBase = async (id: RecordId, lat: number, lng: number) => (await adminApi.put(`/coverage/technicians/${id}/base`, { lat, lng })).data;

export type ProspectStage = "new" | "called" | "interested" | "sent" | "joined" | "no" | "dnc";
export type ProspectOutcome = "no_answer" | "call_back" | "interested" | "link_sent" | "not_interested" | "do_not_call" | "note";
export type Prospect = {
  id: RecordId; name: string; shop: string | null; phone: string | null; stage: ProspectStage; googlePlaceId: string | null; placeRef: string | null;
  area: string | null; district: string | null; state: string | null; services: string[]; vehicles: string[]; towTrucks: string[]; radiusKm: number | null; goesToCustomer: boolean | null;
  nextCallAt: string | null; source: string; owner: string | null; joinedTechnicianId: RecordId | null; createdAt: string | null; updatedAt: string | null;
  events: { id: RecordId; outcome: string; note: string | null; by: string | null; at: string | null }[];
};
export type ProspectInput = {
  name: string; phone: string; shop?: string; placeRef?: string | null; services?: string[]; vehicles?: string[]; towTrucks?: string[]; radiusKm?: number | null; goesToCustomer?: boolean | null;
  outcome?: ProspectOutcome; note?: string; nextCallAt?: string | null;
};
export const listProspects = async () => (await adminApi.get<{ now: string; rows: Prospect[] }>("/coverage/prospects")).data;
export const getProspect = async (id: RecordId) => (await adminApi.get<Prospect>(`/coverage/prospects/${id}`)).data;
export const addProspect = async (input: ProspectInput) => (await adminApi.post<Prospect>("/coverage/prospects", input)).data;
export const logProspectCall = async (id: RecordId, call: { outcome: ProspectOutcome; note?: string; nextCallAt?: string | null }) => (await adminApi.post<Prospect>(`/coverage/prospects/${id}/calls`, call)).data;
