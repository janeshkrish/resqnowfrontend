import { useEffect, useMemo, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapLibreMap, Marker as MapLibreMarker } from "maplibre-gl";
import type { FeatureCollection } from "geojson";

import type { RecordId } from "@/lib/recordId";
import { toXY, type AreaView, type CoverageView, type PlacedTechnician } from "./model";
import { NOTHING, areaFrame, borderShapes, cellShapes, circle, circleFrame, frameOf, outlineShapes, radiusShapes, requestShapes, technicianShapes, type Bounds, type Plan } from "./mapData";
import { coverageStyle, pattern } from "./mapStyle";
import type { CoverageData, LatLng } from "./types";

export type MapLayers = { technicians: boolean; radius: boolean; requests: boolean };
type Props = {
  data: CoverageData; view: CoverageView; layers: MapLayers; selected: AreaView | null; technician: PlacedTechnician | null; plan: Plan; pointing: LatLng | null; asking: boolean;
  fitKey: string; onArea: (ref: string) => void; onTechnician: (id: RecordId) => void; onPoint: (point: LatLng) => void; onNothing: () => void;
};
type Engine = typeof import("./mapEngine");
const INDIA: Bounds = [[68, 7], [97, 35.5]];
const GLIDE = 900;

/** The land as hexagons over OpenStreetMap, drawn by the graphics card so zooming and gliding stay smooth. */
export default function CoverageMap(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const map = useRef<MapLibreMap | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [streetsDown, setStreetsDown] = useState(false);
  const framed = useRef(false);
  const tappedAt = useRef(0);

  useEffect(() => {
    let gone = false, own: MapLibreMap | null = null;
    void import("./mapEngine").then((loaded) => {
      if (gone || !box.current) return;
      engine.current = loaded;
      own = new loaded.Map({ container: box.current, style: coverageStyle(), bounds: frameOf(latest.current.data, latest.current.view) ?? INDIA, fitBoundsOptions: { padding: 40 }, minZoom: 3.5, maxZoom: 17.5, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false });
      own.touchZoomRotate.disableRotation();
      own.keyboard.disableRotation();
      own.addControl(new loaded.AttributionControl({ compact: false }), "bottom-right");
      own.addControl(new loaded.ScaleControl({ unit: "metric", maxWidth: 90 }), "bottom-right");
      const set = own;
      map.current = set;
      if (import.meta.env.DEV) Object.assign(box.current, { coverageMap: set });
      set.on("style.load", () => {
        if (gone) return;
        for (const kind of ["stripes", "dots"] as const) { const image = pattern(kind); if (image && !set.hasImage(kind)) set.addImage(kind, image, { pixelRatio: 2 }); }
        setReady(true);
      });
      // A tile or a font that did not come leaves a blank patch, never a broken page: the coverage is drawn without it.
      set.on("error", (event) => { if ((event as { sourceId?: string }).sourceId === "base") setStreetsDown(true); });
      set.on("data", (event) => { const { sourceId, tile } = event as { sourceId?: string; tile?: unknown }; if (sourceId === "base" && tile) setStreetsDown(false); });
      const hit = (at: { x: number; y: number }) => (latest.current.layers.technicians && latest.current.view.filters.mode !== "density" ? set.queryRenderedFeatures([[at.x - 9, at.y - 9], [at.x + 9, at.y + 9]], { layers: ["technicians"] })[0] : undefined);
      set.on("click", (event) => {
        const now = latest.current, point = { lat: event.lngLat.lat, lng: event.lngLat.lng };
        tappedAt.current = Date.now();
        if (now.asking || now.plan) return now.onPoint(point);
        const found = hit(event.point), technician = found && now.view.technicians.find((item) => String(item.technician.id) === found.properties.id);
        if (technician) return now.onTechnician(technician.technician.id);
        const place = placeAt(now.view, point);
        if (place) now.onArea(place);
        else now.onNothing();
      });
      set.on("mousemove", (event) => {
        const now = latest.current;
        set.getCanvas().style.cursor = now.asking || now.plan ? "crosshair" : hit(event.point) || placeAt(now.view, { lat: event.lngLat.lat, lng: event.lngLat.lng }) ? "pointer" : "";
      });
    }).catch(() => { if (!gone) setFailed(true); });
    return () => {
      gone = true;
      own?.remove();
      map.current = null;
    };
  }, []);

  const { data, view, layers, selected, technician, plan, pointing, fitKey } = props;
  const dense = view.filters.mode === "density";
  const put = (name: string, shapes: FeatureCollection) => (map.current?.getSource(name) as GeoJSONSource | undefined)?.setData(shapes);
  const cells = useMemo(() => cellShapes(data, view, plan), [data, view, plan]);
  useEffect(() => { if (ready) put("cells", cells); }, [ready, cells]);
  useEffect(() => { if (ready) put("borders", borderShapes(data)); }, [ready, data]);
  useEffect(() => { if (ready) put("outline", outlineShapes(view, selected)); }, [ready, view, selected]);
  useEffect(() => { if (ready) put("radius", layers.radius ? radiusShapes(view) : NOTHING); }, [ready, view, layers.radius]);
  useEffect(() => { if (ready) put("requests", layers.requests ? requestShapes(view) : NOTHING); }, [ready, view, layers.requests]);
  useEffect(() => {
    if (!ready) return;
    put("technicians", layers.technicians && !dense ? technicianShapes(view, technician) : NOTHING);
    put("heaps", dense ? technicianShapes(view, null) : NOTHING);
  }, [ready, view, technician, layers.technicians, dense]);
  useEffect(() => { if (ready) put("chosen", technician ? { type: "FeatureCollection", features: [circle(technician.point, technician.technician.radiusKm)] } : NOTHING); }, [ready, technician]);
  useEffect(() => { if (ready) put("plan", plan ? { type: "FeatureCollection", features: [circle(plan.point, plan.radiusKm)] } : NOTHING); }, [ready, plan]);

  const spot = plan?.point ?? pointing, spotKey = spot ? `${spot.lat},${spot.lng}` : "";
  const pin = useRef<MapLibreMarker | null>(null);
  useEffect(() => {
    if (!ready || !map.current || !engine.current || !spot) return;
    const element = document.createElement("i");
    element.className = "cv-cross";
    pin.current = new engine.current.Marker({ element }).setLngLat([spot.lng, spot.lat]).addTo(map.current);
    return () => { pin.current?.remove(); pin.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the point is in the key
  }, [ready, spotKey]);

  /** The controls lie over the map and take a different height on every screen: measure them, so none hides what was chosen. */
  const room = () => {
    const own = box.current!, frame = own.getBoundingClientRect();
    const over = (names: string) => [...(own.parentElement?.querySelectorAll(names) ?? [])].map((item) => item.getBoundingClientRect()).filter((item) => item.height > 0);
    const side = frame.width < 560 ? 14 : 28;
    return { top: over(".cv-tl, .cv-t2").reduce((end, item) => Math.max(end, item.bottom - frame.top), 0) + 14, bottom: over(".cv-leg").reduce((end, item) => Math.max(end, frame.bottom - item.top), 0) + 14, left: side, right: side };
  };
  const glide = (bounds: Bounds | null, maxZoom: number, jump = false) => { if (bounds) map.current?.fitBounds(bounds, { padding: room(), maxZoom, duration: jump ? 0 : GLIDE, linear: false }); };

  // Glide to what was chosen, and only when that changes or its land arrives: a refresh of the numbers must not move the map.
  const known = view.grid.cells.length > 0 ? "land" : data.districts.some((district) => district.outline.length) ? "border" : view.technicians.length ? "people" : "";
  useEffect(() => {
    if (!ready || !known) return;
    glide(frameOf(data, view), 13, !framed.current);
    framed.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the filters and what is known decide, not each refresh
  }, [ready, fitKey, known]);

  // Then to a place, a technician or a trial point picked from the list. One tapped on the map is already in sight.
  const target = plan ? `p${plan.point.lat},${plan.point.lng}` : technician ? `t${technician.technician.id}` : selected ? `a${selected.place.ref}` : "";
  const before = useRef("");
  useEffect(() => {
    const left = before.current;
    before.current = target;
    if (!ready || Date.now() - tappedAt.current < 500) return;
    if (!target) { if (left) glide(frameOf(data, view), 13); return; }
    glide(plan ? circleFrame(plan.point, plan.radiusKm) : technician ? circleFrame(technician.point, technician.technician.radiusKm) : selected ? areaFrame(view, selected) : null, 12.5);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new choice moves the map
  }, [ready, target]);

  return (
    <>
      <div ref={box} className="cv-canvas" role="application" aria-label="Map of where technicians can reach. The list beside it has the same information." data-testid="coverage-map" data-ready={ready || undefined} />
      {failed ? <p className="cv-oops" role="status">This browser could not draw the map. The list has the same information.</p> : streetsDown ? <p className="cv-oops" role="status">Streets could not be loaded. Coverage is still shown.</p> : null}
      <div className="cv-zoom">
        <button type="button" aria-label="Zoom in" onClick={() => map.current?.zoomIn({ duration: 350 })}><span className="rq-symbol" aria-hidden="true">add</span></button>
        <button type="button" aria-label="Zoom out" onClick={() => map.current?.zoomOut({ duration: 350 })}><span className="rq-symbol" aria-hidden="true">remove</span></button>
      </div>
    </>
  );
}

/** The place whose land a point is on. */
function placeAt(view: CoverageView, point: LatLng): string | null {
  const { grid } = view, { x, y } = toXY(grid, point);
  let best: string | null = null, min = grid.hexKm;
  for (const cell of grid.cells) {
    if (Math.abs(cell.x - x) > min || Math.abs(cell.y - y) > min) continue;
    const d = Math.hypot(cell.x - x, cell.y - y);
    if (d <= min) { min = d; best = cell.place.ref; }
  }
  return best;
}
