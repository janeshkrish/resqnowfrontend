export type MapPoint = { lat: number; lng: number };

export type MapPadding = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type MapMarkerSpec = {
  /** A plain description of the pin, for screen readers and the small card some maps show on tap. */
  visual?: { accessibleLabel?: string; [detail: string]: unknown };
  onClick?: () => void;
  onDragEnd?: (position: MapPoint) => void;
  id: string;
  position: MapPoint;
  html: string | HTMLElement;
  draggable?: boolean;
  anchor?: "center" | "bottom";
  zIndex?: number;
  heading?: number | null;
  width?: number;
  height?: number;
  offset?: [number, number];
};

export type MapPolylineSpec = {
  id: string;
  points: MapPoint[];
  color: string;
  width: number;
  opacity: number;
};

export type MapCircleSpec = {
  id: string;
  center: MapPoint;
  radiusMeters: number;
  fillColor: string;
  fillOpacity: number;
};

export type MapCameraSpec =
  | {
      mode: "fit";
      points: MapPoint[];
      padding: MapPadding;
      maxZoom: number;
      revision: number;
    }
  | {
      mode: "follow";
      center: MapPoint;
      zoom: number;
      bearing?: number;
      pitch?: number;
      revision: number;
    };

/** What every map in the app is given: the same on the website and in the Android app. */
export type MapSurfaceProps = {
  /** Show + and − buttons on the map. */
  zoomControls?: boolean;
  ariaLabel: string;
  markers: MapMarkerSpec[];
  polylines: MapPolylineSpec[];
  circles: MapCircleSpec[];
  camera?: MapCameraSpec;
  className?: string;
  /** The person touched, dragged or zoomed the map themselves. */
  onInteract?: () => void;
  onMapClick?: (position: MapPoint) => void;
  onUnavailable?: () => void;
  fallbackDescription?: string;
  cameraDiagnostics?: {
    autoFrame: boolean;
    mapMode: string;
  };
};
