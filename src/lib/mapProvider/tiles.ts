import { apiUrl } from "@/lib/api";

/** TomTom's map pictures through our server, as {z}/{x}/{y} addresses (the key stays on the server). */
export const tomTomTileUrl = () => apiUrl("/api/public/map-tiles/").replace(/\/$/, "") + "/{z}/{x}/{y}.png";

/** The credit TomTom's map pictures need wherever they are shown. */
export const TOMTOM_ATTRIBUTION = "&copy; TomTom";
