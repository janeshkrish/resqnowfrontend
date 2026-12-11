import { apiFetch, readJsonSafely } from "@/lib/api";

export type GeoPoint = {
  lat: number;
  lng: number;
};

export type LocationSearchResult = GeoPoint & {
  id?: string;
  label: string;
  name?: string;
  address: string;
  provider?: string;
  category?: string | null;
  /** How far the place is from where the search was made near, when the server knows. */
  distanceMeters?: number;
};

export type RouteResponse = {
  distanceKm?: number;
  distance_km?: number;
  durationMinutes?: number;
  estimatedDuration?: number;
  estimated_duration?: number;
  geometry?: { type?: string; coordinates?: [number, number][] };
  polyline?: Array<[number, number]>;
  provider?: string;
  source?: string;
  vehicleMode?: string;
  vehicle_mode?: string;
  error?: string;
};

const toFinitePoint = (lat: unknown, lng: unknown): GeoPoint | null => {
  const parsedLat = Number(lat);
  const parsedLng = Number(lng);
  if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) return null;
  return { lat: parsedLat, lng: parsedLng };
};

const normalizePolyline = (value: unknown): Array<[number, number]> => {
  if (!Array.isArray(value)) return [];
  return value
    .map((point) => {
      if (!Array.isArray(point) || point.length < 2) return null;
      const parsed = toFinitePoint(point[0], point[1]);
      return parsed ? ([parsed.lat, parsed.lng] as [number, number]) : null;
    })
    .filter((point): point is [number, number] => Boolean(point));
};

export function routePolylineFromMetadata(value: unknown): Array<[number, number]> {
  if (!value || typeof value !== "object") return [];
  const metadata = value as { polyline?: unknown; geometry?: { coordinates?: unknown } };
  const polyline = normalizePolyline(metadata.polyline);
  if (polyline.length > 0) return polyline;

  if (Array.isArray(metadata.geometry?.coordinates)) {
    return metadata.geometry.coordinates
      .map((point) => {
        if (!Array.isArray(point) || point.length < 2) return null;
        const parsed = toFinitePoint(point[1], point[0]);
        return parsed ? ([parsed.lat, parsed.lng] as [number, number]) : null;
      })
      .filter((point): point is [number, number] => Boolean(point));
  }

  return [];
}

export async function searchLocations(query: string, limit = 6, options: {provider?: 'photon' | 'tomtom' | 'google';location?: {lat: number; lng: number} | null;nearKm?: number;signal?: AbortSignal} = {}): Promise<LocationSearchResult[]> {
  const normalizedQuery = query.trim();
  if (normalizedQuery.length < 2) return [];

  const near = options.location && Number.isFinite(options.location.lat) && Number.isFinite(options.location.lng)
    ? `&lat=${options.location.lat.toFixed(3)}&lng=${options.location.lng.toFixed(3)}`
    : '';
  const queryString = `q=${encodeURIComponent(normalizedQuery)}&limit=${encodeURIComponent(String(limit))}${options.provider ? `&provider=${options.provider}` : ''}${near}${near && options.nearKm ? `&near=${options.nearKm}` : ''}`;
  const get=(url:string)=>options.signal?apiFetch(url,{signal:options.signal}):apiFetch(url);
  let response = await get(`/api/public/location-search?${queryString}`);
  if (response.status === 404) {
    response = await get(`/api/location-search?${queryString}`);
  }
  const data = await readJsonSafely<{ results?: Array<Partial<LocationSearchResult>>; error?: string }>(response);
  if (!response.ok) {
    throw new Error(data?.error || "Location search failed.");
  }

  return (data?.results || [])
    .map((item): LocationSearchResult | null => {
      const point = toFinitePoint(item.lat, item.lng);
      const address = String(item.address || item.label || item.name || "").trim();
      if (!point || !address) return null;
      return {
        ...point,
        id: item.id ? String(item.id) : `${point.lat},${point.lng}`,
        label: String(item.label || address),
        name: item.name ? String(item.name) : String(item.label || address).split(",")[0],
        address,
        provider: item.provider ? String(item.provider) : undefined,
        category: item.category || null,
        ...(Number.isFinite(item.distanceMeters) ? { distanceMeters: Number(item.distanceMeters) } : {}),
      };
    })
    .filter((item): item is LocationSearchResult => Boolean(item));
}

export async function reverseGeocode(lat: number, lng: number): Promise<LocationSearchResult> {
  const queryString = `lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`;
  let response = await apiFetch(`/api/public/reverse-geocode?${queryString}`);
  if (response.status === 404) {
    response = await apiFetch(`/api/reverse-geocode?${queryString}`);
  }
  const data = await readJsonSafely<any>(response);
  if (!response.ok) {
    throw new Error(data?.error || "Reverse geocoding failed.");
  }

  const normalized = data?.normalized || data;
  const point = toFinitePoint(normalized?.lat ?? data?.lat ?? lat, normalized?.lng ?? data?.lon ?? data?.lng ?? lng) || { lat, lng };
  const address = String(normalized?.address || normalized?.label || data?.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`).trim();
  return {
    ...point,
    id: normalized?.id || `${point.lat},${point.lng}`,
    label: normalized?.label || address,
    name: normalized?.name || address.split(",")[0],
    address,
    provider: normalized?.provider || data?.provider,
  };
}

export async function fetchRoute(
  points: GeoPoint[],
  overview: "full" | "simplified" = "full",
  vehicleMode: "two-wheeler" | "car" | "commercial-tow" = "car",
): Promise<RouteResponse> {
  const validPoints = points
    .map((point) => toFinitePoint(point.lat, point.lng))
    .filter((point): point is GeoPoint => Boolean(point));
  if (validPoints.length < 2) {
    throw new Error("At least two valid route points are required.");
  }

  const encodedPoints = validPoints.map((point) => `${point.lat},${point.lng}`).join(";");
  const queryString = `points=${encodeURIComponent(encodedPoints)}&overview=${encodeURIComponent(overview)}&vehicleMode=${encodeURIComponent(vehicleMode)}`;
  let response = await apiFetch(`/api/public/route?${queryString}`);
  if (response.status === 404) {
    response = await apiFetch(`/api/route?${queryString}`);
  }
  const data = await readJsonSafely<RouteResponse>(response);
  if (!response.ok) {
    throw new Error(data?.error || "Route calculation failed.");
  }
  return data || {};
}
