import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api";
import { nearbyAvailable, type NearbyPoint } from "@/lib/findingTechnician";

type Options = {
  /** Only while a technician is still being found. */
  enabled: boolean;
  /** Where the customer is. */
  location: { lat: number; lng: number } | null;
  serviceType?: string | null;
  vehicleType?: string | null;
  vehicleSubtype?: string | null;
  vehicleBrand?: string | null;
  details?: Record<string, unknown> | string | null;
};

/**
 * Technicians near the customer who are available for this job, for the search map. Asked of the same public list
 * the Map tab uses, for this service and kind of vehicle, and asked again every minute while the search is on screen.
 * Nothing is returned once the search is over, or if the list cannot be loaded.
 */
export function useNearbySearchTechnicians({ enabled, location, serviceType, vehicleType, vehicleSubtype, vehicleBrand, details }: Options): NearbyPoint[] | undefined {
  const lat = location?.lat;
  const lng = location?.lng;
  const searching = enabled && lat != null && lng != null;
  const detailsJson = details ? (typeof details === "string" ? details : JSON.stringify(details)) : "";
  const query = useQuery({
    queryKey: ["finding", "nearby", lat, lng, serviceType ?? "", vehicleType ?? "", vehicleSubtype ?? "", vehicleBrand ?? "", detailsJson],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ lat: String(lat), lng: String(lng) });
      if (serviceType) params.set("service_type", String(serviceType));
      if (vehicleType) params.set("vehicle_type", String(vehicleType));
      if (vehicleSubtype) params.set("vehicle_subtype", vehicleSubtype);
      if (vehicleBrand) params.set("vehicle_brand", vehicleBrand);
      if (detailsJson) params.set("details", detailsJson);
      const res = await apiFetch(`/api/technicians/nearby?${params.toString()}`, { signal });
      if (!res.ok) throw new Error(`Nearby technicians failed (${res.status})`);
      return nearbyAvailable(await res.json());
    },
    enabled: searching,
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: false,
  });
  return searching ? query.data : undefined;
}
