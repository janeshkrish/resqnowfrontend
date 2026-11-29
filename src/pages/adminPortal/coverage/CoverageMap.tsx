import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import type { RecordId } from "@/lib/recordId";
import { gainOf, toLatLng, toXY, type AreaView, type Cell, type CoverageView, type PlacedTechnician } from "./model";
import { DENSITY_STEPS } from "./names";
import type { CoverageData, CoverageStatus, LatLng } from "./types";

const COLORS: Record<CoverageStatus, string> = { none: "#B01F2A", slow: "#E9A093", few: "#F0A93B", ok: "#5F83BD" };
const ALPHA: Record<CoverageStatus, number> = { none: 0.4, slow: 0.55, few: 0.5, ok: 0.45 };
const INK = "#283048";
const TILES = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

export type MapLayers = { technicians: boolean; radius: boolean; requests: boolean };
type Props = {
  data: CoverageData; view: CoverageView; layers: MapLayers; selected: AreaView | null; technician: PlacedTechnician | null; plan: { point: LatLng; radiusKm: number } | null; pointing: LatLng | null; asking: boolean;
  fitKey: string; onArea: (ref: string) => void; onTechnician: (id: RecordId) => void; onPoint: (point: LatLng) => void; onNothing: () => void;
};

/** The land as hexagons over OpenStreetMap. Drawn on one canvas, so thousands of them stay quick. */
export default function CoverageMap(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const frame = useRef(0);

  const draw = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => { if (map.current && canvas.current) paint(map.current, canvas.current, latest.current); });
  };

  useEffect(() => {
    if (!box.current) return;
    const leaflet = L.map(box.current, { zoomControl: false, attributionControl: true, minZoom: 5, maxZoom: 17, zoomSnap: 0.25, zoomDelta: 0.75, fadeAnimation: false, zoomAnimation: false, markerZoomAnimation: false, center: [11, 77], zoom: 9 });
    leaflet.attributionControl.setPrefix(false);
    L.tileLayer(TILES, { attribution: "© OpenStreetMap contributors", className: "cv-tiles" }).addTo(leaflet);
    L.control.scale({ imperial: false, position: "bottomright" }).addTo(leaflet);
    const sheet = L.DomUtil.create("canvas", "cv-canvas", leaflet.getPane("overlayPane"));
    map.current = leaflet;
    canvas.current = sheet;
    leaflet.on("move zoom viewreset resize", draw);
    leaflet.on("click", (event: L.LeafletMouseEvent) => {
      const now = latest.current, point = { lat: event.latlng.lat, lng: event.latlng.lng };
      if (now.asking || now.plan) return now.onPoint(point);
      const hit = find(leaflet, now, event.containerPoint);
      if (hit?.technician) now.onTechnician(hit.technician.technician.id);
      else if (hit?.cell) now.onArea(hit.cell.place.ref);
      else now.onNothing();
    });
    leaflet.on("mousemove", (event: L.LeafletMouseEvent) => {
      const now = latest.current;
      leaflet.getContainer().style.cursor = now.asking || now.plan ? "crosshair" : find(leaflet, now, event.containerPoint) ? "pointer" : "";
    });
    const watch = new ResizeObserver(() => leaflet.invalidateSize({ pan: false }));
    watch.observe(box.current);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame.current);
      leaflet.remove();
      map.current = null;
      canvas.current = null;
    };
  }, []);

  // Frame what was chosen, and only when that changes: a refresh of the numbers must not move the map.
  const { fitKey, view } = props;
  const cellsReady = view.grid.cells.length > 0;
  useEffect(() => {
    const leaflet = map.current, now = latest.current;
    if (!leaflet || !cellsReady) return;
    const cells = now.view.scope.flatMap((area) => area.cells);
    if (!cells.length) return;
    const xs = cells.map((cell) => cell.x), ys = cells.map((cell) => cell.y), least = (list: number[]) => list.reduce((a, b) => Math.min(a, b), Infinity), most = (list: number[]) => list.reduce((a, b) => Math.max(a, b), -Infinity);
    const from = toLatLng(now.view.grid, least(xs), most(ys)), to = toLatLng(now.view.grid, most(xs), least(ys));
    // The controls lie over the map and take a different height on every screen: measure them, so none hides what was chosen.
    const size = leaflet.getSize(), frame = leaflet.getContainer().getBoundingClientRect(), around = leaflet.getContainer().parentElement;
    const over = (names: string) => [...(around?.querySelectorAll(names) ?? [])].map((item) => item.getBoundingClientRect()).filter((item) => item.height > 0);
    const top = over(".cv-tl, .cv-t2").reduce((end, item) => Math.max(end, item.bottom - frame.top), 0);
    const bottom = over(".cv-leg").reduce((end, item) => Math.max(end, frame.bottom - item.top), 0);
    const side = size.x < 560 ? 10 : 20;
    leaflet.fitBounds([[from.lat, from.lng], [to.lat, to.lng]], { animate: false, maxZoom: 13, paddingTopLeft: [side, top + 10], paddingBottomRight: [side, bottom + 10] });
    draw();
  }, [fitKey, cellsReady]);

  // Bring a place into view when it was chosen from the list and is off the edge.
  const picked = props.selected ?? null, target = props.plan?.point ?? props.technician?.point ?? picked?.place ?? null;
  const targetKey = target ? `${target.lat},${target.lng}` : "";
  useEffect(() => {
    const leaflet = map.current;
    if (!leaflet || !targetKey) return;
    const [lat, lng] = targetKey.split(",").map(parseFloat);
    if (!leaflet.getBounds().pad(-0.2).contains([lat, lng])) leaflet.setView([lat, lng], Math.max(leaflet.getZoom(), 10), { animate: false });
  }, [targetKey]);

  useEffect(draw);

  return (
    <>
      <div ref={box} className="cv-leaflet" role="application" aria-label="Map of where technicians can reach. The list beside it has the same information." data-testid="coverage-map" />
      <div className="cv-zoom">
        <button type="button" aria-label="Zoom in" onClick={() => map.current?.zoomIn()}><span className="rq-symbol" aria-hidden="true">add</span></button>
        <button type="button" aria-label="Zoom out" onClick={() => map.current?.zoomOut()}><span className="rq-symbol" aria-hidden="true">remove</span></button>
      </div>
    </>
  );
}

type Sheet = { map: L.Map; px: (point: LatLng) => L.Point; perKm: number };
const sheetOf = (map: L.Map, view: CoverageView): Sheet => {
  const { grid } = view, a = map.latLngToContainerPoint([grid.origin.lat, grid.origin.lng]), east = toLatLng(grid, 10, 0), b = map.latLngToContainerPoint([east.lat, east.lng]);
  return { map, px: (point) => map.latLngToContainerPoint([point.lat, point.lng]), perKm: Math.abs(b.x - a.x) / 10 };
};

function find(map: L.Map, { view, layers }: Props, at: L.Point): { technician?: PlacedTechnician; cell?: Cell } | null {
  const sheet = sheetOf(map, view);
  if (layers.technicians && view.filters.mode !== "density") {
    const technician = view.technicians.find((item) => sheet.px(item.point).distanceTo(at) < 10);
    if (technician) return { technician };
  }
  const point = map.containerPointToLatLng(at), { x, y } = toXY(view.grid, point);
  let best: Cell | null = null, min = view.grid.hexKm;
  for (const cell of view.grid.cells) {
    if (Math.abs(cell.x - x) > min || Math.abs(cell.y - y) > min) continue;
    const d = Math.hypot(cell.x - x, cell.y - y);
    if (d <= min) { min = d; best = cell; }
  }
  return best ? { cell: best } : null;
}

function paint(map: L.Map, canvas: HTMLCanvasElement, props: Props) {
  const { data, view, layers, selected, technician, plan, pointing } = props;
  const { grid, filters } = view, size = map.getSize(), scale = window.devicePixelRatio || 1, timed = filters.mode === "time", dense = filters.mode === "density";
  L.DomUtil.setPosition(canvas, map.containerPointToLayerPoint([0, 0]));
  if (canvas.width !== Math.round(size.x * scale)) canvas.width = Math.round(size.x * scale);
  if (canvas.height !== Math.round(size.y * scale)) canvas.height = Math.round(size.y * scale);
  canvas.style.width = `${size.x}px`;
  canvas.style.height = `${size.y}px`;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, size.x, size.y);
  const sheet = sheetOf(map, view);
  // One corner and two steps place every hexagon: far quicker than projecting each of them.
  const at = (cell: { x: number; y: number }) => sheet.px(toLatLng(grid, cell.x, cell.y));
  const corners = (radius: number) => Array.from({ length: 6 }, (_, i) => [radius * Math.cos(Math.PI / 6 + (i * Math.PI) / 3), radius * Math.sin(Math.PI / 6 + (i * Math.PI) / 3)]);
  const hex = corners(grid.hexKm * sheet.perKm * 1.05);
  const visible = grid.cells.map((cell) => ({ cell, p: at(cell) })).filter(({ p }) => p.x > -60 && p.y > -60 && p.x < size.x + 60 && p.y < size.y + 60);
  const trace = (list: { p: L.Point }[], shape = hex) => { g.beginPath(); for (const { p } of list) { shape.forEach(([dx, dy], i) => (i ? g.lineTo(p.x + dx, p.y + dy) : g.moveTo(p.x + dx, p.y + dy))); g.closePath(); } };

  const added = new Set(plan ? gainOf(data, view, plan.point, plan.radiusKm).cells.map((cell) => cell.i) : []);
  const groups = new Map<string, typeof visible>();
  for (const item of visible) {
    const scope = view.inScope(item.cell) ? 1 : 0, n = view.dense[item.cell.i];
    const kind = dense ? (n ? String(DENSITY_STEPS.reduce((best, step, i) => (n >= step.from ? i : best), 0)) : "-") : added.has(item.cell.i) ? "few" : view.level(item.cell);
    const key = `${kind}|${scope}`;
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  for (const [key, list] of groups) {
    const [kind, scope] = key.split("|");
    if (kind === "-") continue;
    g.fillStyle = dense ? DENSITY_STEPS[Number(kind)].color : COLORS[kind as CoverageStatus];
    g.globalAlpha = scope === "1" ? (dense ? 0.62 : ALPHA[kind as CoverageStatus]) : 0.08;
    trace(list);
    g.fill();
  }
  g.globalAlpha = 1;
  // Gaps carry stripes and late land carries dots, so colour is never the only sign.
  const stripes = groups.get("none|1"), dots = groups.get("slow|1");
  if (stripes && !dense) { g.save(); trace(stripes); g.clip(); g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = 1.2; g.beginPath(); for (let x = -size.y; x < size.x; x += 7) { g.moveTo(x, 0); g.lineTo(x + size.y, size.y); } g.stroke(); g.restore(); }
  if (dots && timed) { g.save(); trace(dots); g.clip(); g.fillStyle = "rgba(142,24,34,.6)"; for (let y = 4, row = 0; y < size.y; y += 8, row += 1) for (let x = row % 2 ? 4 : 8; x < size.x; x += 8) g.fillRect(x, y, 1.8, 1.8); g.restore(); }

  const ring = (point: LatLng, km: number) => { const p = sheet.px(point); g.beginPath(); g.arc(p.x, p.y, km * sheet.perKm, 0, Math.PI * 2); };
  if (layers.radius) { g.strokeStyle = "rgba(40,48,72,.4)"; g.lineWidth = 1; for (const item of view.technicians) { ring(item.point, item.technician.radiusKm); g.stroke(); } }
  if (selected) {
    const own = new Set(selected.cells.map((cell) => `${cell.x.toFixed(3)},${cell.y.toFixed(3)}`)), side = grid.hexKm * Math.sqrt(3);
    g.strokeStyle = INK; g.lineWidth = 2.2; g.beginPath();
    for (const cell of selected.cells) for (let i = 0; i < 6; i += 1) {
      const angle = (i * Math.PI) / 3;
      if (own.has(`${(cell.x + side * Math.cos(angle)).toFixed(3)},${(cell.y + side * Math.sin(angle)).toFixed(3)}`)) continue;
      const a = at({ x: cell.x + grid.hexKm * Math.cos(angle - Math.PI / 6), y: cell.y + grid.hexKm * Math.sin(angle - Math.PI / 6) }), b = at({ x: cell.x + grid.hexKm * Math.cos(angle + Math.PI / 6), y: cell.y + grid.hexKm * Math.sin(angle + Math.PI / 6) });
      g.moveTo(a.x, a.y); g.lineTo(b.x, b.y);
    }
    g.stroke();
  }
  if (technician) { ring(technician.point, technician.technician.radiusKm); g.fillStyle = "rgba(40,48,72,.14)"; g.strokeStyle = INK; g.lineWidth = 2; g.fill(); g.stroke(); }
  if (layers.requests) for (const area of view.scope) {
    if (!area.requests) continue;
    const p = sheet.px(area.place), r = 5 + Math.sqrt(area.requests) * 1.8;
    g.fillStyle = "rgba(40,48,72,.28)"; g.strokeStyle = "rgba(40,48,72,.7)"; g.lineWidth = 1.2; g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill(); g.stroke();
    if (area.none) { g.fillStyle = COLORS.none; g.beginPath(); g.moveTo(p.x, p.y); g.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + (area.none / area.requests) * Math.PI * 2); g.closePath(); g.fill(); }
  }
  if (dense) {
    const heaps: { x: number; y: number; n: number }[] = [];
    for (const item of view.technicians) { const p = sheet.px(item.point), near = heaps.find((heap) => Math.hypot(heap.x - p.x, heap.y - p.y) < 34); if (near) near.n += 1; else heaps.push({ x: p.x, y: p.y, n: 1 }); }
    g.font = "800 12px Manrope, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    for (const heap of heaps) { g.fillStyle = INK; g.strokeStyle = "#FFFFFF"; g.lineWidth = 2; g.beginPath(); g.arc(heap.x, heap.y, 10 + Math.sqrt(heap.n) * 2.2, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = "#FFFFFF"; g.fillText(String(heap.n), heap.x, heap.y + 0.5); }
  } else if (layers.technicians) for (const item of view.technicians) {
    const p = sheet.px(item.point), on = technician?.technician.id === item.technician.id;
    g.fillStyle = INK; g.strokeStyle = "#FFFFFF"; g.lineWidth = on ? 3 : 1.8; g.beginPath(); g.arc(p.x, p.y, on ? 9 : 5.4, 0, Math.PI * 2); g.fill(); g.stroke();
    if (item.technician.now === "off") continue;
    g.fillStyle = item.technician.now === "free" ? "#32D583" : "#F79009"; g.beginPath(); g.arc(p.x, p.y, on ? 3.4 : 2.2, 0, Math.PI * 2); g.fill();
  }
  if (plan) { ring(plan.point, plan.radiusKm); g.save(); g.setLineDash([7, 5]); g.strokeStyle = INK; g.lineWidth = 2; g.stroke(); g.restore(); }
  for (const point of [plan?.point, pointing]) {
    if (!point) continue;
    const p = sheet.px(point);
    g.fillStyle = "#FFFFFF"; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(p.x, p.y, 9, 0, Math.PI * 2); g.fill(); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.moveTo(p.x - 4, p.y); g.lineTo(p.x + 4, p.y); g.moveTo(p.x, p.y - 4); g.lineTo(p.x, p.y + 4); g.stroke();
  }
}
