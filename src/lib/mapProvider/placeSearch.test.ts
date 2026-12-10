import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ backend: vi.fn() }));
vi.mock('@/lib/geo', () => ({ searchLocations: mocks.backend }));
import { searchMapPlaces } from './placeSearch';

describe('place search', () => {
  beforeEach(() => vi.clearAllMocks());
  it('asks our server for TomTom places near the customer and keeps only real points', async () => {
    mocks.backend.mockResolvedValue([
      { id: 'tt-1', label: 'Garage, Coimbatore', name: 'Garage', address: 'Coimbatore', lat: 11.04, lng: 76.99, provider: 'tomtom', category: 'repair facility' },
      { label: 'Nowhere', address: 'Invalid', lat: 999, lng: 77 },
    ]);
    const abort = new AbortController();
    const results = await searchMapPlaces('Garage', { limit: 3, location: { lat: 11, lng: 77 }, signal: abort.signal });
    expect(mocks.backend).toHaveBeenCalledWith('Garage', 3, { provider: 'tomtom', location: { lat: 11, lng: 77 }, signal: abort.signal });
    expect(results).toEqual([{ id: 'tt-1', placeId: 'tt-1', label: 'Garage, Coimbatore', name: 'Garage', address: 'Coimbatore', lat: 11.04, lng: 76.99, provider: 'tomtom', category: 'repair facility' }]);
  });
  it('keeps the number of results between 1 and 8 and works without a location', async () => {
    mocks.backend.mockResolvedValue([]);
    await searchMapPlaces('Garage', { limit: 50 });
    expect(mocks.backend).toHaveBeenCalledWith('Garage', 8, { provider: 'tomtom', location: null, signal: undefined });
    await searchMapPlaces('Garage');
    expect(mocks.backend).toHaveBeenLastCalledWith('Garage', 6, { provider: 'tomtom', location: null, signal: undefined });
  });
});
