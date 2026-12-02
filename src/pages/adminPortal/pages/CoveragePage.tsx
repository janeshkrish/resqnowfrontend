import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { RecordId } from "@/lib/recordId";
import { cn } from "@/lib/utils";
import { useAdminEvents } from "@/pages/adminExtended/monitor/adminLive";
import AddProspectDialog from "../coverage/AddProspectDialog";
import { CountSelect } from "../coverage/CountSelect";
import CoverageMap, { type MapLayers } from "../coverage/CoverageMap";
import { buildChoices, buildGrid, buildView, gainOf, nudgeOf, servedBy, toFix, type AreaView, type CoverageView, type PlacedTechnician } from "../coverage/model";
import { DENSITY_STEPS, STATUS, googleSearchUrl, hourName, percent as pct, plural, providerName, round, trafficProblem, truckName, vehicleName, whyNoJobs } from "../coverage/names";
import type { CoverageData, CoverageFilters, CoverageMode, CoverageStatus, CoverageTechnician, CoverageWho, LatLng } from "../coverage/types";
import { getArrivals, getCoverage, refreshCoverage, saveCoverageSettings, setTechnicianBase } from "../api/coverageApi";
import { ago, initials, service } from "../format";
import { Btn, Empty, ErrorState, Icon, IconBtn, KV, Loading, Note, Pill, Who, usePortalHeader } from "../ui";
import "../coverage/coverage.css";

type Panel = { kind: "list" } | { kind: "area"; ref: string } | { kind: "technician"; id: RecordId; from: string | null } | { kind: "plan"; point: LatLng } | { kind: "find"; ref: string } | { kind: "missing" } | { kind: "place"; id: RecordId; name: string };
type Tab = "add" | CoverageStatus;
const MODES: CoverageMode[] = ["cover", "time", "density"];
const whole = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const at = (path: string, params: Record<string, string>) => `${path}?${new URLSearchParams(Object.entries(params).filter(([, value]) => value))}`;

/** The filters live in the address, so a view can be shared and the Back button works. */
function useFilters() {
  const [params, setParams] = useSearchParams();
  const mode = params.get("view") as CoverageMode, who = params.get("who") as CoverageWho, hour = params.get("hour");
  const filters = useMemo<CoverageFilters>(() => ({
    mode: MODES.includes(mode) ? mode : "cover", who: who === "duty" || who === "free" ? who : "all", service: params.get("service") || "", truck: params.get("service") === "towing" ? params.get("truck") || "" : "", vehicle: params.get("vehicle") || "",
    state: params.get("state") || "", district: params.get("district") || "", area: params.get("area") || "", hour: hour != null && /^\d+$/.test(hour) && Number(hour) < 24 ? Number(hour) : null,
  }), [params, mode, who, hour]);
  const change = useCallback((patch: Partial<Record<"view" | "who" | "service" | "truck" | "vehicle" | "state" | "district" | "area" | "hour", string>>) => {
    setParams((before) => {
      const next = new URLSearchParams(before);
      for (const [key, value] of Object.entries(patch)) if (value) next.set(key, value); else next.delete(key);
      return next;
    }, { replace: true });
  }, [setParams]);
  return { filters, change };
}

const Stepper = ({ label, value, less, more, onLess, onMore, disabled }: { label: string; value: ReactNode; less: string; more: string; onLess: () => void; onMore: () => void; disabled?: boolean }) => (
  <div className="cv-set" role="group" aria-label={label}><span>{label}</span><span className="cv-step"><button type="button" aria-label={less} disabled={disabled} onClick={onLess}>−</button><b>{value}</b><button type="button" aria-label={more} disabled={disabled} onClick={onMore}>+</button></span></div>
);
const Seg = <T extends string>({ label, value, items, onChange, flat }: { label: string; value: T; items: { key: T; label: string; icon?: string }[]; onChange: (key: T) => void; flat?: boolean }) => (
  <div className={cn("cv-seg", flat && "is-flat")} role="group" aria-label={label}>
    {items.map((item) => <button key={item.key} type="button" aria-pressed={item.key === value} className={item.key === value ? "is-on" : undefined} onClick={() => onChange(item.key)}>{item.icon ? <Icon name={item.icon} /> : null}{item.label}</button>)}
  </div>
);
const Head = ({ title, sub, pill, onBack }: { title: ReactNode; sub?: ReactNode; pill?: ReactNode; onBack: () => void }) => (
  <div className="cv-head"><IconBtn icon="arrow_back" label="Back" size="sm" onClick={onBack} /><div><h2 className="pj">{title}</h2>{sub ? <span>{sub}</span> : null}</div>{pill}</div>
);
const Trio = ({ items }: { items: [ReactNode, ReactNode][] }) => <div className="cv-trio">{items.map(([value, label], i) => <div key={i}><b>{value}</b><span>{label}</span></div>)}</div>;
/** Whether every place in view is served: land can round up to all of it while a place is still missed. */
const allServed = (view: CoverageView) => !view.totals.none && !view.totals.slow;

export default function CoveragePage() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { filters, change } = useFilters();
  const query = useQuery({ queryKey: ["portal", "coverage"], queryFn: getCoverage, placeholderData: keepPreviousData, refetchInterval: (q) => (q.state.data && (!q.state.data.places.length || q.state.data.work.importing) ? 5_000 : 45_000) });
  // Someone came on duty, moved, joined or finished: the map follows.
  useAdminEvents(() => void client.invalidateQueries({ queryKey: ["portal", "coverage"] }), 10_000);
  const data = query.data;
  // ?find=<place> comes from Customers: open "Find technicians here" on that area.
  const [panel, setPanel] = useState<Panel>(() => { const ref = new URLSearchParams(window.location.search).get("find"); return ref ? { kind: "find", ref } : { kind: "list" }; });
  const [tab, setTab] = useState<Tab>("add");
  const [layers, setLayers] = useState<MapLayers>({ technicians: true, radius: false, requests: false });
  const [planKm, setPlanKm] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [pointing, setPointing] = useState<LatLng | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => { const timer = window.setInterval(() => setMinute(Math.floor(Date.now() / 60_000)), 60_000); return () => window.clearInterval(timer); }, []);

  // On a phone the panel is under the map: bring it up when it has something new to say, unless the map is what is being tapped.
  const sideRef = useRef<HTMLElement>(null);
  const shown = panel.kind === "area" || panel.kind === "find" ? `${panel.kind}:${panel.ref}` : panel.kind === "technician" ? `t:${panel.id}` : panel.kind === "missing" ? "missing" : "";
  useEffect(() => { if (shown && window.innerWidth <= 900) sideRef.current?.scrollIntoView({ block: "start" }); }, [shown]);

  // The land is the same until a place is added: new numbers every few seconds do not build it again.
  const places = data?.places, districts = data?.districts, placeReachKm = data?.settings.placeReachKm;
  const grid = useMemo(() => (places && districts && placeReachKm ? buildGrid({ places, districts, settings: { placeReachKm } }) : null), [places, districts, placeReachKm]);
  const view = useMemo(() => (data && grid ? buildView(data, grid, filters, minute * 60_000) : null), [data, grid, filters, minute]);
  const choices = useMemo(() => (data ? buildChoices(data, filters, { service, truck: truckName, vehicle: vehicleName }) : null), [data, filters]);
  const settings = useMutation({
    mutationFn: saveCoverageSettings,
    onSuccess: () => client.invalidateQueries({ queryKey: ["portal", "coverage"] }),
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save this."),
  });
  const refresh = useMutation({ mutationFn: refreshCoverage, onSuccess: () => toast.success("Looking for new places and roads. This can take a few minutes.") });
  const move = useMutation({
    mutationFn: ({ id, point }: { id: RecordId; point: LatLng }) => setTechnicianBase(id, point.lat, point.lng),
    onSuccess: () => { toast.success("The shop is on the map"); setPointing(null); setPanel({ kind: "missing" }); void client.invalidateQueries({ queryKey: ["portal"] }); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save this."),
  });

  const timed = filters.mode === "time";
  const where = filters.area || filters.district || filters.state;
  const what = [filters.truck && truckName(filters.truck).toLowerCase(), filters.service && service(filters.service).toLowerCase()].filter(Boolean).join(" ");
  const person = what ? `${what} technician` : "technician";
  usePortalHeader("Coverage map", filters.who === "all" ? "Planning: every approved technician, from their shop" : `Right now: technicians ${filters.who === "duty" ? "on duty" : "on duty and free"}, from where they are`);

  const go = (patch: Parameters<typeof change>[0]) => { setPanel({ kind: "list" }); setPointing(null); change(patch); };
  const area = view && (panel.kind === "area" || panel.kind === "find") ? view.byPlace.get(panel.ref) ?? null : null;
  const technician = view && panel.kind === "technician" ? view.technicians.find((item) => item.technician.id === panel.id) ?? null : null;
  const radius = planKm ?? data?.settings.defaultRadiusKm ?? 0;
  const fix = useMemo(() => (data ? toFix(data) : null), [data]);
  const onArea = useCallback((ref: string) => setPanel({ kind: "area", ref }), []);
  const onTechnician = useCallback((id: RecordId) => setPanel((now) => ({ kind: "technician", id, from: now.kind === "area" ? now.ref : null })), []);

  if (query.isError && !data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!data || !view || !grid || !choices || !fix) return <Loading height={480} label="Loading the coverage map" />;

  const set = data.settings;
  const { missing, guessed, noJobs, far } = fix;
  const inPlace = (item: CoverageTechnician) => (!filters.state || item.state === filters.state) && (!filters.district || item.district === filters.district) && (!filters.area || item.area === filters.area);
  const idle = what || filters.vehicle || filters.who !== "all" ? 0 : noJobs.filter((item) => item.base && inPlace(item)).length;
  const wide = filters.mode === "density" ? 0 : view.technicians.filter(({ technician: item }) => far.includes(item)).length;
  const openRecord = (id: RecordId) => navigate(`/admin/technicians/${id}`);
  const filtered = Boolean(where || filters.service || filters.vehicle || filters.who !== "all");
  const districtOf = (item: AreaView) => `${item.district.name}, ${item.district.state}`;
  const selects = (
    <>
      <CountSelect label="State" all="All states" icon="map" value={filters.state} total={choices.state.total} options={choices.state.list} onChange={(value) => go({ state: value, district: "", area: "" })} />
      <CountSelect label="District" all="All districts" icon="near_me" value={filters.district} total={choices.district.total} options={choices.district.list} onChange={(value) => go({ district: value, area: "" })} />
      <CountSelect label="Area" all="All areas" icon="location_on" value={filters.area} total={choices.area.total} options={choices.area.list} onChange={(value) => go({ area: value })} />
      <CountSelect label="Service" all="All services" icon="build" value={filters.service} total={choices.service.total} options={choices.service.list} onChange={(value) => go({ service: value, truck: "" })} />
      {filters.service === "towing" && choices.truck.list.length ? <CountSelect label="Tow truck" all="Any tow truck" icon="auto_towing" value={filters.truck} total={choices.truck.total} options={choices.truck.list} onChange={(value) => go({ truck: value })} /> : null}
      <CountSelect label="Vehicle" all="Any vehicle" icon="directions_car" value={filters.vehicle} total={choices.vehicle.total} options={choices.vehicle.list} onChange={(value) => go({ vehicle: value })} />
    </>
  );
  const who = <Seg flat label="Technicians" value={filters.who} items={[{ key: "all", label: "All" }, { key: "duty", label: "On duty" }, { key: "free", label: "Free now" }]} onChange={(value) => go({ who: value === "all" ? "" : value })} />;
  const toggles = ([["technicians", "Technicians"], ["radius", "Service radius"], ["requests", "Requests"]] as const).map(([key, label]) => (
    <button key={key} type="button" aria-pressed={layers[key]} className={cn("cv-layer", layers[key] && "is-on")} onClick={() => setLayers({ ...layers, [key]: !layers[key] })}>{layers[key] ? <Icon name="check" /> : null}{label}</button>
  ));
  const setShop = (item: CoverageTechnician) => { setPointing(null); setPanel({ kind: "place", id: item.id, name: item.name }); };
  const pick = (key: CoverageStatus) => { setPanel({ kind: "list" }); setTab(key); };
  const kpi = (key: CoverageStatus, label: string, sub: string) => (
    <button key={key} type="button" aria-pressed={tab === key && panel.kind === "list"} className={cn("ap-kpi cv-k", `is-${key}`, tab === key && panel.kind === "list" && "is-on")} onClick={() => pick(key)}><span>{label}</span><b>{loaded ? view.totals[key].toLocaleString("en-IN") : "—"}</b><small>{sub}</small></button>
  );
  const ready = set.readyMinutes;
  // Until place names have arrived nothing is known about the land: no number is shown, and never that all is well.
  const loaded = data.places.length > 0;
  const problem = data.work.districts.find((item) => item.error)?.error;
  const traffic = data.traffic;

  const exportCsv = () => {
    const cell = (value: unknown) => { const text = value == null ? "" : String(value); const safe = /^[=+\-@\t\r]/.test(text) && !/^-?\d/.test(text) ? `'${text}` : text; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
    const head = ["Area", "District", "State", "Status", "Can reach", `Can arrive in ${set.targetMinutes} min`, "Fastest (min)", "Add", "Requests", "No technician found", "Arrivals", "Arrived in time", "Prospects"];
    const lines = view.scope.map((item) => [item.place.name, item.district.name, item.district.state, STATUS[item.status].label, item.hereCount, timed ? item.inTimeCount : "", item.fastest == null ? "" : round(item.fastest), item.add ?? "", item.requests, item.none, item.arrivals, item.arrivedInTime, item.prospects].map(cell).join(","));
    const url = URL.createObjectURL(new Blob([[head.map(cell).join(","), ...lines].join("\n") + "\n"], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `resqnow-coverage-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5_000);
    toast.success(`Exported ${plural(view.scope.length, "area")}`);
  };

  return (
    <div className="adm-stack cv" data-testid="coverage-page">
      <div className="ap-filters cv-filters">
        {selects}
        {filtered ? <button type="button" className="cv-link" onClick={() => go({ state: "", district: "", area: "", service: "", truck: "", vehicle: "", who: "" })}>Clear</button> : null}
        <span className="cv-gap" />
        {who}
        <IconBtn icon="engineering" label="Technician list" onClick={() => navigate(at("/admin/technicians", { state: filters.state, district: filters.district, area: filters.area, service: filters.service }))} />
      </div>
      <button type="button" className="cv-mobile" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}><Icon name="tune" /><span>{[where || "Everywhere", filters.service ? service(filters.service) : "All services", filters.truck && truckName(filters.truck), filters.vehicle && vehicleName(filters.vehicle)].filter(Boolean).join(" · ")}</span><Icon name="expand_more" /></button>
      {filtersOpen ? <div className="cv-sheet">{who}{selects}<div className="cv-toggles">{toggles}</div><Btn variant="dark" onClick={() => setFiltersOpen(false)}>Show {plural(view.scope.length, "area")}</Btn></div> : null}

      <div className={cn("cv-kpis", timed && "is-time")}>
        <div className="ap-kpi"><span>{timed ? `In ${set.targetMinutes} min` : "Reachable"}</span><b>{loaded && view.timeKnown ? pct(view.percent, allServed(view)) : "—"}</b><small>of {where || "the map"}{timed ? " in time" : ""}</small></div>
        {kpi("none", "No technician", "areas no one can reach")}
        {timed ? kpi("slow", "Too slow", `after ${set.targetMinutes} min`) : null}
        {kpi("few", timed ? "Too few in time" : "Too few", timed ? "some, but not enough" : `fewer than ${set.enough} can reach it`)}
        {kpi("ok", timed ? "Enough in time" : "Enough", timed ? `kept ${set.goalPercent}% of the time` : `${set.enough} or more can reach it`)}
        {timed
          ? <div className={cn("ap-kpi", view.arrivals > 0 && view.arrivedInTime / view.arrivals < set.goalPercent / 100 && "is-warn")}><span>Really arrived in {set.targetMinutes} min</span><b>{view.arrivals ? pct(view.arrivedInTime / view.arrivals) : "—"}</b><small>{view.arrivals ? `${view.arrivedInTime.toLocaleString("en-IN")} of ${plural(view.arrivals, "job")}, ${data.demand.days} days` : `no arrivals in ${data.demand.days} days`}</small></div>
          : <><div className="ap-kpi"><span>Technicians based here</span><b>{loaded ? view.based.toLocaleString("en-IN") : "—"}</b><small>{what ? `doing ${what}` : idle ? `${idle} more ${idle === 1 ? "gets" : "get"} no jobs` : "all services"}</small></div>
            <div className={cn("ap-kpi", view.none > 0 && "is-warn")}><span>No technician found</span><b>{loaded ? view.none.toLocaleString("en-IN") : "—"}</b><small>requests, last {data.demand.days} days</small></div></>}
      </div>

      <div className="cv-body">
        <section className="cv-map" aria-label="Coverage map">
          <CoverageMap data={data} view={view} layers={layers} selected={area} technician={technician} plan={panel.kind === "plan" ? { point: panel.point, radiusKm: radius } : null} pointing={pointing} asking={panel.kind === "place"}
            fitKey={[filters.state, filters.district, filters.area, timed].join("|")} onArea={onArea} onTechnician={onTechnician} onNothing={() => setPanel({ kind: "list" })}
            onPoint={(point) => (panel.kind === "place" ? setPointing(point) : setPanel({ kind: "plan", point }))} />
          <div className="cv-tl"><Seg label="View" value={filters.mode} items={[{ key: "cover", label: "Coverage", icon: "radar" }, { key: "time", label: `In ${set.targetMinutes} min`, icon: "schedule" }, { key: "density", label: "Density", icon: "grain" }]} onChange={(value) => { if (tab === "slow") setTab("add"); change({ view: value === "cover" ? "" : value }); }} /></div>
          <div className="cv-tr">{toggles}</div>
          {timed ? (
            <div className="cv-t2">
              <label className="cv-set"><span>At</span><select aria-label="Time of day" value={filters.hour == null ? "" : String(filters.hour)} onChange={(event) => change({ hour: event.target.value })}><option value="">Now</option>{Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour}>{hourName(hour)}</option>)}</select></label>
              <Stepper label="Arrive in" value={`${set.targetMinutes} min`} less="Fewer minutes" more="More minutes" disabled={settings.isPending} onLess={() => settings.mutate({ targetMinutes: whole(set.targetMinutes - 5, 5, 120) })} onMore={() => settings.mutate({ targetMinutes: whole(set.targetMinutes + 5, 5, 120) })} />
              <Stepper label="To accept and set off" value={ready == null ? "not known" : `${round(ready)} min`} less="Less time to set off" more="More time to set off" disabled={settings.isPending} onLess={() => settings.mutate({ readyMinutes: whole(round(ready ?? 0) - 1, 0, 30) })} onMore={() => settings.mutate({ readyMinutes: whole(round(ready ?? 0) + 1, 0, 30) })} />
            </div>
          ) : null}
          {!loaded ? <div className="cv-wait" role="status"><Icon name={problem ? "warning" : "map"} /><div><b>{data.work.running || data.work.importing || !problem ? "Loading place names and borders" : "Place names could not be loaded"}</b><span>{problem ? `${problem}. It is tried again by itself.` : "About ten seconds for each district. The map fills in as they arrive."}</span></div></div> : null}
          <div className="cv-leg">
            {filters.mode === "density" ? <><span>Technicians within 6 km</span><span><i className="cv-sw" style={{ background: "#DCE1EA" }} />0</span>{DENSITY_STEPS.map((step) => <span key={step.label}><i className="cv-sw" style={{ background: step.color }} />{step.label}</span>)}</> : <>
              <span><i className="cv-sw is-none" />No technician</span>{timed ? <span><i className="cv-sw is-slow" />Too slow</span> : null}<span><i className="cv-sw is-few" />Too few</span><span><i className="cv-sw is-ok" />{timed ? "Promise kept" : "Enough from"}</span>
              {timed
                ? <span className="cv-step"><button type="button" aria-label="Lower goal" disabled={settings.isPending} onClick={() => settings.mutate({ goalPercent: whole(set.goalPercent - 5, 50, 95) })}>−</button><b>{set.goalPercent}%</b><button type="button" aria-label="Higher goal" disabled={settings.isPending} onClick={() => settings.mutate({ goalPercent: whole(set.goalPercent + 5, 50, 95) })}>+</button></span>
                : <span className="cv-step"><button type="button" aria-label="Fewer" disabled={settings.isPending} onClick={() => settings.mutate({ enough: whole(set.enough - 1, 1, 20) })}>−</button><b>{set.enough}</b><button type="button" aria-label="More" disabled={settings.isPending} onClick={() => settings.mutate({ enough: whole(set.enough + 1, 1, 20) })}>+</button></span>}</>}
            {layers.requests ? <span><i className="cv-pie" />Requests (red: no one found)</span> : null}
          </div>
        </section>

        <aside ref={sideRef} className={cn("cv-side", timed && "is-time")} aria-label="Areas">
          {panel.kind === "list" ? (
            <>
              <nav className="ap-utabs" aria-label="Areas">
                {(["add", "none", ...(timed ? ["slow"] : []), "few", "ok"] as Tab[]).map((key) => (
                  <button key={key} type="button" aria-pressed={tab === key} className={cn("ap-utab", tab === key && "is-on")} onClick={() => setTab(key)}>{key === "add" ? "Add" : timed ? STATUS[key].tab : key === "few" ? "Too few" : STATUS[key].tab}{key === "add" ? null : <i>{loaded ? view.totals[key] : "—"}</i>}</button>
                ))}
              </nav>
              <div className="cv-scroll">
                {timed ? <TimeNotes data={data} view={view} /> : null}
                {wide ? <div className="cv-notes"><Note tone="warn" icon="radar">{wide === 1 ? "1 technician says they go" : `${wide} technicians say they go`} further than {set.usualRadiusKm} km. If that is not true, the map looks better covered than it is. <button type="button" className="cv-see" onClick={() => setPanel({ kind: "missing" })}>See who</button></Note></div> : null}
                {tab === "add" ? (
                  <>
                    <div className="cv-cap"><b>Best places for one more {person}</b>{timed ? `Ranked by the land and requests they could reach in ${set.targetMinutes} minutes.` : `Each with a ${set.defaultRadiusKm} km radius, the one that helps most first.`}</div>
                    {view.spots.map((spot, i) => (
                      <button key={spot.area.place.ref} type="button" className="cv-add" onClick={() => { setPlanKm(null); setPanel({ kind: "plan", point: { lat: spot.area.place.lat, lng: spot.area.place.lng } }); }}>
                        <i>{i + 1}</i><div><b>{spot.area.place.name}<small>{spot.area.district.name}</small></b><span>Reaches {spot.places.slice(0, 3).join(", ")}{spot.places.length > 3 ? ` and ${spot.places.length - 3} more` : ""}</span>{spot.none ? <span className="is-hot">{plural(spot.none, "missed request")} in reach</span> : null}</div><Icon name="chevron_right" />
                      </button>
                    ))}
                    {!loaded ? <Empty icon="map" title="Not known yet" sub="The best places are worked out once the place names have loaded." /> : !view.scope.length ? <Empty icon="info" title="No places in this view" sub="Change or clear the filters." /> : !view.spots.length ? <Empty icon="check_circle" title="No gaps here" sub={timed ? "Every place in this view can be reached in time by someone." : "Every place in this view can be reached by a technician."} /> : null}
                  </>
                ) : <AreaRows view={view} status={tab} target={set.targetMinutes} days={data.demand.days} onOpen={onArea} />}
              </div>
              {missing.length || guessed.length || noJobs.length || far.length ? <button type="button" className="cv-miss" onClick={() => setPanel({ kind: "missing" })}><Icon name="warning" />{[missing.length && `${plural(missing.length, "technician")} not on the map`, guessed.length && `${guessed.length} without a confirmed shop`, noJobs.length && `${noJobs.length} ${noJobs.length === 1 ? "gets" : "get"} no jobs`, far.length && `${far.length} with a very large radius`].filter(Boolean).join(" · ")}<span>Fix</span></button> : null}
              <div className="cv-foot"><Btn variant="dark" icon="pin_drop" onClick={() => { const centre = view.scope[0]?.place; setPlanKm(null); if (centre) setPanel({ kind: "plan", point: { lat: centre.lat, lng: centre.lng } }); }} disabled={!view.scope.length}>Try a new technician</Btn><IconBtn icon="download" label="Export areas" onClick={exportCsv} disabled={!view.scope.length} /><IconBtn icon="refresh" label="Look for new places and roads" onClick={() => refresh.mutate()} disabled={refresh.isPending || data.work.running} /></div>
            </>
          ) : null}

          {panel.kind === "area" && area ? (
            <AreaPanel data={data} view={view} area={area} person={person} onBack={() => setPanel({ kind: "list" })} onTechnician={onTechnician} onService={(value) => change({ service: value, truck: "" })}
              onFind={() => setPanel({ kind: "find", ref: area.place.ref })} onPlan={() => { setPlanKm(null); setPanel({ kind: "plan", point: { lat: area.place.lat, lng: area.place.lng } }); }} />
          ) : null}
          {panel.kind === "area" && !area ? <><Head title="This area" onBack={() => setPanel({ kind: "list" })} /><Empty icon="info" title="Not on the map any more" /></> : null}

          {panel.kind === "technician" ? (technician ? <TechnicianPanel data={data} view={view} item={technician} onBack={() => setPanel(panel.from ? { kind: "area", ref: panel.from } : { kind: "list" })} onOpen={() => openRecord(technician.technician.id)} /> : <><Head title="This technician" onBack={() => setPanel({ kind: "list" })} /><Empty icon="info" title="Not in this view" sub="They may have gone off duty, or the filters no longer include them." /></>) : null}

          {panel.kind === "plan" ? <PlanPanel data={data} view={view} point={panel.point} radius={radius} person={person} onRadius={setPlanKm} onBack={() => setPanel({ kind: "list" })} onFind={(ref) => setPanel({ kind: "find", ref })} /> : null}

          {panel.kind === "find" && view && !area ? <><Head title="Find technicians" onBack={() => setPanel({ kind: "list" })} /><Empty icon="info" title="Not in this view" sub="The filters leave this area out, or it is no longer on the map." /></> : null}
          {panel.kind === "find" && area ? (
            <>
              <Head title="Find technicians" sub={`${area.place.name}, ${districtOf(area)}`} onBack={() => setPanel({ kind: "area", ref: area.place.ref })} />
              <div className="cv-scroll"><div className="cv-pad">
                <label className="cv-pick"><span>Looking for</span><select aria-label="Service to look for" value={filters.service} onChange={(event) => change({ service: event.target.value, truck: "" })}><option value="">Any service</option>{data.services.map((key) => <option key={key} value={key}>{service(key)}</option>)}</select></label>
                <Link className="cv-here" to={at("/admin/prospects", { state: area.district.state, district: area.district.name, area: area.place.name })}><Icon name="call" />{area.prospects ? `${plural(area.prospects, "prospect")} in ${area.place.name}` : "No one contacted here yet"}<Icon name="chevron_right" /></Link>
                <a className="ap-btn is-dark is-lg" target="_blank" rel="noopener noreferrer" href={googleSearchUrl(filters.service ? `${service(filters.service)} service` : "Vehicle repair and towing", `${area.place.name}, ${area.district.name}`)}><Icon name="open_in_new" />Search on Google Maps</a>
                <p className="cv-fine">Opens Google Maps in a new tab with the shops and their numbers. Call them, then add the ones who are interested. Only what they tell you is kept.</p>
                <div className="cv-field"><span>Ask them</span><ul className="cv-ask"><li>Which services, and for which vehicles?</li><li>Do you have a tow truck? Which type?</li><li>Do you go to the customer? How far?</li><li>Which hours, and is this your number?</li><li>May we keep your details and call again?</li></ul></div>
              </div></div>
              <div className="cv-foot"><Btn variant="dark" icon="person_add" onClick={() => setAdding(true)}>Add someone I spoke to</Btn></div>
            </>
          ) : null}

          {panel.kind === "missing" ? (
            <>
              <Head title="Technicians to check" sub="What is saved for them makes the map wrong" onBack={() => setPanel({ kind: "list" })} />
              <div className="cv-scroll"><div className="cv-pad">
                {missing.length ? <FixList title="Not on the map" count={missing.length} note="Without a location they get no jobs and are left out of every number here." items={missing} sub={(item) => (item.source === "typed" ? [item.area, item.district].join(", ") : "No location saved")} action="Set shop" onAction={setShop} /> : null}
                {noJobs.length ? <FixList title="Get no jobs" count={noJobs.length} note="Dispatch offers them nothing with what is saved, so they are not counted on the map." items={noJobs} sub={(item) => whyNoJobs(item.blocked)} action="Open record" onAction={(item) => openRecord(item.id)} /> : null}
                {far.length ? <FixList title="Very large radius" count={far.length} note="Dispatch offers them jobs that far away. If they would not really go, ask them to lower it." items={far} sub={(item) => [`Goes ${item.radiusKm} km`, item.can.length ? null : "gets no jobs now"].filter(Boolean).join(" · ")} action="Open record" onAction={(item) => openRecord(item.id)}>
                  <span className="cv-limit">Point out above<span className="cv-step"><button type="button" aria-label="Lower limit" disabled={settings.isPending} onClick={() => settings.mutate({ usualRadiusKm: whole(set.usualRadiusKm - 5, 5, 500) })}>−</button><b>{set.usualRadiusKm} km</b><button type="button" aria-label="Higher limit" disabled={settings.isPending} onClick={() => settings.mutate({ usualRadiusKm: whole(set.usualRadiusKm + 5, 5, 500) })}>+</button></span></span>
                </FixList> : null}
                {guessed.length ? <FixList title="Shop not confirmed" count={guessed.length} note="The place they signed up from was replaced by where their phone was. Set the shop once and it stays." items={guessed} sub={(item) => `Last seen near ${item.area}`} action="Set shop" onAction={setShop} /> : null}
                {!missing.length && !guessed.length && !noJobs.length && !far.length ? <Empty icon="check_circle" title="Nothing to check" /> : null}
              </div></div>
            </>
          ) : null}
          {panel.kind === "place" ? (
            <>
              <Head title={panel.name} sub="Where is the shop?" onBack={() => { setPointing(null); setPanel({ kind: "missing" }); }} />
              <div className="cv-scroll"><div className="cv-pad"><Note icon="touch_app">{pointing ? "Tap again to move the point, then save." : "Tap the shop on the map. Zoom in for the exact place."}</Note></div></div>
              <div className="cv-foot"><Btn variant="dark" icon="check" disabled={!pointing || move.isPending} onClick={() => pointing && move.mutate({ id: panel.id, point: pointing })}>{move.isPending ? "Saving…" : "Save this place"}</Btn></div>
            </>
          ) : null}
        </aside>
      </div>
      {adding && area ? <AddProspectDialog place={{ ref: area.place.ref, name: area.place.name, district: area.district.name }} services={data.services} trucks={choices.truck.list.map((item) => item.value)} vehicles={choices.vehicle.list.map((item) => item.value)} startService={filters.service} onClose={() => setAdding(false)} /> : null}
      {traffic.measuredAt && timed && filters.hour == null ? <p className="cv-fine cv-stamp">Traffic measured {ago(traffic.measuredAt)} by {providerName(traffic.provider ?? "")} · numbers updated {ago(data.generatedAt)}</p> : null}
    </div>
  );
}

/** Technicians with the same thing to put right. */
function FixList({ title, count, note, items, sub, action, onAction, children }: { title: string; count: number; note: string; items: CoverageTechnician[]; sub: (item: CoverageTechnician) => string; action: string; onAction: (item: CoverageTechnician) => void; children?: ReactNode }) {
  return (
    <section className="cv-field cv-fix" aria-label={title}>
      <span>{title}<i>{count}</i></span>
      <p className="cv-fine">{note}</p>
      {children}
      {items.map((item) => <div key={String(item.id)} className="cv-person"><Who initials={initials(item.name)} name={item.name} sub={sub(item)} size="sm" /><Btn size="sm" onClick={() => onAction(item)}>{action}</Btn></div>)}
    </section>
  );
}

/** What the 25-minute view is based on, said plainly whenever something is missing. */
function TimeNotes({ data, view }: { data: CoverageData; view: CoverageView }) {
  const { settings, traffic } = data;
  return (
    <div className="cv-notes">
      {!view.timeKnown ? <Note tone="warn" icon="schedule">{data.work.measuringRoads || data.work.running ? "Road times are being measured. This takes a few minutes." : "No road times yet, so arrival cannot be worked out here."}</Note> : null}
      {!traffic.configured ? <Note tone="warn" icon="warning">No live traffic is connected. Times are real road times on an empty road, so arrivals will often be slower.</Note>
        : !view.trafficKnown ? <Note tone="warn" icon="warning">{view.filters.hour == null ? trafficProblem(traffic) : `Traffic at ${hourName(view.filters.hour)} has not been measured here yet.`} Times are on an empty road.</Note> : null}
      {settings.readyMinutes == null ? <Note tone="warn" icon="info">How long technicians take to accept and set off is not known yet{settings.readyMeasured.jobs ? ` (${settings.readyMeasured.jobs} of ${settings.readyMeasured.needed} jobs so far)` : ""}. Set it above, or it is measured from your next jobs.</Note>
        : !settings.readySetByAdmin ? <Note icon="info">Time to accept and set off is measured: {settings.readyMinutes} min, the middle of {plural(settings.readyMeasured.jobs, "job")}.</Note> : null}
    </div>
  );
}

function AreaRows({ view, status, target, days, onOpen }: { view: CoverageView; status: CoverageStatus; target: number; days: number; onOpen: (ref: string) => void }) {
  const [limit, setLimit] = useState(60);
  const timed = view.filters.mode === "time";
  const list = useMemo(() => view.scope.filter((item) => item.status === status).sort((a, b) => b.none - a.none || b.requests - a.requests || b.cells.length - a.cells.length || a.place.name.localeCompare(b.place.name)), [view, status]);
  if (!list.length) return <Empty icon="check_circle" title="None in this view" />;
  return (
    <>
      {list.slice(0, limit).map((item) => {
        const n = timed ? item.inTimeCount : item.hereCount;
        return (
          <button key={item.place.ref} type="button" className="cv-row" onClick={() => onOpen(item.place.ref)}>
            <div><b>{item.place.name}</b><span>{timed ? (item.hereCount ? [item.fastest == null ? null : `Fastest ${round(item.fastest)} min`, `${item.hereCount} can reach it`].filter(Boolean).join(" · ") : `${item.district.name} · no one can reach it`) : item.requests ? `${item.district.name} · ${plural(item.requests, "request")} in ${days} days${item.none ? `, ${item.none} with no technician` : ""}` : item.district.name}</span>
              <div className="cv-bar"><i className={`is-${item.status}`} style={{ width: `${item.need ? Math.min(100, (100 * n) / item.need) : 0}%` }} /></div></div>
            <div className="cv-num"><b>{n}{item.need == null ? null : <small> / {item.need}</small>}</b><span>{timed ? `in ${target} min` : "can reach"}</span></div>
          </button>
        );
      })}
      {list.length > limit ? <button type="button" className="cv-more" onClick={() => setLimit(limit + 120)}>Show more ({(list.length - limit).toLocaleString("en-IN")} left)</button> : null}
    </>
  );
}

function AreaPanel({ data, view, area, person, onBack, onTechnician, onService, onFind, onPlan }: {
  data: CoverageData; view: CoverageView; area: AreaView; person: string; onBack: () => void; onTechnician: (id: RecordId) => void; onService: (service: string) => void; onFind: () => void; onPlan: () => void;
}) {
  const { settings } = data, timed = view.filters.mode === "time", name = area.place.name, tone = area.status === "ok" ? undefined : area.status === "none" ? "bad" : "warn";
  const near = area.reach.slice(0, 6);
  const ids = timed && view.filters.hour == null ? area.here.slice(0, 6).map((item) => String(item.technician.id)).join(",") : "";
  // The exact time in this minute's traffic, for the few who matter for this place.
  const exact = useQuery({ queryKey: ["portal", "coverage", "arrivals", area.place.ref, ids, view.filters.who], queryFn: () => getArrivals({ lat: area.place.lat, lng: area.place.lng, ids, from: view.filters.who === "all" ? "base" : "live" }), enabled: ids !== "", staleTime: 120_000, refetchInterval: 180_000 });
  const exactOf = (id: RecordId) => exact.data?.rows.find((row) => String(row.technicianId) === String(id));
  const services = useMemo(() => data.services.map((key) => {
    const able = data.technicians.filter((item) => item.can.some((value) => value.startsWith(`${key}|`)));
    const one = buildView({ ...data, technicians: able, places: [area.place] }, { ...view.grid, cells: [], byPlace: new Map([[area.place.ref, []]]) }, { ...view.filters, service: key, truck: "", state: "", district: "", area: "" }, Date.parse(data.generatedAt)).areas[0];
    return { key, n: timed ? one?.inTimeCount ?? 0 : one?.hereCount ?? 0, status: one?.status ?? ("none" as CoverageStatus) };
  }), [data, view, area, timed]);
  const nudge = timed ? null : nudgeOf(area);
  const line = area.status === "ok" ? `${plural(timed ? area.inTimeCount : area.hereCount, person)} can ${timed ? `arrive in ${settings.targetMinutes} min. Enough to keep the promise.` : `reach ${name}. That is enough.`}`
    : !area.hereCount ? `No ${person} can reach ${name}.${area.add ? ` Add ${area.add}.` : ""}`
      : !timed ? `Only ${plural(area.hereCount, person)} can reach ${name}. Add ${area.add} more.`
        : !area.inTimeCount ? (area.fastest == null ? `${plural(area.hereCount, person)} can reach ${name}, but no road has been measured yet.` : `${plural(area.hereCount, person)} can reach ${name}, but the fastest takes ${round(area.fastest)} min.`)
          : area.need == null ? `${plural(area.inTimeCount, person)} can arrive in ${settings.targetMinutes} min, but none of them is usually on duty at ${hourName(view.hour)}.`
            : `${plural(area.inTimeCount, person)} can arrive in ${settings.targetMinutes} min. It needs about ${area.need}: add ${area.add} more.`;
  const inArea = area.cells.filter((cell) => (timed ? view.quick : view.cover)[cell.i] > 0).length / Math.max(1, area.cells.length);
  return (
    <>
      <Head title={name} sub={`${area.district.name}, ${area.district.state}`} pill={<Pill tone={STATUS[area.status].tone}>{STATUS[area.status].label}</Pill>} onBack={onBack} />
      <div className="cv-scroll"><div className="cv-pad">
        <Note tone={tone} icon={area.status === "ok" ? "check_circle" : "error"}>{line}</Note>
        {timed ? <TimeNotes data={data} view={view} /> : null}
        {timed ? (
          <>
            <Trio items={[[area.inTimeCount, "can arrive in time"], [area.fastest == null ? "—" : `${round(area.fastest)} min`, "fastest"], [pct(inArea, area.inTimeCount > 0), "of the area in time"]]} />
            <div className="cv-odds">
              <div><b>{pct(area.chance)}</b><span>chance that someone free arrives in time, {view.filters.who === "all" ? `at ${hourName(view.hour)}, from how often they were free in the last 4 weeks` : "right now"} (estimate)</span></div>
              <div><b>{area.arrivals ? pct(area.arrivedInTime / area.arrivals) : "—"}</b><span>{area.arrivals ? `really arrived in ${settings.targetMinutes} min: ${area.arrivedInTime} of ${plural(area.arrivals, "job")}, last ${data.demand.days} days` : `no arrivals here in the last ${data.demand.days} days`}</span></div>
            </div>
          </>
        ) : <Trio items={[[pct(inArea, area.hereCount > 0), "of the area reachable"], [area.requests, `requests, ${data.demand.days} days`], [area.none, "no technician found"]]} />}
        {area.prospects ? <Link className="cv-here" to={at("/admin/prospects", { state: area.district.state, district: area.district.name, area: name })}><Icon name="call" />{plural(area.prospects, "prospect")} in {name}<Icon name="chevron_right" /></Link> : null}
        <div className="cv-field"><span>{timed ? `Can arrive in ${settings.targetMinutes} min, by service` : "Can reach it, by service"}</span>
          <div className="cv-cells">{services.map((item) => <button key={item.key} type="button" aria-label={`${service(item.key)}: ${item.n}, ${STATUS[item.status].label}`} className={cn("cv-cell", `is-${item.status}`, view.filters.service === item.key && "is-cur")} onClick={() => onService(view.filters.service === item.key ? "" : item.key)}><i aria-hidden="true" />{service(item.key)}<b>{item.n}</b></button>)}</div>
        </div>
        {nudge ? <Note icon="lightbulb">If {nudge.technician.name} goes {Math.ceil(nudge.km)} km instead of {nudge.technician.radiusKm}, they reach {name} too.</Note> : null}
        <div className="cv-field"><span>{area.hereCount ? "Closest technicians" : "Closest to reaching it"}</span>
          {near.map((item) => {
            const live = exactOf(item.technician.id), total = live?.driveMinutes == null ? item.minutes : live.driveMinutes + (settings.readyMinutes ?? 0), late = timed && (total == null || total > settings.targetMinutes);
            return (
              <button key={String(item.technician.id)} type="button" className="cv-person" onClick={() => onTechnician(item.technician.id)}>
                <Who initials={initials(item.technician.name)} name={item.technician.name} size="sm" sub={item.inRadius ? [timed && total != null ? `${round(total)} min${live?.driveMinutes != null && live.trafficAware ? " in traffic now" : ""}` : null, `${item.km.toFixed(1)} km away`, `goes ${item.technician.radiusKm} km${item.technician.radiusSet ? "" : " (not set)"}`].filter(Boolean).join(" · ") : `Goes ${item.technician.radiusKm} km · ${(item.km - item.technician.radiusKm).toFixed(1)} km short`} />
                <Pill tone={!item.inRadius ? "" : late ? "warn" : "ok"}>{!item.inRadius ? "Too far" : timed ? (late ? "Too slow" : "In time") : "Reaches"}</Pill>
              </button>
            );
          })}
          {!near.length ? <p className="cv-fine">No technician matches these filters.</p> : null}
        </div>
      </div></div>
      <div className="cv-foot"><Btn variant="dark" icon="person_search" onClick={onFind}>Find technicians here</Btn><Btn onClick={onPlan}>Try one here</Btn></div>
    </>
  );
}

function TechnicianPanel({ data, view, item, onBack, onOpen }: { data: CoverageData; view: CoverageView; item: PlacedTechnician; onBack: () => void; onOpen: () => void }) {
  const { technician } = item, timed = view.filters.mode === "time";
  const { reached, only, quick } = useMemo(() => servedBy(data, view, item), [data, view, item]);
  const state = { free: "On duty, free", duty: "On duty, not taking jobs", job: "On a job", off: "Offline" }[technician.now];
  return (
    <>
      <Head title={technician.name} sub={[technician.owner, technician.area, technician.district].filter(Boolean).join(" · ")} onBack={onBack} />
      <div className="cv-scroll"><div className="cv-pad">
        <Trio items={[[`${technician.radiusKm} km`, technician.radiusSet ? "service radius" : "radius not set, default used"], [reached.length, "areas reached"], timed ? [quick.length, `in ${data.settings.targetMinutes} min`] : [only.length, "where they are the only one"]]} />
        {technician.baseSource === "last_seen" ? <Note tone="warn" icon="location_off">Their shop is not confirmed. This is where they were last seen.</Note> : null}
        <Note tone={only.length ? "warn" : undefined} icon="info">{only.length ? `The only one reaching ${only.slice(0, 3).map((area) => area.place.name).join(", ")}${only.length > 3 ? ` and ${only.length - 3} more` : ""}. If they stop, we lose ${only.length === 1 ? "it" : "them"}.` : "Every place they reach has someone else too."}</Note>
        {technician.radiusSet && technician.radiusKm > data.settings.usualRadiusKm ? <Note tone="warn" icon="radar">{technician.radiusKm} km is very far. Dispatch offers them jobs anywhere in it, and the map counts all of it as served.</Note> : null}
        {!technician.radiusSet ? <Note tone="warn" icon="warning">They have not set how far they go, so dispatch offers them jobs at any distance.</Note> : null}
        <KV rows={[["Right now", state], ["Seen", technician.liveAt ? ago(technician.liveAt) : "never"], ["Vehicles", [...new Set(technician.can.map((key) => key.split("|")[1]))].map(vehicleName).join(", ") || "—"], ...(technician.trucks.length ? [["Tow trucks", technician.trucks.map(truckName).join(", ")] as [ReactNode, ReactNode]] : [])]} />
        <div className="cv-field"><span>Services they can be offered</span><span className="pp-svc">{[...new Set(technician.can.map((key) => key.split("|")[0]))].map((key) => <span key={key}>{service(key)}</span>)}</span>{!technician.can.length ? <p className="cv-fine">None: dispatch would not offer them any job with what they have set up.</p> : null}</div>
      </div></div>
      <div className="cv-foot"><Btn variant="dark" onClick={onOpen}>Open record</Btn></div>
    </>
  );
}

function PlanPanel({ data, view, point, radius, person, onRadius, onBack, onFind }: { data: CoverageData; view: CoverageView; point: LatLng; radius: number; person: string; onRadius: (km: number) => void; onBack: () => void; onFind: (ref: string) => void }) {
  const timed = view.filters.mode === "time";
  const gain = useMemo(() => gainOf(data, view, point, radius), [data, view, point, radius]);
  const near = useMemo(() => view.areas.reduce<{ area: AreaView; d: number } | null>((best, area) => { const d = (area.place.lat - point.lat) ** 2 + (area.place.lng - point.lng) ** 2; return !best || d < best.d ? { area, d } : best; }, null)?.area ?? null, [view, point]);
  const cells = view.cells.length, after = cells ? view.percent + gain.cells.length / cells : 0;
  return (
    <>
      <Head title={near ? `Near ${near.place.name}` : "A new technician"} sub={near ? `${near.district.name}, ${near.district.state}` : undefined} onBack={onBack} />
      <div className="cv-scroll"><div className="cv-pad">
        <Note icon="touch_app"><b>One more {person}.</b> Tap the map to move them. Nothing is saved: this is only to see the effect.</Note>
        {timed ? <TimeNotes data={data} view={view} /> : null}
        <label className="cv-range"><span>Service radius<b>{radius} km</b></span><input type="range" min={2} max={60} step={1} value={radius} aria-label="Service radius in kilometres" onChange={(event) => onRadius(Number(event.target.value))} /></label>
        <div className="cv-from"><div><b>{pct(view.percent, allServed(view))}</b>{timed ? `in ${data.settings.targetMinutes} min now` : "reachable now"}</div><Icon name="arrow_forward" /><div><b>{pct(after)}</b>with this technician</div></div>
        <Trio items={[[gain.places.length, "areas gain cover"], [gain.none, `missed requests (${data.demand.days} days) in reach`]]} />
        <div className="cv-field"><span>New places reached</span><p className="cv-places">{gain.places.length ? gain.places.slice(0, 40).join(", ") + (gain.places.length > 40 ? ` and ${gain.places.length - 40} more` : "") : timed ? "Every place they could reach in time already has a technician in time." : "Every place in this circle already has a technician."}</p></div>
      </div></div>
      <div className="cv-foot">{near ? <Btn variant="dark" icon="person_search" onClick={() => onFind(near.place.ref)}>Find technicians here</Btn> : null}<Btn onClick={onBack}>Done</Btn></div>
    </>
  );
}
