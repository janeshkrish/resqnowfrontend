import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { LoadingLine } from "@/components/loading/LoadingLine";
import { DirectionsButton, FilterChips, Segmented } from "@/components/radar/RadarParts";
import { searchLocations, type LocationSearchResult } from "@/lib/geo";
import {
  TRIP_PLUGS,
  acKwFromHours,
  clockText,
  durationText,
  googleMapsTripUrl,
  pctText,
  searchEvModels,
  vehicleSummary,
  type EvModel,
  type TripPlace,
  type TripPrefs,
  type TripRequest,
  type TripResult,
  type TripVehicle,
  tripNotes,
  tripVerdict,
} from "@/lib/evTrip";
import { cn } from "@/lib/utils";

// "Will I make it?" on the radar's Chargers tab: the driver says where they're going and what
// their dashboard shows; the server checks the road, today's traffic and the chargers on the way.

const OPEN_EV_DATA = { label: "Open EV Data", url: "https://github.com/KilowattApp/open-ev-data" };

function useDebounced<T>(value: T, ms: number) {
  const [current, setCurrent] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setCurrent(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return current;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function PageHead({ title, sub, onBack, backLabel, onClose }: { title: string; sub?: string; onBack: () => void; backLabel: string; onClose?: () => void }) {
  return (
    <div className="rqr-lh">
      <button type="button" className="rqr-icon rq-press" aria-label={backLabel} onClick={onBack}><MaterialSymbol name="arrow_back" /></button>
      <div className="rqr-sh__t">
        <h2 className="pj">{title}</h2>
        {sub ? <p>{sub}</p> : null}
      </div>
      {onClose ? <button type="button" className="rqr-icon rq-press" aria-label="Close trip check" onClick={onClose}><MaterialSymbol name="close" /></button> : null}
    </div>
  );
}

/**
 * A number set by sliding or tapping − / +, never typed. Until it's touched it shows "Set" and
 * counts as not given, so nobody checks a trip with a value they never chose.
 */
function Dial({ label, name, value, onChange, min, max, step, bump, start, unit }: {
  label: string;
  /** What a screen reader calls it, e.g. "Battery now in percent". */
  name: string;
  value: number | null;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  /** How much one tap on − / + moves it. */
  bump: number;
  /** Where the slider sits before it's touched. */
  start: number;
  unit: string;
}) {
  const shown = value ?? start;
  const decimals = step < 1 ? 1 : 0;
  const set = (next: number) => onChange(Number(clamp(next, min, max).toFixed(decimals)));
  return (
    <div className={cn("rqr-dial", value === null && "is-unset")}>
      <div className="rqr-dial__top">
        <span className="rqr-field__l">{label}</span>
        <output className="rqr-dial__v" aria-hidden="true">{value === null ? "Set" : <>{value}<small>{unit}</small></>}</output>
      </div>
      <div className="rqr-dial__row">
        <button type="button" className="rqr-dial__b rq-press" aria-label={`Less ${name.toLowerCase()}`} onClick={() => set(shown - bump)}>−</button>
        <input
          type="range"
          aria-label={name}
          aria-valuetext={value === null ? "Not set" : `${value} ${unit}`}
          min={min}
          max={max}
          step={step}
          value={shown}
          onChange={(event) => set(Number(event.target.value))}
        />
        <button type="button" className="rqr-dial__b rq-press" aria-label={`More ${name.toLowerCase()}`} onClick={() => set(shown + bump)}>+</button>
      </div>
    </div>
  );
}

// ---------- Where to ----------

function DestinationPicker({ value, onChange }: { value: TripPlace | null; onChange: (place: TripPlace | null) => void }) {
  const [text, setText] = useState("");
  const query = useDebounced(text.trim(), 300);
  const results = useQuery({
    queryKey: ["trip", "places", query],
    queryFn: ({ signal }) => searchLocations(query, 6, { signal }),
    enabled: query.length >= 2 && !value,
    staleTime: 5 * 60_000,
    retry: false,
  });
  if (value) {
    return (
      <div className="rqr-picked">
        <MaterialSymbol name="flag" />
        <span className="rqr-picked__t">{value.label}</span>
        <button type="button" className="rqr-link rq-press" onClick={() => onChange(null)} aria-label={`Change destination ${value.label}`}>Change</button>
      </div>
    );
  }
  const list: LocationSearchResult[] = results.data ?? [];
  return (
    <div className="rqr-search">
      <span className="rqr-input">
        <MaterialSymbol name="search" />
        <input type="search" enterKeyHint="search" autoComplete="off" aria-label="Where to?" placeholder="Search a place or address" value={text} onChange={(event) => setText(event.target.value)} />
      </span>
      {query.length >= 2 ? (
        <ul className="rqr-results" aria-label="Places found">
          {results.isFetching && !list.length ? <li className="rqr-results__msg"><LoadingLine inline /> Searching…</li> : null}
          {results.isError ? <li className="rqr-results__msg">Couldn’t search places. Try again.</li> : null}
          {!results.isFetching && results.isSuccess && !list.length ? <li className="rqr-results__msg">No place found. Try a nearby town or landmark.</li> : null}
          {list.map((place) => (
            <li key={place.id ?? place.label}>
              <button type="button" className="rq-press" onClick={() => { onChange({ lat: place.lat, lng: place.lng, label: place.name || place.label }); setText(""); }}>
                <MaterialSymbol name="location_on" />
                <span><b>{place.name || place.label}</b><small>{place.address}</small></span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// ---------- Your car ----------

/** Plugs picked to start with, before the driver changes them. */
const DEFAULT_PLUGS: Record<TripVehicle["kind"], string[]> = { car: ["CCS2", "Type 2"], "two-wheeler": ["Home socket"] };
const FAST_KW = ["30", "50", "100"];
const CHARGE_HOURS = ["3", "4", "5", "6", "8"];

const fromModel = (model: EvModel): TripVehicle => ({
  modelId: model.id,
  name: model.name,
  kind: model.kind,
  batteryKWh: model.batteryKWh,
  plugs: model.plugs,
  maxDcKW: model.maxDcKW,
  maxAcKW: model.maxAcKW,
});

function CarPicker({ value, onChange }: { value?: TripVehicle; onChange: (vehicle: TripVehicle) => void }) {
  const [editing, setEditing] = useState(!value);
  const [manual, setManual] = useState(false);
  const [text, setText] = useState("");
  const query = useDebounced(text.trim(), 300);
  const models = useQuery({
    queryKey: ["trip", "ev-models", query],
    queryFn: ({ signal }) => searchEvModels(query, signal),
    enabled: editing && !manual && query.length >= 2,
    staleTime: 60 * 60_000,
    retry: false,
  });
  const saved = value && !value.modelId ? value : undefined;
  const [kind, setKindState] = useState<TripVehicle["kind"]>(saved?.kind ?? "car");
  const [battery, setBattery] = useState<number | null>(saved?.batteryKWh ?? null);
  const [plugs, setPlugs] = useState<Set<string>>(() => new Set(saved ? saved.plugs : DEFAULT_PLUGS.car));
  const [plugsTouched, setPlugsTouched] = useState(Boolean(saved));
  const [fast, setFast] = useState(saved?.maxDcKW && FAST_KW.includes(String(saved.maxDcKW)) ? String(saved.maxDcKW) : "");
  const [hours, setHours] = useState(saved?.kind === "two-wheeler" && saved.batteryKWh && saved.maxAcKW ? String(Math.round(saved.batteryKWh / saved.maxAcKW)) : "");
  const setKind = (next: TripVehicle["kind"]) => {
    setKindState(next);
    setBattery(null);
    if (!plugsTouched) setPlugs(new Set(DEFAULT_PLUGS[next]));
  };

  if (value && !editing) {
    return (
      <div className="rqr-car">
        <span className="rqr-car__ic" aria-hidden="true"><MaterialSymbol name={value.kind === "two-wheeler" ? "two_wheeler" : "directions_car"} /></span>
        <span className="rqr-car__t">
          <b>{value.name || (value.kind === "two-wheeler" ? "My two-wheeler" : "My car")}</b>
          <small>{vehicleSummary(value)}</small>
        </span>
        <button type="button" className="rqr-link rq-press" onClick={() => setEditing(true)} aria-label="Change your car">Change</button>
      </div>
    );
  }

  const twoWheeler = kind === "two-wheeler";
  const manualReady = battery !== null && battery > 0 && plugs.size > 0 && (!twoWheeler || Boolean(hours));
  const useManual = () => {
    if (!manualReady) return;
    onChange({
      kind,
      batteryKWh: battery!,
      plugs: TRIP_PLUGS.filter((plug) => plugs.has(plug)),
      maxDcKW: !twoWheeler && fast ? Number(fast) : undefined,
      maxAcKW: twoWheeler ? acKwFromHours(battery!, Number(hours)) : undefined,
    });
    setEditing(false);
  };

  if (manual) {
    return (
      <div className="rqr-carform">
        <Segmented<TripVehicle["kind"]> label="Vehicle type" value={kind} onChange={setKind} options={[{ id: "car", label: "Car" }, { id: "two-wheeler", label: "Two-wheeler" }]} />
        <Dial
          label="Battery size"
          name="Battery size in kWh"
          value={battery}
          onChange={setBattery}
          unit="kWh"
          {...(twoWheeler ? { min: 1, max: 8, step: 0.1, bump: 0.1, start: 3 } : { min: 10, max: 120, step: 0.5, bump: 0.5, start: 30 })}
        />
        <span className="rqr-field__h">On the brochure or in your {twoWheeler ? "scooter’s" : "car’s"} app.</span>
        <div className="rqr-field">
          <span className="rqr-field__l">Plug it charges with</span>
          <FilterChips label="Plug it charges with" options={TRIP_PLUGS.map((plug) => ({ id: plug, label: plug }))} active={plugs} onToggle={(plug) => {
            setPlugsTouched(true);
            setPlugs((current) => {
              const next = new Set(current);
              if (next.has(plug)) next.delete(plug); else next.add(plug);
              return next;
            });
          }} />
          <span className="rqr-field__h">{twoWheeler ? "Most scooters charge from a home socket." : "Most Indian cars use CCS2 for fast charging and Type 2 for slow."}</span>
        </div>
        {twoWheeler ? (
          <div className="rqr-field">
            <span className="rqr-field__l">A full charge at home takes</span>
            <Segmented label="A full charge at home takes" value={hours} onChange={setHours} options={CHARGE_HOURS.map((h) => ({ id: h, label: `${h} h` }))} />
            <span className="rqr-field__h">This tells us how fast it charges at a charging point too.</span>
          </div>
        ) : (
          <div className="rqr-field">
            <span className="rqr-field__l">Fastest charging it takes</span>
            <Segmented label="Fastest charging it takes" value={fast} onChange={setFast} options={[{ id: "", label: "Not sure" }, ...FAST_KW.map((kw) => ({ id: kw, label: `${kw} kW` }))]} />
          </div>
        )}
        <div className="rqr-row2">
          <button type="button" className="rqr-btn is-soft rq-press" onClick={() => setManual(false)}>Search instead</button>
          <button type="button" className="rqr-btn is-ink rq-press" disabled={!manualReady} onClick={useManual}>Use these details</button>
        </div>
      </div>
    );
  }

  const list = models.data?.models ?? [];
  return (
    <div className="rqr-search">
      <span className="rqr-input">
        <MaterialSymbol name="directions_car" />
        <input type="search" autoComplete="off" aria-label="Search your car" placeholder="Search your car, e.g. MG ZS EV" value={text} onChange={(event) => setText(event.target.value)} />
      </span>
      {query.length >= 2 ? (
        <ul className="rqr-results" aria-label="Cars found">
          {models.isFetching && !list.length ? <li className="rqr-results__msg"><LoadingLine inline /> Searching…</li> : null}
          {models.isError ? <li className="rqr-results__msg">Car list is unavailable right now. Enter your car’s details instead.</li> : null}
          {!models.isFetching && models.isSuccess && !list.length ? <li className="rqr-results__msg">Not in the list yet. Enter your car’s details instead.</li> : null}
          {list.map((model) => (
            <li key={model.id}>
              <button type="button" className="rq-press" onClick={() => { onChange(fromModel(model)); setEditing(false); setText(""); }}>
                <MaterialSymbol name={model.kind === "two-wheeler" ? "two_wheeler" : "directions_car"} />
                <span><b>{model.name}</b><small>{[model.detail, vehicleSummary(fromModel(model))].filter(Boolean).join(" · ")}</small></span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <button type="button" className="rqr-link rqr-carlink rq-press" onClick={() => setManual(true)}>My car isn’t listed — enter its details</button>
      {value ? <button type="button" className="rqr-link rqr-carlink rq-press" onClick={() => setEditing(false)}>Keep {value.name || "my saved car"}</button> : null}
    </div>
  );
}

// ---------- The form ----------

export function TripForm({ fromLabel, origin, prefs, pending, error, onSubmit, onBack, initial }: {
  fromLabel: string;
  origin: { lat: number; lng: number } | null;
  prefs: TripPrefs;
  pending: boolean;
  error?: string | null;
  onSubmit: (request: TripRequest, prefs: TripPrefs) => void;
  onBack: () => void;
  initial?: TripRequest;
}) {
  const formId = useId();
  const [to, setTo] = useState<TripPlace | null>(initial?.to ?? null);
  const [chargePct, setCharge] = useState<number | null>(initial?.chargePct ?? null);
  const [rangeKm, setRange] = useState<number | null>(initial?.rangeKm ?? null);
  const [vehicle, setVehicle] = useState<TripVehicle | undefined>(initial?.vehicle ?? prefs.vehicle);
  const [reserve, setReserve] = useState(String(initial?.reservePct ?? prefs.reservePct));
  const [chargeTo, setChargeTo] = useState(String(initial?.chargeToPct ?? prefs.chargeToPct));

  const problems = useMemo(() => (origin ? [] : ["Turn on location so we know where you’re starting."]), [origin]);
  const twoWheeler = vehicle?.kind === "two-wheeler";
  const ready = Boolean(origin && to && vehicle && chargePct && rangeKm) && !problems.length;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready || pending) return;
    const nextPrefs: TripPrefs = { vehicle, reservePct: Number(reserve), chargeToPct: Number(chargeTo) };
    onSubmit({
      from: { lat: origin!.lat, lng: origin!.lng, label: fromLabel },
      to: to!,
      chargePct: chargePct!,
      rangeKm: rangeKm!,
      reservePct: Number(reserve),
      chargeToPct: Number(chargeTo),
      vehicle: vehicle!,
    }, nextPrefs);
  };

  return (
    <form className="rqr-trip" aria-label="Will I make it?" onSubmit={submit} id={formId} noValidate>
      <PageHead title="Will I make it?" sub="Live traffic and chargers on your way" onBack={onBack} backLabel="Back to chargers" />

      <div className="rqr-route">
        <div className="rqr-route__from"><MaterialSymbol name="my_location" /><span><small>From</small>{fromLabel}</span></div>
        <div className="rqr-route__to">
          <span className="rqr-field__l">Where to?</span>
          <DestinationPicker value={to} onChange={setTo} />
        </div>
      </div>

      <h3 className="rqr-h3">Your battery now</h3>
      <Dial label="Battery" name="Battery now in percent" value={chargePct} onChange={setCharge} min={1} max={100} step={1} bump={1} start={50} unit="%" />
      <Dial
        label="Range shown"
        name="Range your car shows in km"
        value={rangeKm}
        onChange={setRange}
        unit="km"
        {...(twoWheeler ? { min: 5, max: 250, step: 1, bump: 5, start: 80 } : { min: 5, max: 700, step: 1, bump: 5, start: 200 })}
      />
      <p className="rqr-field__h rqr-trip__hint">Slide or tap − / + to match your dashboard now. The range it shows already knows how you’ve been driving.</p>

      <h3 className="rqr-h3">Your car</h3>
      <CarPicker value={vehicle} onChange={setVehicle} />

      <h3 className="rqr-h3">How you charge</h3>
      <div className="rqr-field">
        <span className="rqr-field__l">Arrive with at least</span>
        <Segmented label="Arrive with at least" value={reserve} onChange={setReserve} options={["10", "15", "20"].map((v) => ({ id: v, label: `${v}%` }))} />
      </div>
      <div className="rqr-field">
        <span className="rqr-field__l">Charge up to at each stop</span>
        <Segmented label="Charge up to at each stop" value={chargeTo} onChange={setChargeTo} options={["80", "90", "100"].map((v) => ({ id: v, label: `${v}%` }))} />
      </div>

      {problems.length ? <p className="rqr-formerr" role="alert">{problems[0]}</p> : null}
      {error ? <p className="rqr-formerr" role="alert">{error}</p> : null}

      <button type="submit" className="rqr-btn is-ink is-block rq-press rqr-trip__go" disabled={!ready || pending} aria-busy={pending || undefined}>
        {pending ? <><LoadingLine inline />Checking traffic and chargers…</> : <><MaterialSymbol name="electric_car" />Check my trip</>}
      </button>
      <p className="rqr-src">We check the road, today’s traffic and chargers that take your plug with TomTom, when you tap. Car details from{" "}
        <a href={OPEN_EV_DATA.url} target="_blank" rel="noopener noreferrer">{OPEN_EV_DATA.label}</a> or what you enter. Saved on this phone only.</p>
    </form>
  );
}

// ---------- The answer ----------

function StopItem({ stop, index }: { stop: TripStop; index: number }) {
  const plug = [stop.plug.type, stop.plug.current, `${stop.plug.kw} kW`].filter(Boolean).join(" · ");
  return (
    <li className="rqr-tl__stop">
      <span className="rqr-tl__dot is-stop" aria-hidden="true"><MaterialSymbol name="ev_charger" /></span>
      <div className="rqr-tl__body">
        <div className="rqr-tl__row">
          <span className="rqr-tl__t">
            <small>Stop {index + 1} · at {stop.atKm} km{stop.detourMinutes > 0 ? ` · ${stop.detourMinutes} min off the road` : ""}</small>
            <b>{stop.name}</b>
          </span>
          <DirectionsButton href={`https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}`} name={stop.name} />
        </div>
        <p className="rqr-tl__plug">{plug}</p>
        <p className="rqr-tl__charge">Arrive {pctText(stop.arrivePct)} <MaterialSymbol name="arrow_forward" /> charge to {pctText(stop.leavePct)} · about {durationText(stop.chargeMinutes)}</p>
        {stop.live ? (
          <p className={cn("rqr-tl__live", stop.live.available > 0 ? "is-free" : "is-busy")}><MaterialSymbol name="bolt" />{stop.live.available} of {stop.live.total} {stop.plug.type} free now</p>
        ) : (
          <p className="rqr-tl__live"><MaterialSymbol name="info" />Free or busy isn’t shared. {stop.phone ? <a href={`tel:${stop.phone}`}>Call before you go</a> : "Check before you go."}</p>
        )}
      </div>
    </li>
  );
}

type TripStop = TripResult["stops"][number];

export function TripResultView({ result, request, refreshing, error, onEdit, onClose, onRefresh, onAdjust }: {
  result: TripResult;
  request: TripRequest;
  refreshing: boolean;
  error?: string | null;
  onEdit: () => void;
  onClose: () => void;
  onRefresh: () => void;
  /** Check again with one setting changed, e.g. a bigger reserve for a fast highway. */
  onAdjust: (patch: Partial<TripRequest>) => void;
}) {
  const verdict = tripVerdict(result);
  const notes = tripNotes(result, request);
  const toLabel = result.to.label || "your destination";
  return (
    <section className="rqr-trip" aria-label={`Trip to ${toLabel}`}>
      <PageHead title={`To ${toLabel}`} sub={`Checked ${clockText(result.checkedAt)} · live traffic`} onBack={onEdit} backLabel="Change trip" onClose={onClose} />

      <div className={cn("rqr-verdict", `is-${verdict.tone}`)} role="status">
        <MaterialSymbol name={verdict.icon} />
        <div><b className="pj">{verdict.title}</b>{verdict.sub ? <span>{verdict.sub}</span> : null}</div>
      </div>

      <dl className="rqr-stats">
        <div><dt>Distance</dt><dd>{Math.round(result.distanceKm)} km</dd></div>
        <div><dt>Driving</dt><dd>{durationText(result.driveMinutes)}</dd></div>
        <div><dt>{result.status === "unreachable" ? "Traffic" : "Charging"}</dt><dd>{result.status === "unreachable" ? (result.trafficDelayMinutes ? `+${durationText(result.trafficDelayMinutes)}` : "Clear") : result.chargeMinutes ? durationText(result.chargeMinutes) : "None"}</dd></div>
      </dl>
      {result.status !== "unreachable" && result.trafficDelayMinutes > 0 ? <p className="rqr-trip__traffic"><MaterialSymbol name="schedule" />Includes {durationText(result.trafficDelayMinutes)} of traffic on the way right now.</p> : null}

      {notes.length ? (
        <ul className="rqr-notes" aria-label="Good to know">
          {notes.map((note) => (
            <li key={note.id} className={cn("rqr-note", `is-${note.id}`)}>
              <MaterialSymbol name={note.id === "hills" ? "info" : "warning"} />
              <span>
                {note.text}
                {note.action ? (
                  <button type="button" className="rqr-link rq-press" disabled={refreshing} onClick={() => onAdjust(note.action!.patch)}>{note.action.label}</button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {result.status === "unreachable" ? (
        <div className="rqr-help">
          <img src="/images/home/services/ev-charging.webp" alt="" loading="lazy" />
          <div>
            <b>Need a charge on the way?</b>
            <span>A ResQNow van can bring a charge to you.</span>
            <Link to="/request-service/ev-charging/ev" className="rqr-btn is-red rq-press">Ask for mobile charging</Link>
          </div>
        </div>
      ) : null}

      <div className="rqr-actions">
        <a href={googleMapsTripUrl(result)} target="_blank" rel="noopener noreferrer" className={cn("rqr-btn rq-press", result.status === "unreachable" ? "is-soft" : "is-ink")} aria-label={`Start the trip to ${toLabel} in Google Maps`}>
          <MaterialSymbol name="navigation" />Start in Google Maps
        </a>
        <button type="button" className="rqr-btn is-soft rq-press" onClick={onRefresh} disabled={refreshing} aria-label="Check the trip again with live traffic">
          {refreshing ? <LoadingLine inline /> : <MaterialSymbol name="refresh" />}Check again
        </button>
      </div>

      {error ? <p className="rqr-formerr" role="alert">{error}</p> : null}

      <ol className="rqr-tl" aria-label="Your trip">
        <li>
          <span className="rqr-tl__dot" aria-hidden="true"><MaterialSymbol name="my_location" /></span>
          <div className="rqr-tl__body"><span className="rqr-tl__t"><small>Start</small><b>{result.from.label || "Your location"}</b></span><p className="rqr-tl__charge">{pctText(request.chargePct)} battery · {request.rangeKm} km shown</p></div>
        </li>
        {result.stops.map((stop, index) => <StopItem key={stop.id} stop={stop} index={index} />)}
        {result.status === "unreachable" ? (
          <li>
            <span className="rqr-tl__dot is-no" aria-hidden="true"><MaterialSymbol name="warning" /></span>
            <div className="rqr-tl__body">
              <span className="rqr-tl__t"><small>Around {Math.round(result.runsOutAtKm ?? 0)} km</small><b>Battery would run out</b></span>
              <p className="rqr-tl__charge">It reaches {pctText(result.reservePct)} at about {Math.round(result.reserveAtKm ?? 0)} km.</p>
            </div>
          </li>
        ) : null}
        <li>
          <span className={cn("rqr-tl__dot", result.status === "unreachable" ? "is-muted" : "is-end")} aria-hidden="true"><MaterialSymbol name="flag" /></span>
          <div className="rqr-tl__body">
            <span className="rqr-tl__t"><small>{Math.round(result.distanceKm)} km{result.arriveAt ? ` · ${clockText(result.arriveAt)}` : ""}</small><b>{toLabel}</b></span>
            {result.arrivePct !== undefined ? <p className="rqr-tl__charge">Arrive with about {pctText(result.arrivePct)}</p> : null}
          </div>
        </li>
      </ol>

      <p className="rqr-src">
        Route and live traffic from TomTom.{result.sources.chargers ? " Chargers on the way from TomTom; free or busy only where the charging company shares it live." : ""}{" "}
        Battery use comes from the range your car showed{notes.some((note) => note.id === "hills") ? `, with hills from TomTom’s elevation data (estimated for a vehicle of about ${result.energy?.weightKg} kg with people on board)` : ""}. Charging times are estimates{result.vehicle.curveUsed ? " from your car’s charging curve" : ""}.
        {result.sources.specs ? <> Car details from <a href={OPEN_EV_DATA.url} target="_blank" rel="noopener noreferrer">{OPEN_EV_DATA.label}</a>.</> : null}
      </p>
    </section>
  );
}

/** The trip entry on the Chargers tab. */
export function TripCta({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className="rqr-tripcta rq-press" onClick={onOpen}>
      <span className="rqr-tripcta__ic" aria-hidden="true"><MaterialSymbol name="electric_car" /></span>
      <span className="rqr-tripcta__t"><b>Will I make it?</b><small>Check a trip with live traffic and chargers</small></span>
      <MaterialSymbol name="chevron_right" className="rqr-tripcta__chev" />
    </button>
  );
}

/** The trip entry as the first chip in the Chargers filter row, so the cards keep their room. */
export function TripChip({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className="rqr-fchip rqr-fchip--trip rq-press" onClick={onOpen} aria-label="Will I make it? Check a trip">
      <MaterialSymbol name="electric_car" />Will I make it?
    </button>
  );
}
