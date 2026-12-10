// The map library behind every map, in a file of its own: it is large, so only a page that shows a map fetches it.
// It and its worker are also left out of what the app stores for offline use (globIgnores in vite.config.ts).
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";

setWorkerUrl(workerUrl);

export { AttributionControl, Map, Marker, NavigationControl, ScaleControl } from "maplibre-gl";
