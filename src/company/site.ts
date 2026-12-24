import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import { fetchPublicStats, fetchServicePrices, formatRupees } from "@/lib/homeApi";
import type { ServiceId } from "@/lib/services";

/** What the website shows about the company comes from the server: the cities from the technicians who are really there,
 * the rest from Settings → Website in the admin portal. Nothing here is written into the pages. */
export type City = { name: string; state: string; services: string[]; vehicles: string[] };
export type SocialName = "instagram" | "linkedin" | "youtube" | "facebook" | "x";
export type SiteInfo = {
  cities: City[];
  citiesKnown: boolean;
  nextCities: string[];
  contact: { email: string; address: string };
  playStoreUrl: string | null;
  social: Partial<Record<SocialName, string>>;
};

const MINUTE = 60_000;

export function useSite() {
  const { data, isPending } = useQuery({
    queryKey: ["company", "site"],
    queryFn: async ({ signal }) => {
      const response = await apiFetch("/api/public/site", { signal });
      if (!response.ok) throw new Error(`Site request failed (${response.status})`);
      return (await response.json()) as SiteInfo;
    },
    staleTime: MINUTE,
    refetchInterval: MINUTE,
  });
  const cities = data?.citiesKnown && Array.isArray(data.cities) ? data.cities : [];
  return {
    loading: isPending,
    cities,
    cityNames: cities.map((city) => city.name),
    nextCities: data?.nextCities ?? [],
    email: data?.contact?.email ?? "",
    address: data?.contact?.address ?? "",
    playStoreUrl: data?.playStoreUrl ?? null,
    social: data?.social ?? {},
    whereToGetIt: data?.playStoreUrl ? "ResQNow is on Google Play, and works in any phone’s browser too." : "ResQNow works in any phone’s browser today, and is launching soon on Google Play.",
  };
}

/** The live numbers, asked for again every minute while the page is open. The server counts them afresh every five. */
export function useStats() {
  return useQuery({ queryKey: ["home", "public-stats"], queryFn: ({ signal }) => fetchPublicStats(signal), staleTime: MINUTE, refetchInterval: MINUTE }).data;
}

export const VEHICLES = [
  { id: "bike", name: "Two-wheeler", picture: "v-bike.webp" },
  { id: "car", name: "Car", picture: "v-car.webp" },
  { id: "commercial", name: "Commercial", picture: "v-truck.webp" },
  { id: "ev", name: "Electric", picture: "v-ev.webp" },
] as const;
export type VehicleId = (typeof VEHICLES)[number]["id"];

/** Today's lowest price for each service, for one kind of vehicle, in words ready for the page. */
export function usePrices(vehicle: VehicleId) {
  const { data, isPending } = useQuery({
    queryKey: ["home", "service-prices", vehicle],
    queryFn: ({ signal }) => fetchServicePrices(vehicle, signal),
    staleTime: 5 * MINUTE,
  });
  const row = (service: ServiceId) => data?.services.find((each) => each.service === service);
  /** Nobody can be sent for this service with this vehicle: no price, and the card is greyed. */
  const missing = (service: ServiceId) => !!data && row(service)?.startingPrice == null;
  /** "₹138", or nothing when there is no price to show. */
  const amount = (service: ServiceId) => { const price = row(service)?.startingPrice; return price == null ? "" : formatRupees(price); };
  const line = (service: ServiceId) => {
    if (!data) return isPending ? "\u00a0" : "Shown before you send";
    if (amount(service)) return `From ${amount(service)}`;
    if (service === "ev-charging" && vehicle !== "ev") return "For EVs";
    return service === "fuel" && vehicle === "ev" ? "Not needed" : "Not offered yet";
  };
  return { row, missing, amount, line };
}

const exact = (value: number) => formatRupees(value, { exact: true });
/** The bill in the example job record: what the lowest priced flat tyre costs today, line by line. */
export function useExampleBill() {
  const price = usePrices("car").row("flat-tire");
  if (price?.startingPrice == null || price.technicianMinimum == null) return { charge: "", fee: "", total: "" };
  return { charge: exact(price.technicianMinimum), fee: exact(price.startingPrice - price.technicianMinimum), total: exact(price.startingPrice) };
}

/** The map of Tamil Nadu spells one city out in full. */
const FULL_NAME: Record<string, string> = { Trichy: "Tiruchirappalli" };
export const onTheMap = (city: string) => FULL_NAME[city] ?? city;
export const shortName = (city: string) => Object.keys(FULL_NAME).find((short) => FULL_NAME[short] === city) ?? city;

/** "Coimbatore", "Coimbatore and Erode", "Coimbatore, Erode and Salem". */
export const listOf = (names: string[], word: "and" | "or" = "and") =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${word} ${names[names.length - 1]}`;
