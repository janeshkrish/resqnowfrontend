import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { animate, motion, useDragControls, useMotionValue, useReducedMotion, type PanInfo } from "framer-motion";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";

import { NearbyMapCanvas, type RadarPin } from "@/components/NearbyMapCanvas";
import { LoadingLine } from "@/components/loading/LoadingLine";
import MaterialSymbol from "@/components/home/MaterialSymbol";
import {
  CardSkeletons,
  DirectionsButton,
  EvCard,
  EvRow,
  FilterChips,
  FuelCard,
  FuelDetail,
  LogoTile,
  OsmCredit,
  PeekBar,
  PlaceRow,
  RadarMessage,
  Segmented,
  SheetHead,
  StationDetail,
  TechnicianCard,
  TechnicianProfile,
} from "@/components/radar/RadarParts";
import { placeDetail, placePinHtml, placePinSize, technicianPinHtml, technicianPinSize, tripMarkHtml, tripMarkSize } from "@/components/radar/pins";
import { TripChip, TripCta, TripForm, TripResultView } from "@/components/radar/TripCheck";
import {
  byFastest,
  evFilterOptions,
  fuelRow,
  matchesEvFilters,
  normalizeTechnicians,
  plural,
  techRow,
  toEvView,
  toFuelView,
  toTechnicianView,
  type EvFilter,
  type Technician,
} from "@/components/radar/radarModel";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useIsMobile } from "@/hooks/use-mobile";
import { apiUrl } from "@/lib/api";
import { brandOf, initialsOf } from "@/lib/brands";
import { checkEvTrip, googleMapsTripUrl, loadTripPrefs, saveTripPrefs, tripVerdict, type TripPrefs, type TripRequest, type TripResult } from "@/lib/evTrip";
import { EV_SEARCH_RADIUS_METERS, EVStationsError, fetchEvStations, formatRadius, nextSearchAnchor } from "@/lib/evCharging";
import { FUEL_SEARCH_RADIUS_METERS, FuelStationsError, fetchFuelStations } from "@/lib/fuelStations";
import { fetchFuelPrices } from "@/lib/homeApi";
import { cn } from "@/lib/utils";
import "@/components/radar/radar.css";

const DEFAULT_CENTER: [number, number] = [12.9716, 77.5946];
const WIDER_RADIUS_METERS = 10_000;

type Layer = "tech" | "ev" | "fuel";
/** peek: one line above the nav · normal: the cards · full: the whole list. */
type Snap = "peek" | "normal" | "full";
type Detail = { kind: Layer; id: string; from: "normal" | "full" } | null;
type Sort = "near" | "fast";
/** Where the sheet sits: a snap, or the height a single place's page opens at. */
type Position = Snap | "detail";
/** The trip check: filling it in, or its answer on the map. */
type Trip = { stage: "form"; draft?: TripRequest } | { stage: "result"; request: TripRequest; result: TripResult } | null;

const LAYERS: Array<{ id: Layer; label: string; icon: string; param: string | null }> = [
  { id: "tech", label: "Technicians", icon: "engineering", param: null },
  { id: "ev", label: "Chargers", icon: "ev_station", param: "ev" },
  { id: "fuel", label: "Fuel", icon: "local_gas_station", param: "fuel" },
];

// Phone layout. The sheet always reaches up to the top of the screen and slides down to each
// height; the app's floating bottom bar covers its last NAV_CLEARANCE pixels.
const NAV_CLEARANCE = 92;
const PEEK_VISIBLE = 90 + NAV_CLEARANCE;
// What the cards need when they haven't been measured yet (tests, the first frame).
const DEFAULT_FOLD = 236;
const DEFAULT_HEADER = 118;
// The side panel on large screens: 16 px from the left, 400 px wide.
const PANEL_ROOM = 440;

const layerFromParam = (value: string | null): Layer => (value === "ev" ? "ev" : value === "fuel" ? "fuel" : "tech");
/** "Avinashi Road, Peelamedu, Coimbatore 641004" → "Coimbatore". */
const cityOf = (subtitle?: string) => subtitle?.split(",").pop()?.replace(/\d+/g, "").trim() || undefined;

async function fetchTechnicians(lat: number, lng: number, signal?: AbortSignal): Promise<Technician[]> {
  const headers: HeadersInit = { "Content-Type": "application/json" };
  try {
    const token = localStorage.getItem("resqnow_user_token");
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // Storage can be unavailable; nearby technicians don't need a login.
  }
  const response = await fetch(apiUrl(`/api/technicians/nearby?lat=${lat}&lng=${lng}`), { headers, signal });
  if (!response.ok) throw new Error(`Nearby technicians failed (${response.status})`);
  return normalizeTechnicians(await response.json(), [lat, lng], apiUrl);
}

const RadarMap = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const isMobile = useIsMobile();
  const reduceMotion = useReducedMotion();
  const { coordinates, place, loading: locating, requestLocation } = useGeolocation();

  const layer = layerFromParam(searchParams.get("layer"));
  const [snap, setSnap] = useState<Snap>("normal");
  const [detail, setDetail] = useState<Detail>(null);
  const [selected, setSelected] = useState<Record<Layer, string | null>>({ tech: null, ev: null, fuel: null });
  // Once someone picks a place the map flies in to it; until then it frames them and the nearest one.
  const [zoomedIn, setZoomedIn] = useState(false);
  const [radius, setRadius] = useState<Record<"ev" | "fuel", number>>({ ev: EV_SEARCH_RADIUS_METERS, fuel: FUEL_SEARCH_RADIUS_METERS });
  const [anchor, setAnchor] = useState<{ lat: number; lng: number } | null>(null);
  const [evFilters, setEvFilters] = useState<Set<EvFilter>>(() => new Set());
  const [sort, setSort] = useState<Sort>("near");
  const [trip, setTrip] = useState<Trip>(null);
  const [tripPrefs, setTripPrefs] = useState<TripPrefs>(() => loadTripPrefs());
  const tripMutation = useMutation({ mutationFn: (request: TripRequest) => checkEvTrip(request) });
  const [size, setSize] = useState({ container: 844, sheet: 836, sheetTop: 8, header: DEFAULT_HEADER, fold: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [foldEl, setFoldEl] = useState<HTMLDivElement | null>(null);
  const cardRefs = useRef(new Map<string, HTMLElement>());
  // Starts below the screen so the sheet rises into place when the radar opens.
  const sheetY = useMotionValue(typeof window === "undefined" ? 800 : window.innerHeight);
  const dragControls = useDragControls();
  const tapStart = useRef<{ y: number; t: number } | null>(null);
  const draggable = isMobile;

  useEffect(() => { requestLocation(); }, [requestLocation]);
  // Finding them again brings the map back out to frame them.
  const locateMe = useCallback(() => { setZoomedIn(false); requestLocation(); }, [requestLocation]);
  // Searches follow the customer, but only after a real move.
  useEffect(() => { setAnchor((current) => nextSearchAnchor(current, coordinates)); }, [coordinates]);

  // Sizes the sheet's heights from the screen, the header and the cards actually shown.
  useEffect(() => {
    const container = containerRef.current;
    const sheet = sheetRef.current;
    if (!container || !sheet) return;
    const measure = () => {
      const top = container.getBoundingClientRect().top;
      const headerBottom = headerRef.current ? headerRef.current.getBoundingClientRect().bottom - top : 0;
      const foldBottom = foldEl ? foldEl.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top : 0;
      setSize((current) => {
        const next = {
          container: container.offsetHeight || 844,
          sheet: sheet.offsetHeight || 836,
          sheetTop: sheet.offsetTop || 8,
          header: headerBottom > 0 ? Math.round(headerBottom) : DEFAULT_HEADER,
          fold: foldBottom > 0 ? Math.round(foldBottom) : current.fold,
        };
        return Object.keys(next).every((key) => next[key as keyof typeof next] === current[key as keyof typeof current]) ? current : next;
      });
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    [container, sheet, headerRef.current, foldEl].forEach((element) => element && observer?.observe(element));
    return () => observer?.disconnect();
  }, [foldEl]);

  const techQuery = useQuery({
    queryKey: ["radar", "technicians", anchor?.lat, anchor?.lng],
    queryFn: ({ signal }) => fetchTechnicians(anchor!.lat, anchor!.lng, signal),
    enabled: anchor !== null,
    staleTime: 60_000,
    retry: 1,
  });
  // While the backend is still placing station pins, ask again a few times.
  const pinRefresh = (state: { data?: { positionsPending?: boolean }; dataUpdateCount: number }) =>
    state.data?.positionsPending && state.dataUpdateCount < 12 ? 8_000 : false;
  const evQuery = useQuery({
    queryKey: ["radar", "ev-stations", anchor?.lat, anchor?.lng, radius.ev],
    queryFn: ({ signal }) => fetchEvStations(anchor!, radius.ev, signal),
    enabled: anchor !== null,
    refetchInterval: (query) => pinRefresh(query.state),
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
    retry: 1,
    placeholderData: keepPreviousData,
  });
  const fuelQuery = useQuery({
    queryKey: ["radar", "fuel-stations", anchor?.lat, anchor?.lng, radius.fuel],
    queryFn: ({ signal }) => fetchFuelStations(anchor!, radius.fuel, signal),
    enabled: anchor !== null,
    refetchInterval: (query) => pinRefresh(query.state),
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
    retry: 1,
    placeholderData: keepPreviousData,
  });
  const priceCoords = anchor ? { lat: Math.round(anchor.lat * 100) / 100, lng: Math.round(anchor.lng * 100) / 100 } : null;
  const pricesQuery = useQuery({
    queryKey: ["radar", "fuel-prices", priceCoords?.lat, priceCoords?.lng],
    queryFn: ({ signal }) => fetchFuelPrices(priceCoords!, signal),
    enabled: priceCoords !== null,
    staleTime: 30 * 60_000,
    retry: 1,
  });

  const technicians = useMemo(() => techQuery.data ?? [], [techQuery.data]);
  const techViews = useMemo(() => technicians.map(toTechnicianView), [technicians]);
  const evStations = useMemo(() => evQuery.data?.stations ?? [], [evQuery.data]);
  const evViews = useMemo(() => evStations.map(toEvView), [evStations]);
  const fuelStations = useMemo(() => fuelQuery.data?.stations ?? [], [fuelQuery.data]);
  const prices = pricesQuery.data?.available ? pricesQuery.data.prices : undefined;
  const fuelViews = useMemo(() => fuelStations.map((f) => toFuelView(f, prices)), [fuelStations, prices]);

  // ---------- Charger filters and order ----------
  const evOptions = useMemo(() => evFilterOptions(evViews), [evViews]);
  // A filter for something no longer nearby (after a move) stops applying.
  const activeFilters = useMemo(() => new Set([...evFilters].filter((id) => evOptions.some((option) => option.id === id))), [evFilters, evOptions]);
  const shownEv = useMemo(() => evViews.filter((e) => matchesEvFilters(e, activeFilters)), [evViews, activeFilters]);
  const sortedEv = useMemo(() => (sort === "fast" ? [...shownEv].sort(byFastest) : shownEv), [shownEv, sort]);
  const toggleFilter = (id: EvFilter) => setEvFilters((current) => {
    const next = new Set([...current].filter((value) => evOptions.some((option) => option.id === value)));
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const clearFilters = () => setEvFilters(new Set());

  const selectedId = (list: Array<{ id: string }>, key: Layer) =>
    (list.some((item) => item.id === selected[key]) ? selected[key] : list[0]?.id) ?? null;
  const techId = selectedId(techViews, "tech");
  const evId = selectedId(shownEv, "ev");
  const fuelId = selectedId(fuelViews, "fuel");

  const count = layer === "tech" ? techViews.length : layer === "ev" ? evViews.length : fuelViews.length;
  const query = layer === "tech" ? techQuery : layer === "ev" ? evQuery : fuelQuery;
  const loading = locating || (coordinates !== null && (anchor === null || query.isPending));
  const locationOff = !coordinates && !locating;
  const showsMessage = locationOff || (!loading && (query.isError || count === 0));

  // ---------- Where the sheet sits ----------
  const tripResult = trip?.stage === "result" ? trip : null;
  const position: Position = !draggable ? "full"
    : trip ? (trip.stage === "form" ? "full" : snap === "peek" ? "peek" : snap === "full" ? "full" : "detail")
    : detail ? (snap === "peek" ? "peek" : "detail") : showsMessage && snap === "peek" ? "normal" : snap;
  const short = size.container <= 700;
  const offsets = useMemo<Record<Position, number>>(() => {
    const normalVisible = (size.fold || DEFAULT_FOLD) + 14 + NAV_CLEARANCE;
    const detailTop = Math.max(short ? 250 : 300, size.container * (short ? 0.38 : 0.42));
    return {
      full: 0,
      normal: Math.max(0, size.sheet - normalVisible),
      peek: Math.max(0, size.sheet - PEEK_VISIBLE),
      detail: Math.max(0, Math.round(detailTop - size.sheetTop)),
    };
  }, [size, short]);

  useEffect(() => {
    const target = draggable ? offsets[position] : 0;
    if (reduceMotion) { sheetY.set(target); return; }
    const controls = animate(sheetY, target, { type: "spring", stiffness: 380, damping: 38, mass: 0.9 });
    return () => controls.stop();
  }, [draggable, position, offsets, reduceMotion, sheetY]);

  const expand = useCallback(() => setSnap("normal"), []);
  const collapse = useCallback(() => setSnap("peek"), []);

  const onDragEnd = (_event: unknown, info: PanInfo) => {
    const projected = sheetY.get() + info.velocity.y * 0.18;
    const stops: Position[] = trip?.stage === "form" ? ["full"] : tripResult ? ["full", "detail", "peek"] : detail ? ["detail", "peek"] : ["full", "normal", "peek"];
    const next = stops.reduce((best, key) => (Math.abs(offsets[key] - projected) < Math.abs(offsets[best] - projected) ? key : best), stops[0]);
    // Always settle, even onto the same height, so the sheet springs back into place.
    animate(sheetY, offsets[next], { type: "spring", stiffness: 380, damping: 38 });
    setSnap(next === "detail" ? "normal" : next);
  };

  const onHandlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    tapStart.current = { y: event.clientY, t: Date.now() };
    if (draggable) dragControls.start(event);
  };
  // A tap on the handle folds the sheet away or brings it back; from the full list it returns to the cards.
  const toggle = () => (position === "peek" ? expand() : position === "full" ? setSnap("normal") : collapse());
  const onHandlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = tapStart.current;
    tapStart.current = null;
    if (draggable && start && Math.abs(event.clientY - start.y) < 6 && Date.now() - start.t < 400) toggle();
  };
  const onHandleKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggle(); }
  };

  // ---------- Selection ----------
  const setLayer = (next: Layer) => {
    setSearchParams((current) => {
      const params = new URLSearchParams(current);
      const param = LAYERS.find((entry) => entry.id === next)?.param;
      if (param) params.set("layer", param); else params.delete("layer");
      return params;
    }, { replace: true });
    setDetail(null);
    setTrip(null);
    setZoomedIn(false);
    setSnap("normal");
  };

  const select = useCallback((key: Layer, id: string, fromMap: boolean) => {
    setSelected((current) => ({ ...current, [key]: id }));
    setZoomedIn(true);
    if (fromMap) {
      // A pin opens the sheet again; with a place's page open, the page switches to the tapped place.
      setDetail((current) => (current ? { ...current, kind: key, id } : null));
      setSnap((current) => (current === "full" ? "normal" : current === "peek" ? "normal" : current));
      requestAnimationFrame(() => cardRefs.current.get(`${key}:${id}`)?.scrollIntoView?.({ behavior: "smooth", inline: "start", block: "nearest" }));
    }
  }, []);

  // A tap on a card or a list row opens its page and marks it on the map.
  const openDetail = (key: Layer, id: string) => {
    select(key, id, false);
    setDetail({ kind: key, id, from: snap === "full" ? "full" : "normal" });
    setSnap("normal");
  };
  const closeDetail = () => {
    setSnap(detail?.from ?? "normal");
    setDetail(null);
  };

  // ---------- Trip check ----------
  const openTrip = () => {
    setDetail(null);
    tripMutation.reset();
    setTrip({ stage: "form" });
  };
  const closeTrip = () => {
    setTrip(null);
    tripMutation.reset();
    setSnap("normal");
  };
  const runTrip = (request: TripRequest, nextPrefs?: TripPrefs) => {
    if (nextPrefs) {
      setTripPrefs(nextPrefs);
      saveTripPrefs(nextPrefs);
    }
    tripMutation.mutate(request, {
      onSuccess: (result) => {
        setTrip({ stage: "result", request, result });
        setSnap("normal");
      },
    });
  };

  // A map tap folds the sheet to show the whole map, and a second tap brings it back.
  const onMapTap = useCallback(() => {
    if (!draggable || (!trip && showsMessage) || position === "full") return;
    if (position === "peek") expand(); else collapse();
  }, [draggable, trip, showsMessage, position, expand, collapse]);
  // Without a map the cards are all there is, so keep them open.
  const onMapUnavailable = useCallback(() => setSnap("normal"), []);

  // ---------- Map ----------
  const userPosition = coordinates ? ([coordinates.lat, coordinates.lng] as [number, number]) : null;
  const mapCenter: [number, number] = userPosition ?? DEFAULT_CENTER;

  const pins: RadarPin[] = useMemo(() => {
    if (tripResult) {
      const { result } = tripResult;
      const stopPins = result.stops.map((stop, index) => {
        const brand = brandOf(stop.brand);
        const label = `${stop.plug.kw} kW`;
        return {
          id: `trip-stop-${stop.id}`, lat: stop.lat, lng: stop.lng, zIndex: 300 + index,
          html: placePinHtml({ name: stop.name, logo: brand?.logo ?? null, initials: initialsOf(brand?.name ?? stop.name), label, selected: false, tone: "fast" }),
          visual: { kind: "ev" as const, accessibleLabel: `Stop ${index + 1}: ${stop.name}`, label, selected: false },
          ...placePinSize(label, false),
        };
      });
      const marks = [
        { id: "trip-end", kind: "end" as const, at: result.to, name: result.to.label || "Destination" },
        ...(result.runsOutAt ? [{ id: "trip-out", kind: "out" as const, at: result.runsOutAt, name: "Battery would run out here" }] : []),
      ].map((mark) => ({
        id: mark.id, lat: mark.at.lat, lng: mark.at.lng, zIndex: 450,
        html: tripMarkHtml(mark.kind, mark.name),
        visual: { kind: "ev" as const, accessibleLabel: mark.name, selected: false },
        ...tripMarkSize,
      }));
      return [...stopPins, ...marks];
    }
    if (layer === "tech") {
      return technicians.map((t, index) => {
        const view = techViews[index];
        const on = t.id === techId;
        return {
          id: `tech-${t.id}`, lat: t.latitude, lng: t.longitude, anchor: "bottom" as const, zIndex: on ? 400 : 150,
          html: technicianPinHtml({ name: t.name, photo: view.photo, initials: view.initials, selected: on, detail: `${view.etaMinutes} min away · ${view.km}` }),
          visual: { kind: "technician" as const, accessibleLabel: t.name, label: view.initials, selected: on },
          ...technicianPinSize(on),
          onClick: () => select("tech", t.id, true),
        };
      });
    }
    const located: Array<{ id: string; name: string; latitude: number | null; longitude: number | null }> = layer === "ev" ? evStations : fuelStations;
    const byId = new Map(located.map((station) => [station.id, station] as const));
    const places = layer === "ev"
      ? shownEv.map((view) => ({ view, label: view.kw ? `${view.kw} kW` : "", tone: view.status.tone === "closed" ? "closed" as const : view.fast ? "fast" as const : undefined }))
      : fuelViews.map((view) => ({ view, label: view.prices[0]?.value ?? "", tone: view.status.tone === "closed" ? "closed" as const : "fuel" as const }));
    const activeStation = layer === "ev" ? evId : fuelId;
    return places.flatMap(({ view, label, tone }) => {
      const station = byId.get(view.id);
      if (!station || typeof station.latitude !== "number" || typeof station.longitude !== "number") return [];
      const on = station.id === activeStation;
      return [{
        id: `${layer}-${station.id}`, lat: station.latitude, lng: station.longitude, zIndex: on ? 400 : 140,
        html: placePinHtml({ name: view.name, logo: view.logo, initials: view.initials, label, selected: on, tone, detail: placeDetail(view) }),
        visual: { kind: layer === "ev" ? "ev" as const : "fuel" as const, accessibleLabel: station.name, label, selected: on },
        ...placePinSize(label, on),
        onClick: () => select(layer, station.id, true),
      }];
    });
  }, [tripResult, layer, technicians, techViews, techId, evStations, shownEv, evId, fuelStations, fuelViews, fuelId, select]);

  // A checked trip frames its whole route, drawn on the map.
  const tripRoute = tripResult?.result.route;
  const focus: Array<[number, number]> = useMemo(() => {
    if (tripRoute?.length) {
      const step = Math.max(1, Math.floor(tripRoute.length / 40));
      return [...tripRoute.filter((_, index) => index % step === 0), tripRoute[tripRoute.length - 1]];
    }
    if (layer === "tech") {
      const t = technicians.find((x) => x.id === techId);
      return t ? [[t.latitude, t.longitude]] : [];
    }
    const list = layer === "ev" ? evStations : fuelStations;
    const s = list.find((x) => x.id === (layer === "ev" ? evId : fuelId));
    return s && typeof s.latitude === "number" && typeof s.longitude === "number" ? [[s.latitude, s.longitude]] : [];
  }, [tripRoute, layer, technicians, techId, evStations, evId, fuelStations, fuelId]);

  const visibleSheet = draggable ? size.sheet - offsets[position] : 0;
  const bottomPadding = draggable ? Math.max(24, Math.min(visibleSheet, size.container - 220)) + 12 : 24;

  // ---------- Words ----------
  const placeTitle = coordinates ? place?.title || "Your location" : locating ? "Finding you…" : "Location off";
  const placeCity = coordinates ? cityOf(place?.subtitle) : undefined;
  const nearestTech = techViews[0];
  const nearestEv = evViews[0];
  const fastCount = evViews.filter((e) => e.fast).length;
  const filtered = activeFilters.size > 0;
  const priceLine = (prices ?? []).filter((p) => p.fuel === "petrol" || p.fuel === "diesel").map((p) => `${p.label} ₹${p.price.toFixed(2)}`).join(" · ");
  const area = pricesQuery.data?.location?.area;
  const summary: Record<Layer, { title: string; sub: string }> = {
    tech: {
      title: `${plural(techViews.length, "technician")} nearby`,
      sub: nearestTech ? `Closest can reach you in about ${nearestTech.etaMinutes} min` : "Partners come online through the day",
    },
    ev: {
      title: filtered ? `${shownEv.length} of ${plural(evViews.length, "charger")}` : `${plural(evViews.length, "charger")} within ${formatRadius(radius.ev)}`,
      sub: [nearestEv && nearestEv.km !== "—" ? `Nearest ${nearestEv.km}` : null, fastCount ? plural(fastCount, "fast charger") : null].filter(Boolean).join(" · ") || "Plugs and power, where listed",
    },
    fuel: {
      title: `${plural(fuelViews.length, "fuel pump")} nearby`,
      sub: priceLine ? `${priceLine} today` : "Within " + formatRadius(radius.fuel),
    },
  };
  const searchingText = layer === "tech" ? "Finding technicians near you…" : layer === "ev" ? `Finding chargers within ${formatRadius(radius.ev)}…` : `Finding fuel pumps within ${formatRadius(radius.fuel)}…`;
  const searchError = query.error instanceof EVStationsError || query.error instanceof FuelStationsError ? query.error.code : null;
  const notConfigured = searchError === "ev_search_unavailable" || searchError === "fuel_search_unavailable";
  const detailTech = detail?.kind === "tech" ? techViews.find((t) => t.id === detail.id) : undefined;
  const detailEv = detail?.kind === "ev" ? evViews.find((e) => e.id === detail.id) : undefined;
  const detailFuel = detail?.kind === "fuel" ? fuelViews.find((f) => f.id === detail.id) : undefined;
  const openPlace = detailTech ?? detailEv ?? detailFuel;
  const layerInfo = LAYERS.find((entry) => entry.id === layer)!;

  // ---------- Sheet content ----------
  const message = () => {
    if (locationOff) {
      return (
        <RadarMessage
          icon="location_off"
          title="See help, charging and fuel near you"
          body="Turn on location and Live radar shows technicians, EV chargers and fuel pumps around you."
          action={<button type="button" className="rqr-btn is-ink is-block rq-press" onClick={requestLocation}><MaterialSymbol name="my_location" />Turn on location</button>}
        />
      );
    }
    if (query.isError) {
      const what = layer === "tech" ? "technicians" : layer === "ev" ? "chargers" : "fuel pumps";
      return (
        <RadarMessage
          tone="error"
          icon="error"
          title={`Couldn’t load ${what}`}
          body={notConfigured ? "This search isn’t switched on yet. Other categories still work." : "Something went wrong on our side. The other categories still work."}
          action={<button type="button" className="rqr-btn is-ink is-block rq-press" onClick={() => void query.refetch()}><MaterialSymbol name="refresh" />Try again</button>}
        />
      );
    }
    if (layer === "tech") {
      return <RadarMessage icon="engineering" title="No technicians online nearby" body="Partners come online through the day. Check again in a few minutes." />;
    }
    const key = layer;
    const wider = radius[key] < WIDER_RADIUS_METERS;
    return (
      <RadarMessage
        icon={layer === "ev" ? "ev_station" : "local_gas_station"}
        title={`No ${layer === "ev" ? "chargers" : "fuel pumps"} within ${formatRadius(radius[key])}`}
        body={`We couldn’t find ${layer === "ev" ? "charging stations" : "fuel pumps"} listed near you yet.`}
        action={wider ? <button type="button" className="rqr-btn is-ghost is-block rq-press" onClick={() => setRadius((r) => ({ ...r, [key]: WIDER_RADIUS_METERS }))}>Search within {formatRadius(WIDER_RADIUS_METERS)}</button> : undefined}
      />
    );
  };

  const noMatch = (
    <p className="rqr-empty">
      No charger matches these filters.{" "}
      <button type="button" className="rqr-link" onClick={clearFilters}>Clear filters</button>
    </p>
  );
  const seeAll = draggable ? <button type="button" className="rqr-link rq-press" onClick={() => setSnap("full")}>See all</button> : null;
  const priceStrip = (prices ?? []).length ? (
    <div className="rqr-pricebar" aria-label={`Today’s fuel prices${area ? ` in ${area}` : ""}`}>
      {(prices ?? []).slice(0, 3).map((p) => <span key={p.fuel}><small>{p.label}</small><b>₹{p.price.toFixed(2)}</b></span>)}
    </div>
  ) : null;

  // The cards: what the sheet shows at its usual height.
  const cardsView = () => {
    if (loading) {
      return (
        <>
          <SheetHead title={searchingText} sub="Live radar" />
          <CardSkeletons />
        </>
      );
    }
    if (showsMessage) return message();
    return (
      <>
        <SheetHead title={summary[layer].title} sub={summary[layer].sub} action={seeAll} />
        {layer === "ev" ? <FilterChips label="Filter chargers" options={evOptions} active={activeFilters} onToggle={toggleFilter} lead={<TripChip onOpen={openTrip} />} /> : null}
        {layer === "fuel" ? priceStrip : null}
        <div className="rqr-cards" role="list" aria-label={summary[layer].title}>
          {layer === "tech" && techViews.map((t) => (
            <TechnicianCard key={t.id} ref={(node) => { if (node) cardRefs.current.set(`tech:${t.id}`, node); }} technician={t} selected={t.id === techId} onSelect={() => openDetail("tech", t.id)} />
          ))}
          {layer === "ev" && shownEv.map((e) => (
            <EvCard key={e.id} ref={(node) => { if (node) cardRefs.current.set(`ev:${e.id}`, node); }} station={e} selected={e.id === evId} onSelect={() => openDetail("ev", e.id)} />
          ))}
          {layer === "fuel" && fuelViews.map((f) => (
            <FuelCard key={f.id} ref={(node) => { if (node) cardRefs.current.set(`fuel:${f.id}`, node); }} station={f} selected={f.id === fuelId} onSelect={() => openDetail("fuel", f.id)} />
          ))}
        </div>
        {layer === "ev" && !shownEv.length ? noMatch : null}
        {layer !== "tech" && (layer === "ev" ? evQuery : fuelQuery).data?.positionsAttribution ? <p className="rqr-src rqr-fold__src">Some pins are placed from map data.<OsmCredit /></p> : null}
      </>
    );
  };

  const listTitles: Record<Layer, string> = { tech: "Technicians near you", ev: "Chargers near me", fuel: "Fuel pumps near you" };
  const within = (meters: number) => `Within ${formatRadius(meters)}${coordinates && place?.title ? ` of ${place.title}` : ""}`;
  const listSubs: Record<Layer, string> = {
    tech: `${plural(techViews.length, "partner")} online · nearest first`,
    ev: within(radius.ev),
    fuel: within(radius.fuel),
  };

  // The whole list: "Chargers near me" with order and filters, or every technician or pump.
  const listView = () => (
    <>
      <div className="rqr-lh">
        {draggable ? <button type="button" className="rqr-icon rq-press" aria-label="Back to map" onClick={() => setSnap("normal")}><MaterialSymbol name="arrow_back" /></button> : null}
        <div className="rqr-sh__t">
          <h2 className="pj">{listTitles[layer]}</h2>
          <p>{coordinates ? listSubs[layer] : "Live radar"}</p>
        </div>
        {draggable ? <button type="button" className="rqr-mapbtn rq-press" onClick={collapse}><MaterialSymbol name="map" />Map</button> : null}
      </div>
      {loading ? <CardSkeletons /> : showsMessage ? message() : (
        <>
          {layer === "ev" ? (
            <>
              <TripCta onOpen={openTrip} />
              <Segmented<Sort> label="Sort chargers" value={sort} onChange={setSort} options={[{ id: "near", label: "Nearest" }, { id: "fast", label: "Fastest" }]} />
              <FilterChips label="Filter chargers" options={evOptions} active={activeFilters} onToggle={toggleFilter} />
              <p className="rqr-count">{filtered ? `${shownEv.length} of ${plural(evViews.length, "charger")}` : `${plural(evViews.length, "charger")}`} · {sort === "fast" ? "fastest first" : "nearest first"}</p>
              {sortedEv.length ? (
                <ul className="rqr-list">{sortedEv.map((e) => <EvRow key={e.id} station={e} onSelect={() => openDetail("ev", e.id)} />)}</ul>
              ) : noMatch}
            </>
          ) : null}
          {layer === "tech" ? (
            <ul className="rqr-list">{techViews.map((t) => <PlaceRow key={t.id} row={techRow(t)} label={`Open ${t.name}'s profile`} onSelect={() => openDetail("tech", t.id)} />)}</ul>
          ) : null}
          {layer === "fuel" ? (
            <>
              {priceStrip}
              <ul className="rqr-list">{fuelViews.map((f) => <PlaceRow key={f.id} row={fuelRow(f)} label={`Open details for ${f.name}`} directions={{ href: f.directionsUrl }} onSelect={() => openDetail("fuel", f.id)} />)}</ul>
            </>
          ) : null}
          <div className="rqr-foot">
            {layer !== "tech" && radius[layer] < WIDER_RADIUS_METERS ? (
              <button type="button" className="rqr-btn is-ghost is-block rq-press" onClick={() => setRadius((r) => ({ ...r, [layer]: WIDER_RADIUS_METERS }))}>
                Search wider · {formatRadius(WIDER_RADIUS_METERS)}
              </button>
            ) : null}
            {layer === "ev" ? (
              <p className="rqr-src">Charger details come from {evQuery.data?.source === "mappls" ? "Mappls" : "TomTom"} and the charging companies. Free or busy is shown only where the company shares it live.{evQuery.data?.positionsAttribution ? <OsmCredit /> : null}</p>
            ) : null}
            {layer === "fuel" ? (
              <p className="rqr-src">Prices are today’s city prices for {area || "your area"}. Directions open in Google Maps.{fuelQuery.data?.positionsAttribution ? <OsmCredit /> : null}</p>
            ) : null}
            {layer === "tech" ? (
              <p className="rqr-src">Live radar shows who is working near you. To get help, tap Get help and we match the right technician for your problem.</p>
            ) : null}
          </div>
        </>
      )}
    </>
  );

  // ---------- Peek ----------
  const peek = () => {
    if (tripResult) {
      const verdict = tripVerdict(tripResult.result);
      return (
        <PeekBar
          icon={verdict.icon}
          tone="ev"
          title={verdict.title}
          sub={verdict.sub || `${Math.round(tripResult.result.distanceKm)} km to ${tripResult.result.to.label || "your destination"}`}
          onExpand={expand}
          action={tripResult.result.status === "unreachable" ? undefined : <DirectionsButton href={googleMapsTripUrl(tripResult.result)} name={tripResult.result.to.label || "your destination"} size="lg" />}
        />
      );
    }
    if (openPlace && detail) {
      const station = detailEv ?? detailFuel;
      return (
        <PeekBar
          logo={<LogoTile logo={openPlace.logo} photo={openPlace.photo} initials={openPlace.initials} round={Boolean(detailTech)} />}
          title={openPlace.name}
          sub={station ? [station.status.text, station.km === "—" ? null : station.km].filter(Boolean).join(" · ") : `${detailTech!.etaMinutes} min away · ${detailTech!.km}`}
          onExpand={expand}
          action={station ? <DirectionsButton href={station.directionsUrl} name={station.name} size="lg" /> : undefined}
        />
      );
    }
    if (loading) return <PeekBar icon={layerInfo.icon} tone={layer} title={searchingText} sub="Live radar" onExpand={expand} />;
    return <PeekBar icon={layer === "tech" ? "build" : layerInfo.icon} tone={layer} title={summary[layer].title} sub={summary[layer].sub} onExpand={expand} />;
  };

  const body = () => {
    if (trip?.stage === "form") {
      return (
        <TripForm
          fromLabel={coordinates ? place?.title || "Your location" : "Location off"}
          origin={coordinates ? { lat: coordinates.lat, lng: coordinates.lng } : null}
          prefs={tripPrefs}
          initial={trip.draft}
          pending={tripMutation.isPending}
          error={tripMutation.error instanceof Error ? tripMutation.error.message : null}
          onSubmit={runTrip}
          onBack={closeTrip}
        />
      );
    }
    if (tripResult) {
      return (
        <TripResultView
          result={tripResult.result}
          request={tripResult.request}
          refreshing={tripMutation.isPending}
          error={tripMutation.error instanceof Error ? tripMutation.error.message : null}
          onEdit={() => { tripMutation.reset(); setTrip({ stage: "form", draft: tripResult.request }); }}
          onClose={closeTrip}
          onRefresh={() => runTrip(tripResult.request)}
          onAdjust={(patch) => {
            const request = { ...tripResult.request, ...patch };
            runTrip(request, patch.reservePct !== undefined ? { ...tripPrefs, reservePct: request.reservePct } : undefined);
          }}
        />
      );
    }
    if (detailTech) return <TechnicianProfile technician={detailTech} onClose={closeDetail} />;
    if (detailEv) return <StationDetail station={detailEv} source={evQuery.data?.source} onClose={closeDetail} />;
    if (detailFuel) return <FuelDetail station={detailFuel} area={area} onClose={closeDetail} />;
    if (position === "full") return listView();
    return <div ref={setFoldEl} className="rqr-fold">{cardsView()}</div>;
  };

  const peeking = position === "peek" && (trip !== null || !showsMessage);
  // Each new page in the sheet (the trip form, its answer, a place) starts at its top.
  const page = trip ? `trip:${trip.stage}:${tripResult?.result.checkedAt ?? ""}` : detail ? `${detail.kind}:${detail.id}` : "";
  useEffect(() => { bodyRef.current?.scrollTo?.({ top: 0 }); }, [page]);

  return (
    <div ref={containerRef} className={cn("rqr", locationOff && "is-off", position === "full" && draggable && "is-list")}>
      <div className="rqr-map">
        <NearbyMapCanvas
          center={mapCenter}
          userPosition={userPosition}
          pins={pins}
          focus={focus}
          zoomToFocus={zoomedIn || Boolean(tripRoute)}
          topPadding={size.header + 8}
          bottomPadding={bottomPadding}
          rightPadding={32}
          leftPadding={draggable ? 24 : PANEL_ROOM}
          route={tripRoute}
          onMapTap={onMapTap}
          onUnavailable={onMapUnavailable}
          ariaLabel={`Map of ${layerInfo.label.toLowerCase()} near you`}
        />
      </div>

      <header ref={headerRef} className="rqr-top rqr-glass" data-native-map-overlay>
        <div className="rqr-brandrow">
          <img className="rqr-wm" src="/images/resqnow-wordmark.png" alt="ResQNow" />
          <button type="button" className="rqr-place rq-press" onClick={locateMe} aria-label={`Your location: ${placeTitle}${placeCity ? `, ${placeCity}` : ""}. Tap to find you again.`}>
            <MaterialSymbol name={coordinates ? "location_on" : "location_off"} />
            <span className="rqr-place__t">{placeTitle}{placeCity ? <small> {placeCity}</small> : null}</span>
          </button>
        </div>
        <div className="rqr-tabs" role="tablist" aria-label="Show on the map">
          {LAYERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={layer === entry.id}
              className={cn("rqr-tab", layer === entry.id && "is-on")}
              onClick={() => setLayer(entry.id)}
            >
              <MaterialSymbol name={entry.icon} />
              {entry.label}
            </button>
          ))}
        </div>
      </header>

      <motion.section
        data-native-map-overlay
        className={cn("rqr-sheet", !draggable && "is-panel", peeking && "is-peek")}
        aria-label={trip ? "Will I make it?" : layerInfo.label}
        ref={sheetRef}
        style={draggable ? { y: sheetY } : undefined}
        drag={draggable ? "y" : false}
        dragListener={false}
        dragControls={dragControls}
        dragConstraints={{ top: 0, bottom: offsets.peek }}
        dragElastic={0.08}
        dragMomentum={false}
        onDragEnd={onDragEnd}
        data-snap={position}
      >
        {draggable && position !== "full" ? (
          <div className="rqr-float">
            <button
              type="button"
              className="rqr-ctl rqr-glass rq-press"
              onClick={locateMe}
              disabled={locating}
              aria-label="Show my location"
            >
              {locating ? <LoadingLine inline /> : <MaterialSymbol name="near_me" />}
            </button>
          </div>
        ) : null}
        <div className="rqr-drag" onPointerDown={onHandlePointerDown} onPointerUp={onHandlePointerUp}>
          {draggable ? (
            <button
              type="button"
              className="rqr-grab"
              aria-label={position === "peek" ? "Show the list" : "Show the full map"}
              aria-expanded={position !== "peek"}
              onKeyDown={onHandleKey}
              onClick={(event) => { if (event.detail === 0) toggle(); }}
            >
              <span />
            </button>
          ) : null}
          {peeking ? peek() : null}
        </div>
        <div ref={bodyRef} className={cn("rqr-body", peeking && "is-tucked")} aria-hidden={peeking ? true : undefined}>
          {body()}
        </div>
      </motion.section>
    </div>
  );
};

export default RadarMap;
