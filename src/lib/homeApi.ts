import { apiFetch } from "@/lib/api";

export type ServicePrice = {
  service: string;
  startingPrice: number | null;
  /** The lowest technician charge, before the platform fee; and what technicians charge on average. */
  technicianMinimum?: number | null;
  average?: number | null;
  technicians: number;
};

export type ServicePricesResponse = {
  vehicle: string;
  currency: string;
  services: ServicePrice[];
};

export type FuelType = "petrol" | "diesel" | "cng" | "ev";

export type FuelPrice = {
  fuel: FuelType;
  label: string;
  price: number;
  unit: string;
  change: number | null;
  effectiveDate: string;
};

export type FuelPricesResponse = {
  available: boolean;
  location?: { area: string; state: string; scope: string };
  asOf?: string;
  stale?: boolean;
  prices?: FuelPrice[];
};

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await apiFetch(path, { signal });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return (await response.json()) as T;
}

export type PublicStats = {
  users: number;
  technicians: number;
  incidents: number;
  completedServices: number;
  generatedAt: string;
};

/** The live numbers of the service: approved technicians, requests and finished jobs. */
export async function fetchPublicStats(signal?: AbortSignal): Promise<PublicStats> {
  const response = await apiFetch("/api/public/stats", { cache: "no-store", signal });
  if (!response.ok) throw new Error(`Stats request failed (${response.status})`);
  const data = await response.json();
  const count = (value: unknown) => Math.max(0, Math.trunc(Number(value) || 0));
  return {
    users: count(data.users),
    technicians: count(data.technicians),
    incidents: count(data.incidents ?? data.completedServices),
    completedServices: count(data.completedServices ?? data.incidents),
    generatedAt: String(data.generatedAt || ""),
  };
}

/** "Starts from" price per service, from approved technicians' rates (fees included). An answer without a list of prices counts as no answer. */
export async function fetchServicePrices(vehicle: string, signal?: AbortSignal) {
  const answer = await getJson<ServicePricesResponse>(`/api/public/service-prices?vehicle=${encodeURIComponent(vehicle)}`, signal);
  if (!Array.isArray(answer?.services)) throw new Error("The price list was not complete");
  return answer;
}

/** Today's fuel prices for the customer's area. */
export function fetchFuelPrices(coords: { lat: number; lng: number }, signal?: AbortSignal) {
  const lat = coords.lat.toFixed(4);
  const lng = coords.lng.toFixed(4);
  return getJson<FuelPricesResponse>(`/api/public/fuel-prices?lat=${lat}&lng=${lng}`, signal);
}

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const rupeesExact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatRupees(value: number, { exact = false } = {}) {
  return (exact ? rupeesExact : rupees).format(value);
}
