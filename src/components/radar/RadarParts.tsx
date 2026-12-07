import { forwardRef, useEffect, useRef, useState, type ForwardedRef, type ReactNode } from "react";
import { Link } from "react-router-dom";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { cn } from "@/lib/utils";
import { plural, splitUnit } from "./radarModel";

export type Logo = { logo?: string | null; photo?: string | null; initials: string };

/** A brand logo, the technician's own photo, or their initials when there is neither. */
export function LogoTile({ logo, photo, initials, size = "md", round = false }: Logo & { size?: "md" | "lg"; round?: boolean }) {
  const [failed, setFailed] = useState(false);
  const src = failed ? null : logo || photo || null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "rqr-logo",
        size === "lg" && "rqr-logo--lg",
        round && "rqr-logo--round",
        src && logo && "rqr-logo--brand",
        src && !logo && "rqr-logo--photo",
      )}
    >
      {src ? <img src={src} alt="" loading="lazy" draggable={false} onError={() => setFailed(true)} /> : initials}
    </span>
  );
}

export type TechnicianView = Logo & {
  id: string;
  name: string;
  sub: string;
  rating: string;
  jobs: number;
  etaMinutes: number;
  km: string;
  services: string[];
  vehicles: Array<{ label: string; icon: string }>;
};

export type Status = { text: string; tone: "open" | "closed" | "none" };

export type StationView = Logo & {
  id: string;
  name: string;
  sub?: string;
  status: Status;
  km: string;
  directionsUrl: string;
  /** The map pin comes from OpenStreetMap and may be slightly off. */
  approximate?: boolean;
};

/** One kind of plug at a charger. Power and count are null when the source doesn't list them. */
export type EvPlug = { type: string; current?: "AC" | "DC"; kw: number | null; count: number | null };

export type EvView = StationView & {
  /** Where the charger is, e.g. the building or mall it sits in. */
  area?: string;
  kw: string | null;
  kwValue: number | null;
  fast: boolean;
  /** AC or DC for the fastest plug, when known. */
  current?: "AC" | "DC";
  connectors: string[];
  plugs: EvPlug[];
  chargingTypes: string[];
  points: number | null;
  isOpen?: boolean;
  hours?: string;
  /** Free points right now, only when the charging company shares it live. */
  live: { free: number; total: number } | null;
  driveMinutes: number | null;
  address?: string;
  phone?: string;
};

export type FuelView = StationView & {
  area?: string;
  address?: string;
  phone?: string;
  hours?: string;
  prices: Array<{ label: string; value: string; change: number | null }>;
};

export type RowView = Logo & { id: string; name: string; meta: string; value: string; valueSub: string; hot?: boolean; round?: boolean };

const kwText = (kw: number) => (Number.isInteger(kw) ? String(kw) : kw.toFixed(1));

export function StatusDot({ status, className }: { status: Status; className?: string }) {
  return (
    <span className={cn("rqr-status", `is-${status.tone}`, className)}>
      <i aria-hidden="true" />
      {status.text}
    </span>
  );
}

/** A round directions button that opens Google Maps in a new tab. */
export function DirectionsButton({ href, name, size = "md" }: { href: string; name: string; size?: "md" | "lg" }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("rqr-go rq-press", size === "lg" && "rqr-go--lg")}
      aria-label={`Directions to ${name} in Google Maps`}
      onClick={(event) => event.stopPropagation()}
    >
      <MaterialSymbol name="directions" />
    </a>
  );
}

function Value({ value, unit, fast }: { value: string; unit: string; fast?: boolean }) {
  return (
    <span className={cn("rqr-val", fast && "is-fast")}>
      <b>{value}</b>
      <small>{unit}</small>
    </span>
  );
}

type CardProps = { selected: boolean; onSelect: () => void };

function CardShell({ name, label, selected, onSelect, children }: CardProps & { name: string; label: string; children: ReactNode }, ref: ForwardedRef<HTMLElement>) {
  return (
    <article ref={ref} className={cn("rqr-card", selected && "is-sel")} aria-label={name}>
      <button type="button" className="rqr-card__select" onClick={onSelect} aria-label={label} />
      {children}
    </article>
  );
}
const Card = forwardRef(CardShell);

export const TechnicianCard = forwardRef<HTMLElement, CardProps & { technician: TechnicianView }>(
  function TechnicianCard({ technician: t, selected, onSelect }, ref) {
    return (
      <Card ref={ref} name={t.name} label={`Open ${t.name}'s profile`} selected={selected} onSelect={onSelect}>
        <div className="rqr-card__row">
          <LogoTile logo={null} photo={t.photo} initials={t.initials} round />
          <span className="rqr-card__main">
            <b className="rqr-card__name">{t.name}</b>
            <span className="rqr-card__sub"><MaterialSymbol name="star" className="rqr-star" /><span className="rqr-rating">{t.rating}</span><span className="rqr-sep">·</span>{t.sub}</span>
          </span>
          <Value value={String(t.etaMinutes)} unit="min away" />
        </div>
        <div className="rqr-card__foot">
          <span className="rqr-card__meta">
            <StatusDot status={{ text: "Online", tone: "open" }} />
            <span className="rqr-sep">·</span>
            <span><span className="rqr-jobs">{t.jobs}</span> jobs</span>
            <span className="rqr-sep">·</span>
            <span className="rqr-ellipsis">{t.km}</span>
          </span>
          <span className="rqr-chev" aria-hidden="true"><MaterialSymbol name="chevron_right" /></span>
        </div>
      </Card>
    );
  },
);

/** "CCS2 · Type 2", or a plain note when the source lists no plugs. */
const plugLine = (e: EvView) => (e.plugs.length ? [...new Set(e.plugs.map((p) => p.type))].slice(0, 3).join(" · ") : e.kw ? null : "Charger details not listed");

export const EvCard = forwardRef<HTMLElement, CardProps & { station: EvView }>(function EvCard({ station: e, selected, onSelect }, ref) {
  const [km, kmUnit] = splitUnit(e.km);
  const plugs = plugLine(e);
  return (
    <Card ref={ref} name={e.name} label={`Open details for ${e.name}`} selected={selected} onSelect={onSelect}>
      <div className="rqr-card__row">
        <LogoTile {...e} />
        <span className="rqr-card__main">
          <b className="rqr-card__name">{e.name}</b>
          <span className="rqr-card__sub">{[e.area, e.kw ? e.km : null].filter(Boolean).join(" · ") || "EV charging"}</span>
        </span>
        {e.kw ? <Value value={e.kw} unit={["kW", e.current].filter(Boolean).join(" ")} fast={e.fast} /> : <Value value={km} unit={kmUnit} />}
      </div>
      <div className="rqr-card__foot">
        <span className="rqr-card__meta">
          <StatusDot status={e.status} />
          {plugs ? <><span className="rqr-sep">·</span><span className="rqr-ellipsis">{plugs}</span></> : null}
        </span>
        <DirectionsButton href={e.directionsUrl} name={e.name} />
      </div>
    </Card>
  );
});

function Prices({ prices }: { prices: FuelView["prices"] }) {
  return (
    <span className="rqr-fprices">
      {prices.map((p) => <span key={p.label} className="rqr-fprice"><small>{p.label}</small><b>{p.value}</b></span>)}
    </span>
  );
}

export const FuelCard = forwardRef<HTMLElement, CardProps & { station: FuelView }>(function FuelCard({ station: f, selected, onSelect }, ref) {
  const [km, kmUnit] = splitUnit(f.km);
  return (
    <Card ref={ref} name={f.name} label={`Open details for ${f.name}`} selected={selected} onSelect={onSelect}>
      <div className="rqr-card__row">
        <LogoTile {...f} />
        <span className="rqr-card__main">
          <b className="rqr-card__name">{f.name}</b>
          <span className="rqr-card__sub">{f.area || "Fuel pump"}</span>
        </span>
        <Value value={km} unit={kmUnit} />
      </div>
      <div className="rqr-card__foot">
        <span className="rqr-card__meta">
          <StatusDot status={f.status} />
          {f.prices.length ? <><span className="rqr-sep">·</span><Prices prices={f.prices.slice(0, 1)} /></> : null}
        </span>
        <DirectionsButton href={f.directionsUrl} name={f.name} />
      </div>
    </Card>
  );
});

/** The folded sheet: one line about what's on the map, or the chosen place with a directions button. */
export function PeekBar({ icon, tone, logo, title, sub, onExpand, action }: {
  icon?: string;
  tone?: "tech" | "ev" | "fuel";
  logo?: ReactNode;
  title: string;
  sub: string;
  onExpand: () => void;
  action?: ReactNode;
}) {
  return (
    <div className="rqr-peek">
      <button type="button" className="rqr-peek__hit" onClick={onExpand} aria-expanded="false" aria-label={`${title}. ${sub}. Show more`}>
        {logo ?? <span className={cn("rqr-peek__ic", tone && `is-${tone}`)} aria-hidden="true"><MaterialSymbol name={icon ?? "near_me"} /></span>}
        <span className="rqr-peek__t"><b>{title}</b><span>{sub}</span></span>
        {action ? null : <span className="rqr-peek__chev" aria-hidden="true"><MaterialSymbol name="expand_less" /></span>}
      </button>
      {action}
    </div>
  );
}

export function SheetHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="rqr-sh">
      <div className="rqr-sh__t">
        <h2 className="pj">{title}</h2>
        {sub ? <p>{sub}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function FilterChips<T extends string>({ options, active, onToggle, label, lead }: {
  options: Array<{ id: T; label: string }>;
  active: ReadonlySet<T>;
  onToggle: (id: T) => void;
  label: string;
  /** Something shown first in the same row, such as an action chip; not one of the filters. */
  lead?: ReactNode;
}) {
  if (!options.length && !lead) return null;
  const chips = (
    <div className={lead ? "rqr-filters__set" : "rqr-filters"} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={active.has(option.id)}
          className={cn("rqr-fchip", active.has(option.id) && "is-on")}
          onClick={() => onToggle(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
  return lead ? <div className="rqr-filters">{lead}{chips}</div> : chips;
}

export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div className="rqr-seg" role="group" aria-label={label} style={options.length === 2 ? undefined : { gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={value === option.id} className={cn(value === option.id && "is-on")} onClick={() => onChange(option.id)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

function PlugTags({ plugs }: { plugs: EvPlug[] }) {
  if (!plugs.length) return null;
  return (
    <span className="rqr-ptags">
      {plugs.slice(0, 3).map((p) => (
        <span key={`${p.type}-${p.kw}`} className={cn("rqr-ptag", p.current === "DC" && "is-dc")}>
          {p.type}
          {p.kw ? <em>{kwText(p.kw)} kW</em> : null}
        </span>
      ))}
    </span>
  );
}

/** A charger in the "Chargers near me" list: plugs with their power, whether it's open, and directions. */
export function EvRow({ station: e, onSelect }: { station: EvView; onSelect: () => void }) {
  return (
    <li className="rqr-row">
      <button type="button" className="rqr-row__hit" onClick={onSelect} aria-label={`Open details for ${e.name}`}>
        <LogoTile {...e} />
        <span className="rqr-row__main">
          <span className="rqr-row__top"><b className="rqr-row__name">{e.name}</b><span className="rqr-row__d">{e.km}</span></span>
          {e.area ? <span className="rqr-row__sub">{e.area}</span> : null}
          <PlugTags plugs={e.plugs} />
          {!e.plugs.length && e.kw ? <span className="rqr-ptags"><span className={cn("rqr-ptag", e.fast && "is-dc")}>Up to<em>{e.kw} kW</em></span></span> : null}
          <StatusDot status={e.status} />
        </span>
      </button>
      <DirectionsButton href={e.directionsUrl} name={e.name} />
    </li>
  );
}

/** A technician or a fuel pump in the full list. */
export function PlaceRow({ row, label, onSelect, directions }: { row: RowView; label: string; onSelect: () => void; directions?: { href: string } }) {
  return (
    <li className="rqr-row">
      <button type="button" className="rqr-row__hit is-center" onClick={onSelect} aria-label={label}>
        <LogoTile logo={row.logo} photo={row.photo} initials={row.initials} round={row.round} />
        <span className="rqr-row__main">
          <b className="rqr-row__name">{row.name}</b>
          <span className="rqr-row__sub">{row.meta}</span>
        </span>
        <span className={cn("rqr-val rqr-val--sm", row.hot && "is-hot")}><b>{row.value}</b><small>{row.valueSub}</small></span>
      </button>
      {directions ? <DirectionsButton href={directions.href} name={row.name} /> : null}
    </li>
  );
}

function DetailHead({ logo, title, sub, onClose, verified }: { logo: ReactNode; title: string; sub?: string; onClose: () => void; verified?: boolean }) {
  return (
    <div className="rqr-dh">
      {logo}
      <div className="rqr-dh__t">
        <h2 className="pj">{title}{verified ? <MaterialSymbol name="verified" className="rqr-verified" /> : null}</h2>
        {sub ? <p>{sub}</p> : null}
      </div>
      <button type="button" className="rqr-icon rq-press" onClick={onClose} aria-label="Close"><MaterialSymbol name="close" /></button>
    </div>
  );
}

/** Shares the place's Google Maps link: the phone's share sheet, or a copied link where there is none. */
function ShareButton({ name, url }: { name: string; url: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const share = async () => {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title: name, text: name, url });
        return;
      }
      await navigator.clipboard?.writeText(url);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // The customer closed the share sheet, or the browser refused; nothing to do.
    }
  };
  return (
    <button type="button" className="rqr-btn is-soft is-sq rq-press" onClick={() => void share()} aria-label={copied ? "Link copied" : `Share ${name}`}>
      <MaterialSymbol name={copied ? "check" : "ios_share"} />
    </button>
  );
}

function Actions({ name, href, phone }: { name: string; href: string; phone?: string }) {
  return (
    <div className="rqr-actions">
      <a href={href} target="_blank" rel="noopener noreferrer" className="rqr-btn is-ink rq-press" aria-label={`Directions to ${name} in Google Maps`}>
        <MaterialSymbol name="directions" />Directions
      </a>
      {phone ? <a href={`tel:${phone}`} className="rqr-btn is-soft rq-press" aria-label={`Call ${name}`}><MaterialSymbol name="call" />Call</a> : null}
      <ShareButton name={name} url={href} />
    </div>
  );
}

function DetailMeta({ status, parts }: { status?: Status; parts: Array<string | null | undefined> }) {
  const shown = parts.filter(Boolean) as string[];
  return (
    <div className="rqr-dmeta">
      {status ? <StatusDot status={status} /> : null}
      {shown.map((part, index) => (
        <span key={part} className="rqr-dmeta__part">{status || index > 0 ? <span className="rqr-sep" aria-hidden="true">·</span> : null}{part}</span>
      ))}
    </div>
  );
}

/** A technician's public profile. The radar only shows who is nearby; booking happens through Get help. */
export function TechnicianProfile({ technician: t, onClose }: { technician: TechnicianView; onClose: () => void }) {
  return (
    <section className="rqr-detail" aria-label={`${t.name} profile`}>
      <DetailHead logo={<LogoTile logo={null} photo={t.photo} initials={t.initials} size="lg" round />} title={t.name} sub={t.sub} onClose={onClose} verified />
      <DetailMeta status={{ text: "Online now", tone: "open" }} parts={[`★ ${t.rating}`, `${t.jobs} jobs done`]} />
      <dl className="rqr-stats">
        <div><dt>Could reach you</dt><dd>{t.etaMinutes} min</dd></div>
        <div><dt>From you</dt><dd>{t.km}</dd></div>
        <div><dt>ResQNow</dt><dd>Verified</dd></div>
      </dl>
      {t.services.length ? (
        <>
          <h3 className="rqr-h3">Services</h3>
          <div className="rqr-chips">{t.services.map((s) => <span key={s} className="rqr-chip">{s}</span>)}</div>
        </>
      ) : null}
      {t.vehicles.length ? (
        <>
          <h3 className="rqr-h3">Vehicles</h3>
          <div className="rqr-chips">{t.vehicles.map((v) => <span key={v.label} className="rqr-chip"><MaterialSymbol name={v.icon} />{v.label}</span>)}</div>
        </>
      ) : null}
      <p className="rqr-note"><MaterialSymbol name="info" />Live radar shows who is working near you. To get help, tap Get help and we match the right technician for your problem.</p>
    </section>
  );
}

const plugDescription = (p: EvPlug) =>
  [p.current, p.kw ? `up to ${kwText(p.kw)} kW` : "power not listed"].filter(Boolean).join(" · ");

/** One charger: its plugs and their power, whether it's open, live status where shared, and how to get there. */
export function StationDetail({ station: e, source, onClose }: { station: EvView; source?: string; onClose: () => void }) {
  return (
    <section className="rqr-detail" aria-label={`${e.name} details`}>
      <DetailHead logo={<LogoTile {...e} size="lg" />} title={e.name} sub={e.address || e.sub || "EV charging"} onClose={onClose} />
      <DetailMeta status={e.status} parts={[e.km === "—" ? null : `${e.km} away`, e.driveMinutes ? `about ${e.driveMinutes} min drive` : null]} />
      <Actions name={e.name} href={e.directionsUrl} phone={e.phone} />

      <h3 className="rqr-h3">Chargers here</h3>
      {e.plugs.length ? (
        <ul className="rqr-plist">
          {e.plugs.map((p) => (
            <li key={`${p.type}-${p.current}-${p.kw}`}>
              <span className={cn("rqr-plist__ic", p.current === "AC" && "is-ac")} aria-hidden="true"><MaterialSymbol name="ev_charger" /></span>
              <span className="rqr-plist__t"><b>{p.type}</b><span>{plugDescription(p)}</span></span>
              {p.count ? <span className="rqr-plist__n">{plural(p.count, "point")}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rqr-empty">{e.kw ? `Up to ${e.kw} kW. The plug types aren’t listed for this place.` : "The plug types and power aren’t listed for this place."}</p>
      )}
      {e.points && !e.plugs.some((p) => p.count) ? <p className="rqr-points">{plural(e.points, "charge point")} here</p> : null}

      {e.live ? (
        <div className="rqr-live is-on" role="status">
          <MaterialSymbol name="bolt" />
          <div><b>{e.live.free} of {e.live.total} free now</b><span>Shared live by the charging company.</span></div>
        </div>
      ) : (
        <div className="rqr-live">
          <MaterialSymbol name="info" />
          <div><b>Free or busy is not shared</b><span>This company doesn’t share live status. Call before you go.</span></div>
        </div>
      )}

      <h3 className="rqr-h3">Hours</h3>
      <p className="rqr-hours">{e.hours ?? "Hours not listed"}</p>
      {e.approximate ? <PinNote /> : null}

      <div className="rqr-help">
        <img src="/images/home/services/ev-charging.webp" alt="" loading="lazy" />
        <div>
          <b>Battery too low to get here?</b>
          <span>A ResQNow van can bring a charge to you.</span>
          <Link to="/request-service/ev-charging/ev" className="rqr-btn is-red rq-press">Ask for mobile charging</Link>
        </div>
      </div>
      <p className="rqr-src">Charger details from {source === "mappls" ? "Mappls" : "TomTom"} and the charging companies. Directions open in Google Maps.</p>
    </section>
  );
}

function PinNote() {
  return <p className="rqr-pin-note">Map pin placed using OpenStreetMap and may be slightly off. Directions use the address.</p>;
}

/** Credit for pins placed from OpenStreetMap data. */
export function OsmCredit() {
  return (
    <>
      {" "}Map pins ©{" "}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>.
    </>
  );
}

export function FuelDetail({ station: f, area, onClose }: { station: FuelView; area?: string; onClose: () => void }) {
  return (
    <section className="rqr-detail" aria-label={`${f.name} details`}>
      <DetailHead logo={<LogoTile {...f} size="lg" />} title={f.name} sub={f.address || f.sub || "Fuel pump"} onClose={onClose} />
      <DetailMeta status={f.status} parts={[f.km === "—" ? null : `${f.km} away`]} />
      <Actions name={f.name} href={f.directionsUrl} phone={f.phone} />
      {f.prices.length ? (
        <>
          <h3 className="rqr-h3">Today’s prices</h3>
          <div className="rqr-pricegrid">
            {f.prices.map((p) => (
              <span key={p.label}>
                <small>{p.label}</small>
                <b>{p.value}</b>
                {p.change ? <em className={p.change > 0 ? "is-up" : "is-down"}>{p.change > 0 ? "▲" : "▼"} {Math.abs(p.change).toFixed(2)}</em> : null}
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="rqr-empty">Prices aren’t available for this city yet.</p>
      )}
      {f.hours ? <><h3 className="rqr-h3">Hours</h3><p className="rqr-hours">{f.hours}</p></> : null}
      {f.approximate ? <PinNote /> : null}
      {f.prices.length ? (
        <p className="rqr-src">These are today’s city prices{area ? ` for ${area}` : ""}. The pump’s own price can differ slightly.</p>
      ) : null}
    </section>
  );
}

export function RadarMessage({ icon, title, body, action, tone = "neutral" }: { icon: string; title: string; body: string; action?: ReactNode; tone?: "neutral" | "error" }) {
  return (
    <div className="rqr-msg" role={tone === "error" ? "alert" : "status"}>
      <span className={cn("rqr-msg__ic", tone === "error" && "is-error")} aria-hidden="true"><MaterialSymbol name={icon} /></span>
      <h3 className="pj">{title}</h3>
      <p>{body}</p>
      {action ? <div className="rqr-msg__actions">{action}</div> : null}
    </div>
  );
}

export function CardSkeletons() {
  return (
    <div className="rqr-cards" aria-hidden="true">
      {[0, 1].map((i) => (
        <div key={i} className="rqr-card rqr-card--skel">
          <div className="rqr-card__row">
            <span className="rqr-skel" style={{ width: 36, height: 36, borderRadius: 10 }} />
            <span className="rqr-card__main">
              <span className="rqr-skel" style={{ width: 150 - i * 20, height: 12 }} />
              <span className="rqr-skel" style={{ width: 96, height: 10 }} />
            </span>
          </div>
          <div className="rqr-card__foot"><span className="rqr-skel" style={{ width: 140, height: 10 }} /></div>
        </div>
      ))}
    </div>
  );
}
