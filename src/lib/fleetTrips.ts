import { apiFetch, apiUrl, readJsonSafely } from "@/lib/api";

/** Fleet owners send a driver and a truck on a job; the driver works from a link with no login. */

export type FleetPerson = { id: string; name: string; phone: string | null };
export type FleetTruck = { id: string; number: string | null; type: string | null };
export type FleetPoint = { lat: number; lng: number };

export type FleetDriver = FleetPerson & { status: string; vehicle: FleetTruck | null; busyWith: string | null };
export type FleetVehicle = FleetTruck & { status: string; busyWith: string | null };

export type FleetTrip = {
  id: string;
  driver: FleetPerson | null;
  vehicle: FleetTruck | null;
  sentAt: string | null;
  openedAt: string | null;
  lastSeenAt: string | null;
  quiet: boolean;
  location: (FleetPoint & { heading: number | null; recordedAt: string }) | null;
};

export type FleetJob = {
  id: string;
  status: string;
  serviceType: string | null;
  vehicleType: string | null;
  towing: boolean;
  customerName: string;
  address: string | null;
  pickup: FleetPoint | null;
  dropAddress: string | null;
  acceptedAt: string | null;
  paymentStatus: string | null;
  paymentMethod: string | null;
  cashPaymentIntent: unknown;
  canAssign: boolean;
  trip: FleetTrip | null;
};

export type FleetBoard = {
  fleetDispatch: boolean;
  readyUnits: number;
  runningJobs: number;
  freeUnits: number;
  drivers: FleetDriver[];
  vehicles: FleetVehicle[];
  jobs: FleetJob[];
};

export type SentTrip = { link: string; driver: FleetPerson; vehicle: FleetTruck };

export class FleetError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

async function readOrThrow<T>(response: Response, fallback: string): Promise<T> {
  const body = await readJsonSafely<Record<string, unknown>>(response);
  if (!response.ok) {
    throw new FleetError(String(body?.error || fallback), response.status, body?.code ? String(body.code) : undefined);
  }
  return body as T;
}

export async function loadFleetBoard() {
  return readOrThrow<FleetBoard>(await apiFetch("/api/technicians/fleet/board", { technician: true }), "Could not load your trucks.");
}

export async function setFleetMode(enabled: boolean) {
  return readOrThrow<{ fleetDispatch: boolean }>(
    await apiFetch("/api/technicians/fleet/mode", { technician: true, method: "PUT", body: JSON.stringify({ enabled }) }),
    "Could not change this setting.",
  );
}

export async function sendTrip(jobId: string, driverId: string, vehicleId: string) {
  return readOrThrow<SentTrip>(
    await apiFetch(`/api/technicians/fleet/jobs/${encodeURIComponent(jobId)}/trip`, {
      technician: true,
      method: "POST",
      body: JSON.stringify({ driverId, vehicleId }),
    }),
    "Could not send the job.",
  );
}

export async function takeTripBack(jobId: string) {
  return readOrThrow<{ cancelled: boolean }>(
    await apiFetch(`/api/technicians/fleet/jobs/${encodeURIComponent(jobId)}/trip`, { technician: true, method: "DELETE" }),
    "Could not take the job back.",
  );
}

/** Indian mobile numbers as WhatsApp wants them: country code and digits only. */
export function whatsappNumber(phone: string | null | undefined) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  return digits.length >= 11 ? digits : "";
}

/** A WhatsApp chat with the driver, with the link already typed in. */
export function whatsappLink(phone: string | null | undefined, message: string) {
  const number = whatsappNumber(phone);
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

// ---- The driver's side: the link's secret is the only key. ----

export type DriverStep = { step: "start" | "reached" | "loaded" | "tow" | "reachedDrop" | "done" | "payment" | "close"; status: string };

export type DriverTripView = {
  trip: { id: string; expiresAt: string | null };
  job: {
    id: string;
    status: string;
    serviceType: string | null;
    vehicleType: string | null;
    vehicleModel: string | null;
    towing: boolean;
    tracking: boolean;
    nextStep: DriverStep | null;
    paid: boolean;
    cashToCollect: number | null;
  };
  customer: { name: string; phone: string | null };
  pickup: (Partial<FleetPoint> & { address: string | null }) | null;
  drop: (Partial<FleetPoint> & { address: string | null }) | null;
  driver: { name: string };
  vehicle: { number: string | null; type: string | null };
  owner: { name: string | null; phone: string | null };
};

const driverHeaders = (token: string, json = false): HeadersInit => ({
  Authorization: `Bearer ${token}`,
  ...(json ? { "Content-Type": "application/json" } : {}),
});

/** The address the driver's phone sends its location to. The app's background service uses it too. */
export const driverLocationUrl = () => apiUrl("/api/public/fleet-trips/location");

export async function loadDriverTrip(token: string) {
  const response = await fetch(apiUrl("/api/public/fleet-trips/current"), { headers: driverHeaders(token), cache: "no-store" });
  return readOrThrow<DriverTripView>(response, "Could not load the job.");
}

export async function sendDriverStep(token: string, status: string) {
  const response = await fetch(apiUrl("/api/public/fleet-trips/step"), {
    method: "POST",
    headers: driverHeaders(token, true),
    body: JSON.stringify({ status }),
  });
  return readOrThrow<DriverTripView>(response, "Could not save this step.");
}

export type DriverPoint = { lat: number; lng: number; accuracy: number | null; speed: number | null; heading: number | null; recordedAt: string; sequenceId: number };

/** Sends one point. Returns the HTTP status so the page can stop on a link that is over. */
export async function sendDriverPoint(token: string, point: DriverPoint) {
  const response = await fetch(driverLocationUrl(), {
    method: "POST",
    headers: driverHeaders(token, true),
    body: JSON.stringify({ version: 1, ...point }),
    keepalive: true,
  });
  return response.status;
}

/** Google Maps directions to a place, which opens the Maps app on a phone. */
export function directionsLink(place: Partial<FleetPoint> & { address?: string | null } | null) {
  if (!place) return null;
  if (Number.isFinite(place.lat) && Number.isFinite(place.lng)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}&travelmode=driving`;
  }
  return place.address ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place.address)}&travelmode=driving` : null;
}

/** The trip pass from a /d/<token> address, or null. */
export function tripTokenFromPath(pathname: string) {
  const match = /^\/d\/([A-Za-z0-9_-]{32})\/?$/.exec(pathname);
  return match ? match[1] : null;
}
