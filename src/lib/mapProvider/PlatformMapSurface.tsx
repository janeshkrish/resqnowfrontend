import { TomTomMapSurface } from './TomTomMapSurface';
import type { MapSurfaceProps } from './types';

/** The one map the website and the Android app use: TomTom's, drawn in the page. */
export function PlatformMapSurface(props: MapSurfaceProps) {
  return <TomTomMapSurface {...props} />;
}
