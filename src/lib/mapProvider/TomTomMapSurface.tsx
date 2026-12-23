import { useCallback, useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapLibreMap, MapLibreEvent, Marker as MapLibreMarker, StyleSpecification } from "maplibre-gl";

import { Button } from "@/components/ui/button";
import { logLiveTrackingDiagnostic } from "@/lib/liveTrackingDiagnostics";
import { cn } from "@/lib/utils";
import { tomTomTileUrl } from "./tiles";
import type { MapCircleSpec, MapMarkerSpec, MapPoint, MapSurfaceProps } from "./types";

/**
 * Every map in the website and the Android app, on TomTom's map. The pictures come through our
 * server (/api/public/map-tiles), so the TomTom key never reaches a browser or phone.
 */
export type TomTomMapSurfaceProps = MapSurfaceProps;

// The same map library the admin coverage map loads, in one shared file the app doesn't store for offline use.
type Engine = typeof import("@/pages/adminPortal/coverage/mapEngine");
const loadEngine = () => import("@/pages/adminPortal/coverage/mapEngine");

export { tomTomTileUrl };

// When this many pictures fail before any arrives, the map is off (no key, refused, offline).
const FAILED_TILES_BEFORE_GIVING_UP = 4;
const NO_CIRCLES = { type: "FeatureCollection" as const, features: [] };

export function tomTomStyle(tiles: string): StyleSpecification {
  return {
    version: 8,
    sources: {
      tomtom: { type: "raster", tiles: [tiles], tileSize: 256, maxzoom: 20, attribution: "© TomTom" },
      circles: { type: "geojson", data: NO_CIRCLES },
      lines: { type: "geojson", data: NO_CIRCLES },
    },
    layers: [
      { id: "ground", type: "background", paint: { "background-color": "#EEF0F3" } },
      { id: "tomtom", type: "raster", source: "tomtom" },
      { id: "circles", type: "fill", source: "circles", paint: { "fill-color": ["get", "color"], "fill-opacity": ["get", "opacity"] } },
      { id: "lines", type: "line", source: "lines", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": ["get", "width"], "line-opacity": ["get", "opacity"] } },
    ],
  };
}

/** A circle on the ground, as a shape the map can fill: its size stays true in metres at every zoom. */
export function circleShape(circle: MapCircleSpec, steps = 48) {
  const { lat, lng } = circle.center;
  const dLat = circle.radiusMeters / 111_320;
  const dLng = circle.radiusMeters / (111_320 * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
  const ring = Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / steps) * 2 * Math.PI;
    return [lng + dLng * Math.cos(angle), lat + dLat * Math.sin(angle)];
  });
  return {
    type: "Feature" as const,
    properties: { id: circle.id, color: circle.fillColor, opacity: circle.fillOpacity },
    geometry: { type: "Polygon" as const, coordinates: [ring] },
  };
}

// Quiet and even: starts and settles gently, with no overshoot.
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const prefersStill = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

type Placed = { marker: MapLibreMarker; element: HTMLDivElement; html: MapMarkerSpec["html"]; spec: MapMarkerSpec; dragging: boolean };

function sizeElement(element: HTMLDivElement, spec: MapMarkerSpec) {
  if (spec.width) element.style.width = `${spec.width}px`;
  if (spec.height) element.style.height = `${spec.height}px`;
  element.style.zIndex = String(spec.zIndex ?? 100);
  // Pins that point the way a vehicle is going turn with this.
  if (spec.heading != null && Number.isFinite(spec.heading)) element.style.setProperty("--tracking-heading", `${spec.heading}deg`);
}

// Only moves a person makes count as touching the map; the camera moving by itself does not.
const byPerson = (event: MapLibreEvent) => Boolean((event as { originalEvent?: unknown }).originalEvent);

function fillElement(element: HTMLDivElement, html: MapMarkerSpec["html"]) {
  if (typeof html === "string") element.innerHTML = html;
  else element.replaceChildren(html);
}

export function TomTomMapSurface({
  ariaLabel, markers, polylines, circles, camera, className, onMapClick, onUnavailable, onInteract, zoomControls = false,
  cameraDiagnostics, fallbackDescription = "Live job details will continue updating.",
}: TomTomMapSurfaceProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const placed = useRef(new Map<string, Placed>());
  const appliedCamera = useRef<number | null>(null);
  const clickRef = useRef(onMapClick);
  clickRef.current = onMapClick;
  const interactRef = useRef(onInteract);
  interactRef.current = onInteract;
  const diagnosticsRef = useRef(cameraDiagnostics);
  diagnosticsRef.current = cameraDiagnostics;
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { if (failed) onUnavailable?.(); }, [failed, onUnavailable]);

  // The map itself: made once per attempt, removed when the radar closes.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let gone = false;
    let tilesSeen = 0;
    let tilesFailed = 0;
    void loadEngine().then((engine) => {
      if (gone) return;
      engineRef.current = engine;
      let map: MapLibreMap;
      try {
        map = new engine.Map({
          container,
          style: tomTomStyle(tomTomTileUrl()),
          center: [76.9558, 11.0168],
          zoom: 12,
          attributionControl: false,
          dragRotate: false,
          // Sharp enough on every phone without drawing three times the pixels on the sharpest ones.
          pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
          pitchWithRotate: false,
          touchPitch: false,
        });
      } catch {
        // No WebGL on this phone or browser.
        setFailed(true);
        return;
      }
      map.touchZoomRotate.disableRotation();
      map.addControl(new engine.AttributionControl({ compact: true }), "bottom-left");
      if (zoomControls) map.addControl(new engine.NavigationControl({ showCompass: false }), "top-right");
      map.on("load", () => { if (!gone) setLoaded(true); });
      map.on("click", (event) => {
        interactRef.current?.();
        clickRef.current?.({ lat: event.lngLat.lat, lng: event.lngLat.lng });
      });
      const touched = () => interactRef.current?.();
      map.on("mousedown", touched);
      map.on("touchstart", touched);
      map.on("dragstart", (event) => { if (byPerson(event)) touched(); });
      map.on("zoomstart", (event) => { if (byPerson(event)) touched(); });
      map.on("sourcedata", (event) => {
        if (event.sourceId === "tomtom" && event.tile) tilesSeen += 1;
      });
      map.on("error", (event) => {
        const fromTiles = (event as { sourceId?: string }).sourceId === "tomtom" || /map-tiles/.test(String((event.error as { url?: string } | undefined)?.url ?? ""));
        if (!fromTiles) return;
        tilesFailed += 1;
        if (!tilesSeen && tilesFailed >= FAILED_TILES_BEFORE_GIVING_UP && !gone) setFailed(true);
      });
      // A small map (the home card's strip) asks for only a picture or two: once it has settled
      // with every one of them failed, it is just as surely off.
      map.on("idle", () => { if (!tilesSeen && tilesFailed > 0 && !gone) setFailed(true); });
      mapRef.current = map;
    }).catch(() => { if (!gone) setFailed(true); });
    const markersNow = placed.current;
    return () => {
      gone = true;
      markersNow.forEach(({ marker }) => marker.remove());
      markersNow.clear();
      mapRef.current?.remove();
      mapRef.current = null;
      appliedCamera.current = null;
      setLoaded(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the + and − buttons are set when the map is made.
  }, [attempt]);

  // Pins: added, moved, redrawn or taken away as the radar's list changes.
  useEffect(() => {
    const map = mapRef.current;
    const engine = engineRef.current;
    if (!map || !engine || !loaded) return;
    const wanted = new Set(markers.map((spec) => spec.id));
    placed.current.forEach((entry, id) => {
      if (!wanted.has(id)) { entry.marker.remove(); placed.current.delete(id); }
    });
    for (const spec of markers) {
      const lngLat: [number, number] = [spec.position.lng, spec.position.lat];
      const existing = placed.current.get(spec.id);
      if (existing && existing.spec.anchor === spec.anchor) {
        // A pin being dragged stays under the finger until it is let go.
        if (!existing.dragging) existing.marker.setLngLat(lngLat);
        if (existing.html !== spec.html) { fillElement(existing.element, spec.html); existing.html = spec.html; }
        sizeElement(existing.element, spec);
        existing.marker.setDraggable(Boolean(spec.draggable));
        existing.marker.setOffset(spec.offset ?? [0, 0]);
        existing.spec = spec;
        continue;
      }
      existing?.marker.remove();
      const element = document.createElement("div");
      element.className = "rq-tt-marker";
      fillElement(element, spec.html);
      sizeElement(element, spec);
      const marker = new engine.Marker({
        element,
        anchor: spec.anchor === "bottom" ? "bottom" : "center",
        draggable: Boolean(spec.draggable),
        offset: spec.offset ?? [0, 0],
      }).setLngLat(lngLat).addTo(map);
      const entry: Placed = { element, html: spec.html, spec, marker, dragging: false };
      // The current spec's handlers, so a pin keeps working after the list changes.
      element.addEventListener("click", () => placed.current.get(spec.id)?.spec.onClick?.());
      marker.on("dragstart", () => { entry.dragging = true; });
      marker.on("dragend", () => {
        entry.dragging = false;
        const at = marker.getLngLat();
        placed.current.get(spec.id)?.spec.onDragEnd?.({ lat: at.lat, lng: at.lng });
      });
      placed.current.set(spec.id, entry);
    }
  }, [markers, loaded]);

  // Circles around the customer, and any route lines.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    (map.getSource("circles") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: circles.map((circle) => circleShape(circle)) });
    (map.getSource("lines") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: polylines.map((line) => ({
        type: "Feature" as const,
        properties: { id: line.id, color: line.color, width: line.width, opacity: line.opacity },
        geometry: { type: "LineString" as const, coordinates: line.points.map((p: MapPoint) => [p.lng, p.lat]) },
      })),
    });
  }, [circles, polylines, loaded]);

  // The camera: moved only when the radar asks for a new view (a new revision).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded || !camera || appliedCamera.current === camera.revision) return;
    const first = appliedCamera.current === null;
    appliedCamera.current = camera.revision;
    const still = first || prefersStill();
    const trace = (method: string, reason: string, center: MapPoint, zoom: number, duration: number | null) =>
      logLiveTrackingDiagnostic("[RT-MAP-CAMERA-CALL]", "camera_call", {
        method, reason, centerLat: center.lat, centerLng: center.lng, zoom, duration,
        autoFrame: diagnosticsRef.current?.autoFrame ?? null, mapMode: diagnosticsRef.current?.mapMode ?? null,
      });
    if (camera.mode === "follow") {
      const duration = still ? 0 : 600;
      trace("easeTo", "follow", camera.center, camera.zoom, duration);
      map.easeTo({ center: [camera.center.lng, camera.center.lat], zoom: camera.zoom, bearing: camera.bearing ?? 0, pitch: camera.pitch ?? 0, duration, easing: easeInOut });
      return;
    }
    const points = camera.points;
    if (!points.length) return;
    const width = map.getContainer().clientWidth;
    const height = map.getContainer().clientHeight;
    // Padding larger than the map leaves no room to draw in; keep a little.
    const room = (a: number, b: number, size: number) => (a + b > size - 40 ? Math.max(0, (size - 40) / (a + b)) : 1);
    const sideScale = room(camera.padding.left, camera.padding.right, width);
    const topScale = room(camera.padding.top, camera.padding.bottom, height);
    const padding = {
      top: camera.padding.top * topScale, bottom: camera.padding.bottom * topScale,
      left: camera.padding.left * sideScale, right: camera.padding.right * sideScale,
    };
    if (points.length === 1) {
      trace(still ? "jumpTo" : "flyTo", "fit_single_point", points[0], camera.maxZoom, still ? 0 : null);
      const target = { center: [points[0].lng, points[0].lat] as [number, number], zoom: camera.maxZoom, padding };
      // A flight: out a little and back in when the place is further away, straight in when it is close.
      if (still) map.easeTo({ ...target, duration: 0 });
      else map.flyTo({ ...target, speed: 1.2, curve: 1.42, maxDuration: 1600, essential: true });
      return;
    }
    const lngs = points.map((p) => p.lng);
    const lats = points.map((p) => p.lat);
    trace("fitBounds", "fit_points", { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 }, camera.maxZoom, still ? 0 : 900);
    // absolutePadding: this padding replaces what the last move left behind instead of adding to it;
    // added together they can leave no room, and the map then refuses to move at all.
    map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding, absolutePadding: true, maxZoom: camera.maxZoom, duration: still ? 0 : 900, easing: easeInOut });
  }, [camera, loaded]);

  const retry = useCallback(() => { setFailed(false); setAttempt((n) => n + 1); }, []);

  if (failed) {
    return (
      <div role="status" className={cn("flex h-full min-h-[240px] flex-col items-center justify-center bg-slate-100 p-6 text-center", className)}>
        <p className="font-bold text-slate-900">Map is temporarily unavailable</p>
        <p className="mt-1 text-sm text-slate-500">{fallbackDescription}</p>
        <Button className="mt-4" type="button" variant="outline" onClick={retry}>Retry map</Button>
      </div>
    );
  }

  return (
    // "isolate" keeps the pins' stacking order inside the map: a pin must never cover a button or panel laid over it.
    <div className={cn("relative isolate h-full min-h-[240px] w-full bg-slate-100", className)}>
      {/* Inline, because the map library's own stylesheet sets its box to position: relative, which would collapse it. */}
      <div ref={containerRef} role="application" aria-label={ariaLabel} data-map-provider="tomtom" data-lines={loaded ? polylines.length : 0} style={{ position: "absolute", inset: 0 }} />
      {!loaded && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-slate-100 text-sm font-semibold text-slate-500">
          Loading live map…
        </div>
      )}
    </div>
  );
}
