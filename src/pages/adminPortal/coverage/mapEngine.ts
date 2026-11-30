// The map library, in a file of its own: it is large, and only an admin who opens the coverage map needs it.
// It and its worker are also left out of what the app stores for offline use (globIgnores in vite.config.ts).
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";

setWorkerUrl(workerUrl);

export { AttributionControl, Map, Marker, ScaleControl } from "maplibre-gl";
