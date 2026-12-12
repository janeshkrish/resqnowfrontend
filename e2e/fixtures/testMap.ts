import type { Page } from "@playwright/test";

/**
 * Every map in the website and the app is TomTom's, drawn by MapLibre from pictures our
 * server hands out at /api/public/map-tiles. In tests the real map runs and each picture is
 * one blank pixel, so nothing reaches TomTom and no key is needed.
 */
export const MAP_TILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN49+EzAAWhAtKtRH/EAAAAAElFTkSuQmCC", "base64");

/** A place the search box can offer, as our server's /api/public/location-search returns it. */
export type TestPlace = { id: string; name: string; label: string; address: string; lat: number; lng: number; category?: string };

type Options = {
  /** Places the search box finds. */
  places?: TestPlace[];
  /** Which places match what was typed; by default, those whose label contains it. */
  matches?: (place: TestPlace, typed: string) => boolean;
  /** False while the map pictures should fail, to show the "map unavailable" card and its retry. */
  tilesWork?: () => boolean;
};

/**
 * Answers the map pictures (and, when given, place search). Call it after the spec's own
 * catch-all route: Playwright asks the routes added last first.
 */
export async function serveTestMap(page: Page, { places, matches = (place, typed) => place.label.toLowerCase().includes(typed), tilesWork = () => true }: Options = {}) {
  await recordCamera(page);
  await page.route(
    (url) => url.pathname.startsWith("/api/public/map-tiles/"),
    (route) => (tilesWork() ? route.fulfill({ contentType: "image/png", body: MAP_TILE }) : route.fulfill({ status: 503, body: "" })),
  );
  if (!places) return;
  await page.route(
    (url) => url.pathname === "/api/public/location-search",
    (route) => {
      const typed = (new URL(route.request().url()).searchParams.get("q") ?? "").toLowerCase();
      const results = places.filter((place) => matches(place, typed)).map((place) => ({ ...place, provider: "tomtom" }));
      return route.fulfill({ contentType: "application/json", body: JSON.stringify({ results }) });
    },
  );
}

/** One camera move, as the page asked MapLibre for it (moves MapLibre makes inside another are left out). */
export type CameraCall = {
  method: "fitBounds" | "easeTo" | "flyTo" | "jumpTo";
  /** fitBounds only: [[west, south], [east, north]]. */
  bounds?: [[number, number], [number, number]];
  /** fitBounds only: the room kept free around the frame, in pixels. */
  padding?: { top: number; right: number; bottom: number; left: number };
  center?: [number, number];
  zoom?: number;
  bearing?: number;
  pitch?: number;
  duration?: number;
};

// Appended to the map library's module as the dev server serves it: every camera call the app
// makes is written to window.__mapCamera before the real map carries it out.
const recorder = (library: string) => `
import { Map as __RecordedMap } from ${JSON.stringify(library)};
{
  const calls = (window.__mapCamera ??= []);
  const proto = __RecordedMap.prototype;
  if (!proto.__cameraRecorded) {
    proto.__cameraRecorded = true;
    // Every map adds its TomTom credit first thing: that is where the test keeps a handle on it.
    const addControl = proto.addControl;
    proto.addControl = function () {
      (window.__testMaps ??= []).includes(this) || window.__testMaps.push(this);
      return addControl.apply(this, arguments);
    };
    let depth = 0;
    for (const method of ["fitBounds", "easeTo", "flyTo", "jumpTo"]) {
      const original = proto[method];
      proto[method] = function (target, options) {
        if (depth === 0) {
          const plain = (value) => (value == null ? undefined : JSON.parse(JSON.stringify(value)));
          const center = target && target.center ? (Array.isArray(target.center) ? target.center : [target.center.lng, target.center.lat]) : undefined;
          calls.push(method === "fitBounds"
            ? { method, bounds: plain(target), padding: plain(options?.padding), duration: options?.duration }
            : { method, center: plain(center), zoom: target?.zoom, bearing: target?.bearing, pitch: target?.pitch, duration: target?.duration });
        }
        depth += 1;
        try { return original.apply(this, arguments); } finally { depth -= 1; }
      };
    }
  }
}
`;

async function recordCamera(page: Page) {
  await page.route(/\/src\/pages\/adminPortal\/coverage\/mapEngine\.ts(\?.*)?$/, async (route) => {
    try {
      const response = await route.fetch();
      const body = await response.text();
      const library = /from\s*["']([^"']*maplibre-gl[^"']*)["']/.exec(body)?.[1];
      await route.fulfill({ response, body: library ? body + recorder(library) : body });
    } catch (error) {
      // A test can finish while the map is still loading. Its browser then closes under this
      // request, and nobody is left to answer. Anything else is a real failure.
      if (!page.context().isClosed()) throw error;
    }
  });
}

/** Every camera move so far, oldest first. */
export const cameraCalls = (page: Page) => page.evaluate(() => ((window as unknown as { __mapCamera?: CameraCall[] }).__mapCamera ?? []) as CameraCall[]);
/** The frames drawn around two or more points: [[west, south], [east, north]]. */
export const framedBounds = async (page: Page) => (await cameraCalls(page)).flatMap((call) => (call.method === "fitBounds" && call.bounds ? [call.bounds] : []));
/** A move to one point. */
export type CentredMove = CameraCall & { center: [number, number] };
const toPoint = (call: CameraCall): call is CentredMove => Array.isArray(call.center);
/** Moves that centre the map on one point (a fly, or a jump when it opens or motion is reduced). */
export const centredMoves = async (page: Page) => (await cameraCalls(page)).filter(toPoint).filter((call) => call.method === "flyTo" || (call.method === "easeTo" && call.bearing === undefined));
/** Moves that follow a vehicle: they always say which way the map faces. */
export const followMoves = async (page: Page) => (await cameraCalls(page)).filter(toPoint).filter((call) => call.method === "easeTo" && call.bearing !== undefined);

/**
 * Where a pin points on the map, frame by frame for `ms` milliseconds (once if `ms` is 0), read
 * through the live map's own projection so a moving camera does not matter. `drop` is how far
 * below the middle of the pin's box its map point is (the pin's offset). Also gives how many
 * degrees of longitude one screen pixel is, to judge distances by.
 */
export const pinTrack = (page: Page, selector: string, { ms = 0, drop = 0 } = {}) =>
  page.evaluate(async ({ selector, ms, drop }) => {
    type TestMap = { getContainer(): HTMLElement; unproject(point: [number, number]): { lng: number; lat: number } };
    const maps = ((window as unknown as { __testMaps?: TestMap[] }).__testMaps ?? []);
    const read = () => {
      const pin = document.querySelector(selector)?.closest(".rq-tt-marker");
      const map = pin && maps.find((candidate) => candidate.getContainer().contains(pin));
      if (!pin || !map) return null;
      const box = pin.getBoundingClientRect();
      const frame = map.getContainer().getBoundingClientRect();
      return map.unproject([box.left + box.width / 2 - frame.left, box.top + box.height / 2 + drop - frame.top]);
    };
    const pixel = () => {
      const map = maps.find((candidate) => candidate.getContainer().querySelector(selector));
      return map ? Math.abs(map.unproject([1, 0]).lng - map.unproject([0, 0]).lng) : NaN;
    };
    const points: Array<{ lng: number; lat: number }> = [];
    const started = performance.now();
    do {
      const at = read();
      if (at) points.push({ lng: at.lng, lat: at.lat });
      if (ms) await new Promise((resolve) => requestAnimationFrame(resolve));
    } while (performance.now() - started < ms);
    return { points, degreesPerPixel: pixel() };
  }, { selector, ms, drop });
