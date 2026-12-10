import { useMemo, useRef } from "react";

import { PlatformMapSurface as MapplsMapSurface } from "@/lib/mapProvider/PlatformMapSurface";
import type { MapCameraSpec, MapMarkerSpec } from "@/lib/mapProvider/types";

export type RoadPin = { id: string; lat: number; lng: number; kind: "truck" | "customer"; label: string; quiet?: boolean };

const COIMBATORE = { lat: 11.0168, lng: 76.9558 };
const escape = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** Every truck on a job and every customer waiting, on one map. It re-frames only when the set of pins changes. */
export function FleetRoadMap({ pins, label }: { pins: RoadPin[]; label: string }) {
  const markers = useMemo<MapMarkerSpec[]>(() => pins.map((pin) => {
    const truck = pin.kind === "truck";
    const color = truck ? (pin.quiet ? "#B54708" : "#079455") : "#283048";
    return {
      id: pin.id,
      position: { lat: pin.lat, lng: pin.lng },
      html: `<span class="fr-pin${truck ? " is-truck" : ""}${pin.quiet ? " is-quiet" : ""}" aria-label="${escape(pin.label)}"><span class="rq-symbol" aria-hidden="true">${truck ? "local_shipping" : "place"}</span>${truck ? `<span class="fr-tag">${escape(pin.label)}</span>` : ""}</span>`,
      width: 34,
      height: 34,
      zIndex: truck ? 400 : 200,
      visual: { kind: truck ? ("technician" as const) : ("pickup" as const), accessibleLabel: pin.label, label: truck ? pin.label : undefined, color },
    };
  }), [pins]);

  const key = pins.map((pin) => pin.id).sort().join(",");
  const camera = useRef<{ key: string; revision: number; points: { lat: number; lng: number }[] }>({ key: "", revision: 0, points: [COIMBATORE] });
  if (camera.current.key !== key) {
    const points = pins.map((pin) => ({ lat: pin.lat, lng: pin.lng }));
    camera.current = { key, revision: camera.current.revision + 1, points: points.length ? points : [COIMBATORE] };
  }
  const spec: MapCameraSpec = { mode: "fit", points: camera.current.points, padding: { top: 48, right: 40, bottom: 40, left: 40 }, maxZoom: 14, revision: camera.current.revision };

  return (
    <MapplsMapSurface
      ariaLabel={label}
      className="h-full w-full"
      markers={markers}
      polylines={[]}
      circles={[]}
      camera={spec}
      fallbackDescription="The map could not load. Every job is listed below."
    />
  );
}
