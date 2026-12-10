import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ platform: 'web', tomtom: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => state.platform } }));
vi.mock('./TomTomMapSurface', () => ({ TomTomMapSurface: (props: unknown) => { state.tomtom(props); return <div>TomTom map</div>; } }));
import { PlatformMapSurface } from './PlatformMapSurface';

describe('one map for the website and the app', () => {
  beforeEach(() => { vi.clearAllMocks(); state.platform = 'web'; });
  const props = { ariaLabel: 'Map', markers: [], circles: [], polylines: [] };
  it.each(['web', 'android', 'ios'])('draws the TomTom map on %s with the props it was given', (platform) => {
    state.platform = platform;
    render(<PlatformMapSurface {...props} />);
    expect(screen.getByText('TomTom map')).toBeInTheDocument();
    expect(state.tomtom).toHaveBeenCalledWith(props);
  });
});
