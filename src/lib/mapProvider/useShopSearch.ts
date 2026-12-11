import { useEffect, useState } from 'react';
import { searchMapPlaces, type PlaceSearchResult } from './placeSearch';

/** Where a shop search looks first when no pin is placed yet: Coimbatore, where ResQNow works. */
export const SHOP_SEARCH_CENTRE = { lat: 11.0168, lng: 76.9558 };
/** Shops within this many km of the pin are listed before matches elsewhere in India. */
export const SHOP_SEARCH_NEAR_KM = 50;

/** TomTom's kinds for plain addresses, as opposed to businesses and other named places. */
const ADDRESS_KINDS = new Set(['street', 'point address', 'address range', 'cross street', 'geography']);
export const isBusiness = (place: PlaceSearchResult) => Boolean(place.category) && !ADDRESS_KINDS.has(String(place.category).toLowerCase());

/** "800 m", "4.2 km", "35 km". */
export function formatDistance(metres?: number) {
  if (metres == null || !Number.isFinite(metres)) return '';
  if (metres < 1000) return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
  return `${(metres / 1000).toFixed(metres < 10000 ? 1 : 0)} km`;
}

/** The small grey line under a result: what kind of place, how far, and where. */
export function placeDetail(place: PlaceSearchResult) {
  const kind = isBusiness(place) ? String(place.category).replace(/^./, (letter) => letter.toUpperCase()) : '';
  return [kind, formatDistance(place.distanceMeters), place.address].filter(Boolean).join(' · ');
}

/** Which search answered: Google's results must show "Powered by Google". */
export type ShopSearchSource = 'google' | 'tomtom' | null;
export type ShopSearchState = { results: PlaceSearchResult[]; searching: boolean; failed: boolean; done: boolean; source: ShopSearchSource };

const EMPTY: ShopSearchState = { results: [], searching: false, failed: false, done: false, source: null };

/**
 * Shops and addresses matching what was typed (a shop's name, like "MS Towing", or its address),
 * found the way Google Maps finds them, near `near`. Google is charged per search, so it asks only
 * after a pause in typing and from 3 letters on (the server also remembers recent searches).
 * If Google is not set up or does not answer, TomTom answers instead, so the box always works.
 */
export function useShopSearch(query: string, near: { lat: number; lng: number } | null): ShopSearchState {
  const [state, setState] = useState<ShopSearchState>(EMPTY);
  const typed = query.trim();
  const lat = near?.lat ?? SHOP_SEARCH_CENTRE.lat;
  const lng = near?.lng ?? SHOP_SEARCH_CENTRE.lng;
  useEffect(() => {
    if (typed.length < 3) { setState(EMPTY); return; }
    const request = new AbortController();
    setState((current) => ({ ...current, searching: true }));
    const timer = window.setTimeout(async () => {
      const ask = (provider: 'google' | 'tomtom') =>
        searchMapPlaces(typed, { limit: 6, location: { lat, lng }, nearKm: SHOP_SEARCH_NEAR_KM, provider, signal: request.signal });
      try {
        const results = await ask('google');
        if (!request.signal.aborted) setState({ results, searching: false, failed: false, done: true, source: 'google' });
        return;
      } catch {
        if (request.signal.aborted) return;
      }
      try {
        const results = await ask('tomtom');
        if (!request.signal.aborted) setState({ results, searching: false, failed: false, done: true, source: 'tomtom' });
      } catch {
        if (!request.signal.aborted) setState({ ...EMPTY, failed: true, done: true });
      }
    }, 600);
    return () => { window.clearTimeout(timer); request.abort(); };
  }, [typed, lat, lng]);
  return state;
}
