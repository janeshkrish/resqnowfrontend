import { searchLocations } from '@/lib/geo';

/** A place the search box can offer, from TomTom (or Google, for shop search) through our server. */
export type PlaceSearchResult = {
  id: string;
  placeId: string;
  label: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  provider: string;
  category: string | null;
  /** Metres from the point the search was made near, when the server knows. */
  distanceMeters?: number;
};

const real = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

/** Places matching what was typed, nearest to `location` first; the same on the website and in the app. */
export async function searchMapPlaces(
  query: string,
  options: { limit?: number; location?: { lat: number; lng: number } | null; nearKm?: number; provider?: 'tomtom' | 'google'; signal?: AbortSignal } = {},
): Promise<PlaceSearchResult[]> {
  const limit = Math.min(8, Math.max(1, options.limit ?? 6));
  const results = await searchLocations(query, limit, { provider: options.provider ?? 'tomtom', location: options.location ?? null, nearKm: options.nearKm, signal: options.signal });
  return results
    .filter((place) => real(place.lat, place.lng))
    .map((place) => ({
      id: place.id ?? `${place.lat},${place.lng}`,
      placeId: place.id ?? '',
      label: place.label,
      name: place.name ?? place.label,
      address: place.address,
      lat: place.lat,
      lng: place.lng,
      provider: place.provider ?? options.provider ?? 'tomtom',
      category: place.category ?? null,
      ...(place.distanceMeters != null ? { distanceMeters: place.distanceMeters } : {}),
    }));
}
