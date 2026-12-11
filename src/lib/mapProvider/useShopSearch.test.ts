import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const searchLocations = vi.fn();
vi.mock('@/lib/geo', () => ({ searchLocations: (...args: unknown[]) => searchLocations(...args) }));

import { formatDistance, isBusiness, placeDetail, SHOP_SEARCH_CENTRE, useShopSearch } from './useShopSearch';
import type { PlaceSearchResult } from './placeSearch';

const shop: PlaceSearchResult = {
  id: 'IN/POI/901', placeId: 'IN/POI/901', label: 'MS Towing, Trichy Road, Singanallur, Coimbatore', name: 'MS Towing',
  address: 'Trichy Road, Singanallur, Coimbatore', lat: 10.999, lng: 77.021, provider: 'tomtom', category: 'repair facility', distanceMeters: 4214,
};
const street: PlaceSearchResult = { ...shop, id: 's1', placeId: 's1', name: 'Trichy Road', category: 'Street', distanceMeters: undefined };

describe('shop search wording', () => {
  it('says distances the way people say them', () => {
    expect(formatDistance(4214)).toBe('4.2 km');
    expect(formatDistance(34800)).toBe('35 km');
    expect(formatDistance(812)).toBe('810 m');
    expect(formatDistance(3)).toBe('10 m');
    expect(formatDistance(undefined)).toBe('');
  });
  it('tells a business from a plain address', () => {
    expect(isBusiness(shop)).toBe(true);
    expect(isBusiness(street)).toBe(false);
    expect(isBusiness({ ...shop, category: null })).toBe(false);
  });
  it('shows what kind of place, how far, and where', () => {
    expect(placeDetail(shop)).toBe('Repair facility · 4.2 km · Trichy Road, Singanallur, Coimbatore');
    expect(placeDetail(street)).toBe('Trichy Road, Singanallur, Coimbatore');
  });
});

describe('useShopSearch', () => {
  beforeEach(() => { vi.useFakeTimers(); searchLocations.mockReset(); });
  afterEach(() => vi.useRealTimers());
  const google = { ...shop, provider: 'google', category: 'Towing service' };

  it('asks Google first, near Coimbatore until a pin is placed, once typing pauses', async () => {
    searchLocations.mockResolvedValue([google]);
    const { result } = renderHook(({ q }) => useShopSearch(q, null), { initialProps: { q: 'ms towing' } });
    expect(result.current.searching).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(searchLocations).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(searchLocations).toHaveBeenCalledTimes(1);
    expect(searchLocations).toHaveBeenCalledWith('ms towing', 6, expect.objectContaining({ provider: 'google', location: SHOP_SEARCH_CENTRE, nearKm: 50 }));
    expect(result.current).toMatchObject({ source: 'google', done: true, failed: false });
    expect(result.current.results.map((place) => place.name)).toEqual(['MS Towing']);
  });

  it('falls back to TomTom when Google is not set up or does not answer', async () => {
    searchLocations.mockImplementation(async (_q: string, _limit: number, options: { provider: string }) => {
      if (options.provider === 'google') throw new Error('Google place search is not configured.');
      return [shop];
    });
    const { result } = renderHook(() => useShopSearch('ms towing', null));
    await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    expect(searchLocations.mock.calls.map((call) => call[2].provider)).toEqual(['google', 'tomtom']);
    expect(result.current).toMatchObject({ source: 'tomtom', done: true, failed: false });
    expect(result.current.results[0].distanceMeters).toBe(4214);
  });

  it('searches near the pin once there is one, and only once typing pauses', async () => {
    searchLocations.mockResolvedValue([]);
    const { rerender } = renderHook(({ q }) => useShopSearch(q, { lat: 13.08, lng: 80.27 }), { initialProps: { q: 'ms t' } });
    rerender({ q: 'ms to' });
    rerender({ q: 'ms towing' });
    await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    expect(searchLocations).toHaveBeenCalledTimes(1);
    expect(searchLocations).toHaveBeenCalledWith('ms towing', 6, expect.objectContaining({ location: { lat: 13.08, lng: 80.27 } }));
  });

  it('asks nothing for fewer than 3 letters, and says when both searches fail', async () => {
    searchLocations.mockRejectedValue(new Error('down'));
    const { result, rerender } = renderHook(({ q }) => useShopSearch(q, null), { initialProps: { q: 'ms' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    expect(searchLocations).not.toHaveBeenCalled();
    rerender({ q: 'ms towing' });
    await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    expect(searchLocations).toHaveBeenCalledTimes(2);
    expect(result.current).toMatchObject({ results: [], failed: true, done: true, searching: false, source: null });
  });
});
