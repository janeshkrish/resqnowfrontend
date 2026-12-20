import { shortId } from "@/lib/recordId";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { listCustomers, type AreaCover, type CustomerAreaRow, type CustomerJoined, type CustomerList, type CustomerNumbers, type CustomerQuery, type CustomerRow, type CustomerTab, type MissedOutcome, type MissedRequest } from "../api/portalApi";
import { AddCustomerDialog } from "../CustomerDialogs";
import { count, dateLong, day, initials, planName, rupees, service, vehicleLabel } from "../format";
import { Btn, Cell, Empty, ErrorState, Icon, Pager, Pill, PillTabs, Row, SearchBox, Table, type Tone, usePortalHeader } from "../ui";

const COLS = "minmax(0,1.25fr) minmax(0,.9fr) 104px 80px 88px 150px minmax(0,1fr) 20px";
const MISSED_COLS = "minmax(0,1.15fr) minmax(0,.8fr) 128px 132px minmax(0,1fr) 262px";
const AREA_COLS = "minmax(0,1.3fr) 104px 128px 150px 122px 130px 188px";
const UNKNOWN = "unknown";
type View = "people" | "areas";

const csvCell = (value: unknown) => {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
function download(name: string, head: string[], rows: unknown[][]) {
  const lines = [head.join(",")].concat(rows.map((row) => row.map(csvCell).join(",")));
  const url = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `resqnow-${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 5_000);
}

const COVER: Record<AreaCover, string> = { none: "No technician", few: "Too few", ok: "Enough" };
const OUTCOME: Record<MissedOutcome, { label: (who: string | null) => string; tone: Tone | "plain" }> = {
  waiting: { label: () => "Still waiting", tone: "bad" },
  searching: { label: () => "Searching again", tone: "warn" },
  cancelled: { label: () => "Customer cancelled", tone: "plain" },
  given: { label: (who) => `Given by hand to ${who || "a technician"}`, tone: "go" },
  found: { label: (who) => `Found later: ${who || "a technician"}`, tone: "ok" },
  closed: { label: () => "Closed", tone: "plain" },
};
const JOINED_CHIP: Record<CustomerJoined, string> = { today: "Joined today", week: "Joined in the last 7 days", month: "Joined in the last 30 days", asked: "Have asked for help" };
const clock = (value: string) => new Date(value).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).replace(/\s?(am|pm)$/i, (_, half: string) => ` ${half.toLowerCase()}`);
const asked = (row: MissedRequest) => [service(row.service), row.vehicle ? vehicleLabel(row.vehicle).toLowerCase() : null].filter((part) => part && part !== "—").join(" · ") || "—";
const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;

/** The five numbers at the top. Each one is also a filter: tap it to see those people, tap again to see everyone. */
function Numbers({ numbers, joined, onPick }: { numbers: CustomerNumbers; joined: CustomerJoined | null; onPick: (key: CustomerJoined | null) => void }) {
  const delta = (now: number, before: number) => {
    const change = now - before;
    return change === 0 ? null : { text: `${change > 0 ? "+" : "−"}${count(Math.abs(change))}`, down: change < 0 };
  };
  const nobody = numbers.all === 0;
  const tiles: { key: CustomerJoined | null; label: string; value: number; change: ReturnType<typeof delta>; note: string }[] = [
    { key: null, label: "All customers", value: numbers.all, change: null, note: nobody ? "Nobody has signed up yet" : "Everyone who has signed up" },
    { key: "today", label: "Joined today", value: numbers.today, change: delta(numbers.today, numbers.todayBefore), note: `${count(numbers.todayBefore)} by this time yesterday` },
    { key: "week", label: "Joined, last 7 days", value: numbers.week, change: delta(numbers.week, numbers.weekBefore), note: `${count(numbers.weekBefore)} in the 7 days before` },
    { key: "month", label: "Joined, last 30 days", value: numbers.month, change: delta(numbers.month, numbers.monthBefore), note: `${count(numbers.monthBefore)} in the 30 days before` },
    { key: "asked", label: "Have asked for help", value: numbers.asked, change: null, note: nobody ? "Nobody yet" : `${Math.round((numbers.asked / numbers.all) * 100)}% of all customers` },
  ];
  return (
    <section className="cu-kpis" aria-label="Customer numbers" data-testid="customer-numbers">
      {tiles.map((tile) => (
        <button key={tile.label} type="button" className={tile.key ? "cu-k" : "cu-k is-all"} aria-pressed={tile.key === joined || (!tile.key && !joined)}
          onClick={() => onPick(tile.key && tile.key !== joined ? tile.key : null)}>
          <span>{tile.label}</span>
          <b>{count(tile.value)}{tile.change ? <em className={tile.change.down ? "is-down" : undefined}>{tile.change.text}</em> : null}</b>
          <small>{tile.note}</small>
        </button>
      ))}
    </section>
  );
}

function Waiting() {
  return (
    <div className="adm-stack" role="status" aria-label="Loading customers" data-testid="customers-loading">
      <section className="cu-kpis cu-skel" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className={i ? "cu-k" : "cu-k is-all"}><i style={{ width: i ? 70 : 96, height: 12 }} /><i style={{ width: i ? 64 : 150, height: i ? 24 : 34 }} /><i style={{ width: "80%", height: 10 }} /></div>)}
      </section>
      <div className="ap-table cu-skel" aria-hidden="true"><div className="cu-skel-rows">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <div key={i}><i style={{ width: 34, height: 34, borderRadius: 10 }} /><i style={{ width: "26%", height: 13 }} /><i style={{ width: "10%", height: 12 }} /><i style={{ width: "22%", height: 12 }} /></div>)}</div></div>
    </div>
  );
}

/** Which area to show: every area with customers, by district, and the people whose area is not known yet. */
function AreaPicker({ areas, unknown, all, value, onPick }: { areas: CustomerAreaRow[]; unknown: number; all: number; value: string | null; onPick: (ref: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  const picked = value === UNKNOWN ? "Area not known" : areas.find((area) => area.ref === value)?.name;
  const find = text.trim().toLowerCase();
  const groups = useMemo(() => {
    const map = new Map<string, CustomerAreaRow[]>();
    for (const area of areas) {
      if (!area.customers || (find && !`${area.name} ${area.district}`.toLowerCase().includes(find))) continue;
      const key = `${area.district} · ${area.state}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(area);
    }
    return [...map];
  }, [areas, find]);
  const choose = (ref: string | null) => { onPick(ref); setOpen(false); setText(""); button.current?.focus(); };
  return (
    <div className="ca-pick" ref={box}>
      <button ref={button} type="button" className={value ? "ca-pickbtn is-on" : "ca-pickbtn"} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="location_on" />{picked || "All areas"}<Icon name="expand_more" />
      </button>
      {open ? (
        <div className="ca-pop" role="dialog" aria-label="Choose an area">
          <SearchBox value={text} onChange={setText} placeholder="Find an area" />
          <ul>
            <li><button type="button" aria-pressed={!value} onClick={() => choose(null)}><span>All areas</span><em>{count(all)}</em></button></li>
            {groups.map(([title, list]) => (
              <li key={title} className="ca-group">
                <span className="is-sec">{title}</span>
                <ul>
                  {list.map((area) => (
                    <li key={area.ref}><button type="button" aria-pressed={value === area.ref} onClick={() => choose(area.ref)}>
                      <span>{area.name}<small>{area.missed ? `${count(area.missed)} found no technician` : reachWords(area, true)}</small></span><em>{count(area.customers)}</em>
                    </button></li>
                  ))}
                </ul>
              </li>
            ))}
            {!find && unknown ? (
              <li className="ca-group"><span className="is-sec">Not known</span><ul><li><button type="button" aria-pressed={value === UNKNOWN} onClick={() => choose(UNKNOWN)}>
                <span>Area not known yet<small>Not asked yet, or asked without a location</small></span><em>{count(unknown)}</em>
              </button></li></ul></li>
            ) : null}
            {find && !groups.length ? <li className="ca-none">No area called “{text.trim()}”</li> : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** One area, picked: what it looks like there, and the way to bring technicians in when it needs them. */
function AreaSummary({ area, unknown, asked, days, onFind }: { area: CustomerAreaRow | null; unknown: number; asked: number; days: number; onFind: (ref: string) => void }) {
  if (!area) {
    return (
      <div className="ca-banner" data-testid="area-summary">
        <div><b>Area not known yet</b><span>{notKnown(unknown, asked)}, so no place is saved.</span></div>
      </div>
    );
  }
  const bad = area.cover !== "ok";
  const missed = area.missed ? `${plural(area.missed, "request")} found no technician in ${days} days` : `every request found a technician in ${days} days`;
  return (
    <div className={bad ? "ca-banner is-bad" : "ca-banner"} data-testid="area-summary">
      <div>
        <b>{area.name}, {area.district}</b>
        <span>{plural(area.customers, "customer")} · {plural(area.requests, "request")} in {days} days · {missed} · {reachWords(area)}</span>
      </div>
      {bad ? <Btn variant="dark" icon="person_search" onClick={() => onFind(area.ref)}>Find technicians here</Btn> : null}
    </div>
  );
}

const Area = ({ area, why }: { area: { name: string; district: string } | null; why: string }) => (
  <span className="ca-area">{area ? <><b>{area.name}</b><span>{area.district}</span></> : <><b className="ca-unknown">Not known yet</b><span>{why}</span></>}</span>
);
/** Who can reach an area, the way the coverage map counts them; who is based there when the map could not be read. */
function reachWords(area: CustomerAreaRow, short = false) {
  if (area.reach == null) return area.technicians ? `${plural(area.technicians, "technician")} based here` : "no technician based here";
  if (!area.reach) return short ? "No technician reaches here" : "no technician can reach here";
  return `${plural(area.reach, "technician")} can reach here`;
}
/** Why some customers have no area: they have not asked, or never asked from somewhere with a location. */
function notKnown(unknown: number, asked: number) {
  const never = Math.max(0, unknown - asked);
  return [never ? `${plural(never, "customer")} ${never === 1 ? "has" : "have"} not asked for help` : "", asked ? `${plural(asked, "customer")} asked without a location` : ""].filter(Boolean).join(" and ");
}
const Cover = ({ cover }: { cover: AreaCover }) => <span className={`ca-st is-${cover}`}><i aria-hidden="true" />{COVER[cover]}</span>;

function PeopleTable({ data, onPage, onOpen }: { data: CustomerList; onPage: (page: number) => void; onOpen: (row: CustomerRow) => void }) {
  return (
    <Table label="Customers" testId="customers-table" cols={COLS} minWidth={1000}
      head={["Customer", "Area", "Joined", { label: "Requests", right: true }, { label: "Spent", right: true }, "Last request", "Needs a look", ""]}
      foot={<><span>{(data.page - 1) * data.limit + 1}–{Math.min(data.total, data.page * data.limit)} of {count(data.total)} · most recent first</span><Pager page={data.page} totalPages={data.totalPages} onPage={onPage} /></>}>
      {data.rows.map((row) => (
        <Row key={row.id} cols={COLS} label={row.name || `Customer ${shortId(row.id)}`} onClick={() => onOpen(row)}>
          <Cell><span className="ap-who"><span className="ap-av" aria-hidden="true">{initials(row.name || row.email)}</span><div><b>{row.name || "No name"}</b><span>{row.phoneMasked || row.email || "—"}</span></div></span></Cell>
          <Cell><Area area={row.area} why={row.requests ? "No location on their requests" : "No request yet"} /></Cell>
          <Cell className="ap-faint">{row.joinedAt ? (day(row.joinedAt) === "Today" ? "Today" : dateLong(row.joinedAt)) : "—"}</Cell>
          <Cell right className="ap-num">{count(row.requests)}</Cell>
          <Cell right className="ap-num ap-strong">{rupees(row.spent)}</Cell>
          <Cell>{row.liveRequestId ? <Pill tone="go">Live now · #{shortId(row.liveRequestId)}</Pill> : <span className={row.lastRequestMissed ? "ca-hot" : "ap-faint"}>{row.lastRequestAt ? day(row.lastRequestAt) : "Never"}</span>}</Cell>
          <Cell>{row.lastRequestMissed ? <Pill tone="bad">No technician found</Pill>
            : row.cancelled >= 3 ? <Pill tone="warn">Cancelled {row.cancelled} times</Pill>
              : row.plan ? <Pill tone="dark" icon="workspace_premium">{planName(row.plan)}</Pill>
                : row.requests === 1 && row.liveRequestId ? <span className="ap-faint">First request</span> : null}</Cell>
          <Cell className="ap-faint"><Icon name="chevron_right" /></Cell>
        </Row>
      ))}
    </Table>
  );
}

function MissedTable({ data, onPage, onGive, onFind, onCustomer }: { data: CustomerList; onPage: (page: number) => void; onGive: (row: MissedRequest) => void; onFind: (ref: string) => void; onCustomer: (row: MissedRequest) => void }) {
  return (
    <Table label="Requests that found no technician" testId="missed-table" cols={MISSED_COLS} minWidth={1060}
      head={["Customer", "Area", "Asked for", "When", "What happened", ""]}
      foot={<><span>{(data.page - 1) * data.limit + 1}–{Math.min(data.total, data.page * data.limit)} of {count(data.total)} · last {data.noTechnicianDays} days, newest first</span><Pager page={data.page} totalPages={data.totalPages} onPage={onPage} /></>}>
      {data.missed.map((row) => {
        const outcome = OUTCOME[row.outcome];
        return (
          <Row key={row.id} cols={MISSED_COLS} label={`Request ${shortId(row.id)}`} onClick={() => onCustomer(row)}>
            <Cell><span className="ap-who"><span className="ap-av" aria-hidden="true">{initials(row.customer.name)}</span><div><b>{row.customer.name || "No name"}</b><span>{row.customer.phoneMasked || "—"}</span></div></span></Cell>
            <Cell><Area area={row.area} why="No location on this request" /></Cell>
            <Cell>{asked(row)}</Cell>
            <Cell><span className="ca-area"><b>{day(row.at)}, {clock(row.at)}</b><span>Request #{shortId(row.id)}</span></span></Cell>
            <Cell>{outcome.tone === "plain" ? <span className="ap-faint">{outcome.label(row.technician)}</span> : <Pill tone={outcome.tone}>{outcome.label(row.technician)}</Pill>}</Cell>
            <Cell right>
              <span className="ca-acts" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
                {row.outcome === "waiting" ? <button type="button" className="ca-act is-dark" onClick={() => onGive(row)}>Give to a technician</button> : null}
                {row.area ? <button type="button" className="ca-act" onClick={() => onFind(row.area!.ref)} aria-label={`Find technicians in ${row.area.name}`}><Icon name="person_search" />Find here</button> : null}
              </span>
            </Cell>
          </Row>
        );
      })}
    </Table>
  );
}

function AreasView({ data, onPick, onFind }: { data: CustomerList; onPick: (ref: string) => void; onFind: (ref: string) => void }) {
  const areas = data.areas;
  if (!areas.length) {
    return <Empty icon="map" title="No areas yet" sub="Areas come from the coverage map. Once a district is added there, each customer gets the area they asked for help in." />;
  }
  const foot = `${plural(areas.length, "area")} with customers or requests · most missed first · requests from the last ${data.noTechnicianDays} days`;
  return (
    <>
      <p className="ca-note"><Icon name="info" />Most missed first. A customer's area is where they last asked for help{data.unknownArea ? `; ${notKnown(data.unknownArea, data.unknownAsked ?? 0)}, so theirs is not known` : ""}. Cover counts every technician whose service radius reaches the area, as the coverage map does.</p>
      <div className="ca-wide">
        <Table label="Customers by area" testId="areas-table" cols={AREA_COLS} minWidth={1000}
          head={["Area", { label: "Customers", right: true }, { label: `Requests, ${data.noTechnicianDays} days`, right: true }, { label: "No technician found", right: true }, { label: "Can reach it", right: true }, "Cover", ""]}
          foot={<span>{foot}</span>}>
          {areas.map((area) => (
            <Row key={area.ref} cols={AREA_COLS} label={`${area.name}, ${area.district}`} onClick={() => onPick(area.ref)}>
              <Cell><span className="ca-area"><b>{area.name}</b><span>{area.district}</span></span></Cell>
              <Cell right className="ap-num">{count(area.customers)}</Cell>
              <Cell right className="ap-num">{count(area.requests)}</Cell>
              <Cell right className={area.missed ? "ap-num ca-hot" : "ap-num"}>{count(area.missed)}</Cell>
              <Cell right className="ap-num">{count(area.reach ?? area.technicians)}</Cell>
              <Cell><Cover cover={area.cover} /></Cell>
              <Cell right>{area.cover !== "ok" ? (
                <span className="ca-acts" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
                  <button type="button" className="ca-act" onClick={() => onFind(area.ref)} aria-label={`Find technicians in ${area.name}`}><Icon name="person_search" />Find technicians</button>
                </span>
              ) : null}</Cell>
            </Row>
          ))}
        </Table>
      </div>
      <ul className="ca-cards" aria-label="Customers by area">
        {areas.map((area) => (
          <li key={area.ref} className="ca-card">
            <header><button type="button" className="ca-cardname" onClick={() => onPick(area.ref)}><b>{area.name}</b><span>{area.district} · {area.state}</span></button><Cover cover={area.cover} /></header>
            <div className="ca-trio">
              <div><b>{count(area.customers)}</b><span>customers</span></div>
              <div><b className={area.missed ? "ca-hot" : undefined}>{count(area.missed)}</b><span>found no one</span></div>
              <div><b>{count(area.reach ?? area.technicians)}</b><span>can reach</span></div>
            </div>
            {area.cover !== "ok" ? <Btn icon="person_search" onClick={() => onFind(area.ref)}>Find technicians here</Btn> : null}
          </li>
        ))}
      </ul>
      <p className="ca-cardfoot">{foot}</p>
    </>
  );
}

export default function CustomersPage() {
  const navigate = useNavigate();
  const [search, setSearchParams] = useSearchParams();
  const [view, setView] = useState<View>(search.get("view") === "areas" ? "areas" : "people");
  const [tab, setTab] = useState<CustomerTab>("all");
  const [joined, setJoined] = useState<CustomerJoined | null>(null);
  const [area, setArea] = useState<string | null>(search.get("area"));
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const adding = search.get("add") === "1";
  useEffect(() => { const timer = window.setTimeout(() => setQuery(text.trim()), 350); return () => window.clearTimeout(timer); }, [text]);
  useEffect(() => { setPage(1); }, [tab, query, joined, area]);
  const params: CustomerQuery = { tab, joined: joined || undefined, area: area || undefined, search: query || undefined };
  const list = useQuery({ queryKey: ["portal", "customers", params, page], queryFn: () => listCustomers({ ...params, page, limit: 20 }), placeholderData: keepPreviousData, refetchInterval: 120_000 });
  const data = list.data;
  usePortalHeader("Customers", "Everyone who uses ResQNow");

  const findHere = (ref: string) => navigate(`/admin/coverage?find=${encodeURIComponent(ref)}`);
  const pickArea = (ref: string | null) => { setArea(ref); setView("people"); setTab("all"); };
  const picked = data && area && area !== UNKNOWN ? data.areas.find((row) => row.ref === area) ?? null : null;

  const exportCsv = async () => {
    if (!data) return;
    if (view === "areas") {
      download("customer-areas", ["Area", "District", "State", "Customers", `Requests, ${data.noTechnicianDays} days`, "No technician found", "Technicians who can reach it", "Technicians based here", "Cover"],
        data.areas.map((row) => [row.name, row.district, row.state, row.customers, row.requests, row.missed, row.reach ?? "", row.technicians, COVER[row.cover]]));
      toast.success(`Exported ${plural(data.areas.length, "area")}`);
      return;
    }
    setExporting(true);
    try {
      const all: CustomerList[] = [];
      for (let p = 1; p <= 100; p += 1) {
        const chunk = await listCustomers({ ...params, page: p, limit: 100 });
        all.push(chunk);
        if (p >= chunk.totalPages) break;
      }
      if (tab === "missed") {
        const rows = all.flatMap((chunk) => chunk.missed);
        download("no-technician-found", ["Request", "Customer", "Phone", "Area", "District", "Asked for", "When", "What happened"],
          rows.map((row) => [row.id, row.customer.name, row.customer.phoneMasked, row.area?.name, row.area?.district, asked(row), row.at, OUTCOME[row.outcome].label(row.technician)]));
        toast.success(`Exported ${plural(rows.length, "request")}`);
      } else {
        const rows = all.flatMap((chunk) => chunk.rows);
        download("customers", ["Id", "Name", "Email", "Phone", "Area", "District", "Joined", "Plan", "Vehicles", "Requests", "Cancelled", "Spent", "Last request", "Live request"],
          rows.map((row) => [row.id, row.name, row.email, row.phoneMasked, row.area?.name, row.area?.district, row.joinedAt, planName(row.plan), row.vehicles.join("; "), row.requests, row.cancelled, row.spent, row.lastRequestAt, row.liveRequestId]));
        toast.success(`Exported ${plural(rows.length, "customer")}`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not export.");
    } finally {
      setExporting(false);
    }
  };

  if (list.isError && !data) return <div className="adm-stack cu" data-testid="customers-page"><ErrorState error={list.error} onRetry={() => void list.refetch()} /></div>;
  if (!data) return <div className="cu" data-testid="customers-page"><Waiting /></div>;
  const people = view === "people";
  const nothing = people && (tab === "missed" ? data.missed.length === 0 : data.rows.length === 0);
  return (
    <div className="adm-stack cu" data-testid="customers-page">
      <Numbers numbers={data.numbers} joined={joined} onPick={(key) => { setJoined(key); setView("people"); }} />
      <div className="ap-bar">
        <div className="ap-row ca-left">
          <div className="ca-seg" role="group" aria-label="Show">
            <button type="button" aria-pressed={people} onClick={() => setView("people")}><Icon name="group" />People</button>
            <button type="button" aria-pressed={!people} onClick={() => setView("areas")}><Icon name="map" />By area</button>
          </div>
          {people ? (
            <PillTabs<CustomerTab> label="Customers" value={tab} onChange={setTab} items={[
              { key: "all", label: "All", count: count(data.counts.all) }, { key: "active", label: "Active, last 30 days", count: count(data.counts.active) },
              { key: "members", label: "Smart Care members", count: count(data.counts.members) }, { key: "live", label: "Live now", count: count(data.counts.live) },
              { key: "missed", label: "No technician found", count: count(data.counts.missed), warn: data.counts.missed > 0 },
            ]} />
          ) : null}
        </div>
        <div className="ap-row" style={{ gap: 8 }}>
          <Btn icon="download" disabled={exporting || (people ? !data.total : !data.areas.length)} onClick={() => void exportCsv()}>{exporting ? "Exporting…" : "Export"}</Btn>
          <Btn variant="dark" icon="person_add" onClick={() => setSearchParams({ add: "1" })}>Add customer</Btn>
        </div>
      </div>
      {people ? (
        <>
          <div className="ap-filters">
            <AreaPicker areas={data.areas} unknown={data.unknownArea} all={data.numbers.all} value={area} onPick={pickArea} />
            {area ? <button type="button" className="cu-chip" onClick={() => setArea(null)} aria-label="Show every area again">All areas<Icon name="close" /></button> : null}
            {joined ? <button type="button" className="cu-chip" onClick={() => setJoined(null)} aria-label="Show all customers again">{JOINED_CHIP[joined]}<Icon name="close" /></button> : null}
            <SearchBox value={text} onChange={setText} placeholder="Name, phone, email or customer number" style={{ flex: "1 1 240px" }} />
          </div>
          {area ? <AreaSummary area={picked} unknown={data.unknownArea} asked={data.unknownAsked ?? 0} days={data.noTechnicianDays} onFind={findHere} /> : null}
          {nothing ? (
            data.numbers.all === 0 ? <Empty icon="group" title="No customers yet" sub="People who sign up in the app or on the website appear here." />
              : tab === "missed" ? <Empty icon="task_alt" title="Every request found a technician" sub={`Nothing in the last ${data.noTechnicianDays} days${area || joined || query ? " for these filters" : ""}.`} />
                : <Empty icon="person_search" title="No customers match" sub="Try another number, tab, area or search." />
          ) : tab === "missed" ? (
            <MissedTable data={data} onPage={setPage} onFind={findHere} onGive={(row) => navigate(`/admin/requests/${row.id}`)} onCustomer={(row) => navigate(`/admin/customers/${row.customer.id}`)} />
          ) : (
            <PeopleTable data={data} onPage={setPage} onOpen={(row) => navigate(`/admin/customers/${row.id}`)} />
          )}
        </>
      ) : (
        <AreasView data={data} onPick={pickArea} onFind={findHere} />
      )}
      {adding ? <AddCustomerDialog onClose={() => setSearchParams({})} onAdded={(id) => navigate(`/admin/customers/${id}`)} /> : null}
    </div>
  );
}
