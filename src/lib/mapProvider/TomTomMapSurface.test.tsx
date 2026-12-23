import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { circleShape, tomTomStyle, TomTomMapSurface } from "./TomTomMapSurface";
import type { MapCameraSpec, MapMarkerSpec } from "./types";

type Handler = (event: Record<string, unknown>) => void;
const fake = vi.hoisted(() => ({ maps: [] as unknown[], markers: [] as unknown[], throwOnCreate: false }));

vi.mock("@/lib/api", () => ({ apiUrl: (path: string) => `https://api.test${path}` }));
vi.mock("@/pages/adminPortal/coverage/mapEngine", () => {
  class FakeMap {
    handlers: Record<string, Handler[]> = {};
    sources: Record<string, { setData: ReturnType<typeof vi.fn> }> = { circles: { setData: vi.fn() }, lines: { setData: vi.fn() } };
    fitBounds = vi.fn();
    easeTo = vi.fn();
    flyTo = vi.fn();
    remove = vi.fn();
    addControl = vi.fn();
    touchZoomRotate = { disableRotation: vi.fn() };
    container: HTMLElement;
    constructor(public options: { container: HTMLElement; style: unknown }) {
      if (fake.throwOnCreate) throw new Error("no WebGL");
      this.container = options.container;
      fake.maps.push(this);
    }
    on(name: string, handler: Handler) { (this.handlers[name] ??= []).push(handler); }
    emit(name: string, event: Record<string, unknown> = {}) { (this.handlers[name] ?? []).forEach((handler) => handler(event)); }
    getSource(id: string) { return this.sources[id]; }
    getContainer() { return this.container; }
  }
  class FakeMarker {
    lngLat: [number, number] = [0, 0];
    removed = false;
    draggable: boolean;
    offset: [number, number];
    handlers: Record<string, Handler[]> = {};
    constructor(public options: { element: HTMLElement; anchor: string; draggable?: boolean; offset?: [number, number] }) {
      this.draggable = Boolean(options.draggable);
      this.offset = options.offset ?? [0, 0];
      fake.markers.push(this);
    }
    setLngLat(lngLat: [number, number]) { this.lngLat = lngLat; return this; }
    getLngLat() { return { lng: this.lngLat[0], lat: this.lngLat[1] }; }
    setDraggable(value: boolean) { this.draggable = value; return this; }
    setOffset(value: [number, number]) { this.offset = value; return this; }
    on(name: string, handler: Handler) { (this.handlers[name] ??= []).push(handler); return this; }
    emit(name: string) { (this.handlers[name] ?? []).forEach((handler) => handler({})); }
    addTo(map: FakeMap) { map.container.appendChild(this.options.element); return this; }
    remove() { this.removed = true; this.options.element.remove(); }
  }
  class AttributionControl { constructor(public options: unknown) {} }
  class NavigationControl { constructor(public options: unknown) {} }
  return { Map: FakeMap, Marker: FakeMarker, AttributionControl, NavigationControl, ScaleControl: class {} };
});

type FakeMap = { options: { style: ReturnType<typeof tomTomStyle> }; addControl: ReturnType<typeof vi.fn>; emit: (name: string, event?: Record<string, unknown>) => void; fitBounds: ReturnType<typeof vi.fn>; easeTo: ReturnType<typeof vi.fn>; flyTo: ReturnType<typeof vi.fn>; sources: Record<string, { setData: ReturnType<typeof vi.fn> }>; remove: ReturnType<typeof vi.fn> };
type FakeMarker = {
  options: { element: HTMLElement; anchor: string }; lngLat: [number, number]; removed: boolean;
  draggable: boolean; offset: [number, number]; setLngLat: (lngLat: [number, number]) => unknown; emit: (name: string) => void;
};
const lastMap = () => fake.maps.at(-1) as FakeMap;

const marker = (id: string, lat: number, lng: number, onClick = vi.fn()): MapMarkerSpec =>
  ({ id, position: { lat, lng }, html: `<div class="pin">${id}</div>`, width: 44, height: 50, anchor: "bottom", onClick });
const fit = (revision: number, points = [{ lat: 11, lng: 77 }, { lat: 11.1, lng: 77.2 }]): MapCameraSpec =>
  ({ mode: "fit", points, padding: { top: 150, right: 32, bottom: 300, left: 24 }, maxZoom: 15, revision });

async function ready(view: ReturnType<typeof render>) {
  await waitFor(() => expect(fake.maps.length).toBeGreaterThan(0));
  await act(async () => { lastMap().emit("load"); });
  return view;
}

beforeEach(() => { fake.maps.length = 0; fake.markers.length = 0; fake.throwOnCreate = false; });

describe("every map on TomTom's map", () => {
  it("draws TomTom's pictures through our server, so the key stays off the phone", () => {
    const style = tomTomStyle("https://api.test/api/public/map-tiles/{z}/{x}/{y}.png");
    expect(style.sources.tomtom).toMatchObject({ type: "raster", tiles: ["https://api.test/api/public/map-tiles/{z}/{x}/{y}.png"], attribution: "© TomTom" });
    expect(JSON.stringify(style)).not.toMatch(/api\.tomtom\.com|key=/);
  });

  it("draws circles to their true size in metres", () => {
    const shape = circleShape({ id: "c", center: { lat: 11, lng: 77 }, radiusMeters: 1113.2, fillColor: "#283048", fillOpacity: 0.05 });
    const ring = shape.geometry.coordinates[0];
    expect(ring[0]).toEqual(ring.at(-1));
    const north = Math.max(...ring.map(([, lat]) => lat));
    expect(north).toBeCloseTo(11.01, 3);
    expect(shape.properties).toMatchObject({ color: "#283048", opacity: 0.05 });
  });

  it("puts the pins on the map, keeps them in step with the list, and a tap on one picks it", async () => {
    const pick = vi.fn();
    const props = { ariaLabel: "Map of technicians near you", polylines: [], circles: [], camera: fit(1) };
    const view = await ready(render(<TomTomMapSurface {...props} markers={[marker("tech-a", 11.1, 77.2, pick), marker("tech-b", 11.2, 77.3)]} />));
    expect(screen.getByRole("application", { name: "Map of technicians near you" })).toHaveAttribute("data-map-provider", "tomtom");
    expect(fake.markers).toHaveLength(2);
    const [first] = fake.markers as FakeMarker[];
    expect(first.options.anchor).toBe("bottom");
    expect(first.lngLat).toEqual([77.2, 11.1]);
    expect(first.options.element.style.width).toBe("44px");

    fireEvent.click(screen.getByText("tech-a"));
    expect(pick).toHaveBeenCalledOnce();

    view.rerender(<TomTomMapSurface {...props} markers={[{ ...marker("tech-a", 11.15, 77.25, pick), html: '<div class="pin is-sel">tech-a</div>' }]} />);
    expect((fake.markers as FakeMarker[])[1].removed).toBe(true);
    expect(first.lngLat).toEqual([77.25, 11.15]);
    expect(first.options.element.innerHTML).toContain("is-sel");
  });

  it("frames the customer and the chosen pin with room for the header and sheet, and only moves on a new view", async () => {
    const props = { ariaLabel: "Map", markers: [], polylines: [], circles: [] };
    const view = await ready(render(<TomTomMapSurface {...props} camera={fit(1)} />));
    const map = lastMap();
    expect(map.fitBounds).toHaveBeenCalledOnce();
    expect(map.fitBounds.mock.calls[0][0]).toEqual([[77, 11], [77.2, 11.1]]);
    // The framing's padding replaces the last move's padding; added together they could leave no room.
    expect(map.fitBounds.mock.calls[0][1]).toMatchObject({ maxZoom: 15, duration: 0, absolutePadding: true });

    view.rerender(<TomTomMapSurface {...props} camera={fit(1)} />);
    expect(map.fitBounds).toHaveBeenCalledOnce();
    view.rerender(<TomTomMapSurface {...props} camera={fit(2, [{ lat: 11, lng: 77 }])} />);
    expect(map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [77, 11], zoom: 15 }));
  });

  it("passes a tap on the map itself back to the radar", async () => {
    const onMapClick = vi.fn();
    await ready(render(<TomTomMapSurface ariaLabel="Map" markers={[]} polylines={[]} circles={[]} onMapClick={onMapClick} />));
    act(() => lastMap().emit("click", { lngLat: { lat: 11.05, lng: 76.95 } }));
    expect(onMapClick).toHaveBeenCalledWith({ lat: 11.05, lng: 76.95 });
  });

  it("draws the circles around the customer", async () => {
    const circles = [{ id: "user-outer", center: { lat: 11, lng: 77 }, radiusMeters: 260, fillColor: "#283048", fillOpacity: 0.05 }];
    await ready(render(<TomTomMapSurface ariaLabel="Map" markers={[]} polylines={[]} circles={circles} />));
    const data = lastMap().sources.circles.setData.mock.calls.at(-1)![0];
    expect(data.features).toHaveLength(1);
  });

  it("when no map pictures arrive at all, says so, tells the radar and offers to try again", async () => {
    const onUnavailable = vi.fn();
    await ready(render(<TomTomMapSurface ariaLabel="Map" markers={[]} polylines={[]} circles={[]} onUnavailable={onUnavailable} fallbackDescription="You can still browse everything nearby below." />));
    act(() => { for (let i = 0; i < 4; i++) lastMap().emit("error", { sourceId: "tomtom", error: new Error("503") }); });
    expect(await screen.findByText("Map is temporarily unavailable")).toBeVisible();
    expect(screen.getByText("You can still browse everything nearby below.")).toBeVisible();
    expect(onUnavailable).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: "Retry map" }));
    await waitFor(() => expect(fake.maps).toHaveLength(2));
  });

  it("a few missing pictures after the map has drawn do not take it away", async () => {
    await ready(render(<TomTomMapSurface ariaLabel="Map" markers={[]} polylines={[]} circles={[]} />));
    act(() => {
      lastMap().emit("sourcedata", { sourceId: "tomtom", tile: {} });
      for (let i = 0; i < 6; i++) lastMap().emit("error", { sourceId: "tomtom", error: new Error("timeout") });
    });
    expect(screen.queryByText("Map is temporarily unavailable")).toBeNull();
  });

  it("a small map whose only pictures failed gives up once it settles, but not while pictures arrive", async () => {
    const onUnavailable = vi.fn();
    await ready(render(<TomTomMapSurface ariaLabel="Map" markers={[]} polylines={[]} circles={[]} onUnavailable={onUnavailable} />));
    act(() => { lastMap().emit("idle"); });
    expect(onUnavailable).not.toHaveBeenCalled();
    act(() => { lastMap().emit("error", { sourceId: "tomtom", error: new Error("503") }); lastMap().emit("idle"); });
    expect(await screen.findByText("Map is temporarily unavailable")).toBeVisible();
    expect(onUnavailable).toHaveBeenCalledOnce();
  });

  it("a settled map that drew some pictures keeps going when one failed", async () => {
    const onUnavailable = vi.fn();
    await ready(render(<TomTomMapSurface ariaLabel="Map" markers={[]} polylines={[]} circles={[]} onUnavailable={onUnavailable} />));
    act(() => {
      lastMap().emit("sourcedata", { sourceId: "tomtom", tile: {} });
      lastMap().emit("error", { sourceId: "tomtom", error: new Error("timeout") });
      lastMap().emit("idle");
    });
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it("on a phone without WebGL, falls back to the list", async () => {
    fake.throwOnCreate = true;
    const onUnavailable = vi.fn();
    render(<TomTomMapSurface ariaLabel="Map" markers={[]} polylines={[]} circles={[]} onUnavailable={onUnavailable} />);
    expect(await screen.findByText("Map is temporarily unavailable")).toBeVisible();
    expect(onUnavailable).toHaveBeenCalledOnce();
  });

  it("lets a shop owner drag their pin and reports where it was let go", async () => {
    const onDragEnd = vi.fn();
    const shop: MapMarkerSpec = { ...marker("shop", 11, 77), draggable: true, offset: [0, -4], onDragEnd };
    const view = await ready(render(<TomTomMapSurface ariaLabel="Shop location" markers={[shop]} polylines={[]} circles={[]} />));
    const [pin] = fake.markers as FakeMarker[];
    expect(pin.draggable).toBe(true);
    expect(pin.offset).toEqual([0, -4]);
    pin.emit("dragstart");
    pin.setLngLat([77.01, 11.02]);
    // A new list while the pin is held does not snap it back under the finger.
    view.rerender(<TomTomMapSurface ariaLabel="Shop location" markers={[{ ...shop }]} polylines={[]} circles={[]} />);
    expect(pin.lngLat).toEqual([77.01, 11.02]);
    pin.emit("dragend");
    expect(onDragEnd).toHaveBeenCalledWith({ lat: 11.02, lng: 77.01 });
  });

  it("turns a moving vehicle's pin the way it is heading", async () => {
    const bike: MapMarkerSpec = { ...marker("technician", 11, 77), heading: 135 };
    await ready(render(<TomTomMapSurface ariaLabel="Live tracking" markers={[bike]} polylines={[]} circles={[]} />));
    const [pin] = fake.markers as FakeMarker[];
    expect(pin.options.element.style.getPropertyValue("--tracking-heading")).toBe("135deg");
  });

  it("tells the screen when a person moves the map, but not when the map moves itself", async () => {
    const onInteract = vi.fn();
    await ready(render(<TomTomMapSurface ariaLabel="Live tracking" markers={[]} polylines={[]} circles={[]} onInteract={onInteract} />));
    act(() => { lastMap().emit("dragstart", {}); lastMap().emit("zoomstart", {}); });
    expect(onInteract).not.toHaveBeenCalled();
    act(() => { lastMap().emit("dragstart", { originalEvent: {} }); });
    expect(onInteract).toHaveBeenCalledTimes(1);
    act(() => { lastMap().emit("touchstart", {}); });
    expect(onInteract).toHaveBeenCalledTimes(2);
  });

  it("shows + and − buttons only where the screen asks for them", async () => {
    await ready(render(<TomTomMapSurface ariaLabel="Job map" markers={[]} polylines={[]} circles={[]} zoomControls />));
    expect(lastMap().addControl).toHaveBeenCalledWith(expect.objectContaining({ options: { showCompass: false } }), "top-right");
    await ready(render(<TomTomMapSurface ariaLabel="Radar" markers={[]} polylines={[]} circles={[]} />));
    expect(lastMap().addControl).toHaveBeenCalledTimes(1);
  });

  it("keeps its pins below the buttons and panels a screen lays over the map", async () => {
    await ready(render(<TomTomMapSurface ariaLabel="Tracking" markers={[]} polylines={[]} circles={[]} />));
    expect(screen.getByRole("application", { name: "Tracking" }).parentElement).toHaveClass("isolate");
  });

  it("follows a moving technician with the tilt the screen asks for", async () => {
    const follow = { mode: "follow" as const, center: { lat: 11, lng: 77 }, zoom: 17, bearing: 40, pitch: 45, revision: 1 };
    await ready(render(<TomTomMapSurface ariaLabel="Navigation" markers={[]} polylines={[]} circles={[]} camera={follow} />));
    expect(lastMap().easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ center: [77, 11], zoom: 17, bearing: 40, pitch: 45 }));
  });
});
