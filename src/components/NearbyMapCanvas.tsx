import { useCallback, useEffect, useMemo, useRef } from "react";
// The live radar is on TomTom's map; every other map in the app stays on Mappls.
import { TomTomMapSurface } from "@/lib/mapProvider/TomTomMapSurface";
import type { MapCameraSpec, MapCircleSpec, MapMarkerSpec, MapPoint, MapPolylineSpec } from "@/lib/mapProvider/types";

type Position = [number, number];

/** A static point of interest on the radar (technician, charger or fuel pump). */
export type RadarPin = {
  id: string;
  lat: number;
  lng: number;
  html: string;
  visual?: MapMarkerSpec['visual'];
  width: number;
  height: number;
  anchor?: "center" | "bottom";
  zIndex?: number;
  onClick?: () => void;
};

type Props = {
  center: Position;
  userPosition: Position | null;
  pins: RadarPin[];
  /** Points the camera keeps in view along with the customer. */
  focus: Position[];
  /** Someone picked a place: fly in to it alone, rather than framing them with it. */
  zoomToFocus?: boolean;
  topPadding: number;
  bottomPadding: number;
  rightPadding: number;
  /** Room kept on the left, e.g. for a side panel; 24 when there is none. */
  leftPadding?: number;
  /** A road route drawn on the map, e.g. a checked EV trip. */
  route?: Position[];
  /** A tap on the map itself, not on a pin. */
  onMapTap?: () => void;
  onUnavailable?: () => void;
  ariaLabel?: string;
  fallbackDescription?: string;
};

const point = ([lat, lng]: Position): MapPoint => ({ lat, lng });
// The customer's dot sits above ordinary pins but under the chosen one, so a charger where they stand stays readable.
const userHtml = '<div class="rqr-me" aria-hidden="true"></div>';
// The map hears a pin tap as well; a map tap this soon after a pin tap is the same tap.
const PIN_TAP_WINDOW_MS = 350;
// Room the framing keeps for the chosen pin's name card above it, and for a pin's width at the sides.
const NAME_CARD_ROOM = 64;
const PIN_SIDE_ROOM = 96;
// The name card itself, the gap under it, and a little air: it sits on top of whatever part of the pin is above the spot.
const NAME_CARD_HEIGHT = 62;

export function NearbyMapCanvas({
  center, userPosition, pins, focus, zoomToFocus = false, topPadding, bottomPadding, rightPadding, leftPadding = 24, route,
  onMapTap, onUnavailable, ariaLabel = "Live radar map", fallbackDescription = "You can still browse everything nearby below.",
}: Props) {
  const lastPinTap = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(tapTimer.current), []);

  const markers = useMemo<MapMarkerSpec[]>(() => [
    ...(userPosition ? [{ id: "user", position: point(userPosition), html: userHtml, visual: { kind: 'user' as const, accessibleLabel: 'Your location', color: '#283048' }, width: 22, height: 22, zIndex: 300 }] : []),
    ...pins.map((pin) => ({
      id: pin.id,
      position: { lat: pin.lat, lng: pin.lng },
      html: pin.html,
      visual: pin.visual,
      width: pin.width,
      height: pin.height,
      anchor: pin.anchor ?? "center",
      zIndex: pin.zIndex ?? 150,
      onClick: () => {
        lastPinTap.current = Date.now();
        pin.onClick?.();
      },
    })),
  ], [userPosition, pins]);

  const circles = useMemo<MapCircleSpec[]>(() => userPosition ? [
    { id: "user-outer", center: point(userPosition), radiusMeters: 260, fillColor: "#283048", fillOpacity: 0.05 },
    { id: "user-inner", center: point(userPosition), radiusMeters: 120, fillColor: "#283048", fillOpacity: 0.09 },
  ] : [], [userPosition]);

  const polylines = useMemo<MapPolylineSpec[]>(() => (route && route.length > 1
    ? [{ id: "trip-route", points: route.map(point), color: "#283048", width: 5, opacity: 0.85 }]
    : []), [route]);

  const handleMapClick = useCallback(() => {
    if (!onMapTap) return;
    clearTimeout(tapTimer.current);
    // Measured from this tap, not from when the check runs: picking a pin redraws and moves the map,
    // and a busy phone can run the check late. A pin tap just before or after this one means a pin was picked.
    const tappedAt = Date.now();
    tapTimer.current = setTimeout(() => {
      if (lastPinTap.current < tappedAt - PIN_TAP_WINDOW_MS) onMapTap();
    }, 120);
  }, [onMapTap]);

  const zoomingIn = zoomToFocus && focus.length > 0;
  const points = (zoomingIn ? focus : [userPosition, ...focus]).filter((value): value is Position => value !== null).map(point);
  // A technician's pin stands on its spot (all of it above), a charger's chip is centred on it (half above),
  // so the chosen technician's name card needs nearly twice the room at the top.
  const focusedPins = pins.filter((pin) => focus.some(([lat, lng]) => lat === pin.lat && lng === pin.lng));
  const cardRoom = Math.max(NAME_CARD_ROOM, ...focusedPins.map((pin) => (pin.anchor === "bottom" ? pin.height : pin.height / 2) + NAME_CARD_HEIGHT));
  const cameraKey = JSON.stringify([points, center, topPadding, bottomPadding, rightPadding, leftPadding, cardRoom]);
  const lastCamera = useRef({ key: "", revision: 0 });
  if (lastCamera.current.key !== cameraKey) {
    lastCamera.current = { key: cameraKey, revision: lastCamera.current.revision + 1 };
  }
  const camera: MapCameraSpec = {
    mode: "fit",
    points: points.length ? points : [point(center)],
    padding: { top: topPadding + cardRoom, right: rightPadding + PIN_SIDE_ROOM, bottom: bottomPadding, left: leftPadding + PIN_SIDE_ROOM },
    // Close enough to read the streets around a picked place; the customer alone sits a little further out.
    maxZoom: zoomingIn ? 16 : points.length > 1 ? 15 : 14,
    revision: lastCamera.current.revision,
  };
  return (
    <TomTomMapSurface
      ariaLabel={ariaLabel}
      className="radar-map h-full w-full"
      markers={markers}
      circles={circles}
      polylines={polylines}
      camera={camera}
      onMapClick={handleMapClick}
      onUnavailable={onUnavailable}
      fallbackDescription={fallbackDescription}
    />
  );
}
