import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useAdminEvents } from "@/pages/adminExtended/monitor/adminLive";
import { getCoverage, getProspect, listProspects, logProspectCall, type Prospect, type ProspectOutcome, type ProspectStage } from "../api/coverageApi";
import AddProspectDialog from "../coverage/AddProspectDialog";
import { CountSelect } from "../coverage/CountSelect";
import { CALL_OUTCOMES, OUTCOMES, STAGES, STAGE_OPEN, isDue, plural, signupMessageUrl, truckName, vehicleName } from "../coverage/names";
import { dayAndTime, initials, service } from "../format";
import { Btn, Cell, Empty, ErrorState, Icon, KV, Loading, Note, Panel, Pill, PillTabs, Row, Table, Timeline, Two, Who, usePortalHeader } from "../ui";
import "../coverage/coverage.css";

type Tab = "open" | "today" | Exclude<ProspectStage, "dnc">;
const NOT_SET = "Not set";
const COLS = "minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1.2fr) 120px 140px minmax(0,.9fr)";
const inTab = (prospect: Prospect, tab: Tab) => (tab === "open" ? STAGE_OPEN(prospect.stage) : tab === "today" ? isDue(prospect) : tab === "no" ? prospect.stage === "no" || prospect.stage === "dnc" : prospect.stage === tab);

export default function ProspectsPage() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { prospectId } = useParams();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>("open");
  const [adding, setAdding] = useState(false);
  const list = useQuery({ queryKey: ["portal", "prospects"], queryFn: listProspects, refetchInterval: 60_000 });
  const coverage = useQuery({ queryKey: ["portal", "coverage"], queryFn: getCoverage, staleTime: 60_000, enabled: adding });
  useAdminEvents(() => void client.invalidateQueries({ queryKey: ["portal", "prospects"] }), 5_000);
  const all = useMemo(() => list.data?.rows || [], [list.data]);
  const filters = { state: params.get("state") || "", district: params.get("district") || "", area: params.get("area") || "", service: params.get("service") || "" };
  const change = (patch: Partial<typeof filters>) => setParams((before) => { const next = new URLSearchParams(before); for (const [key, value] of Object.entries(patch)) if (value) next.set(key, value); else next.delete(key); return next; }, { replace: true });
  const open = all.filter((item) => STAGE_OPEN(item.stage)).length, due = all.filter((item) => isDue(item)).length, joined = all.filter((item) => item.stage === "joined").length;
  usePortalHeader("Prospects", list.data ? `${plural(open, "person", "people")} we are talking to · ${due} to call today · ${joined} joined` : "People who might join, and where each talk stands");

  const passes = (item: Prospect, ...skip: string[]) => (skip.includes("state") || !filters.state || (item.state ?? NOT_SET) === filters.state) && (skip.includes("district") || !filters.district || (item.district ?? NOT_SET) === filters.district)
    && (skip.includes("area") || !filters.area || (item.area ?? NOT_SET) === filters.area) && (skip.includes("service") || !filters.service || item.services.includes(filters.service));
  const tally = (read: (item: Prospect) => string[], ...skip: string[]) => {
    const rows = all.filter((item) => inTab(item, tab) && passes(item, ...skip)), map = new Map<string, number>();
    for (const item of rows) for (const value of read(item)) map.set(value, (map.get(value) || 0) + 1);
    return { total: rows.length, options: [...map].map(([value, count]) => ({ value, label: value, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)) };
  };
  const states = tally((item) => [item.state ?? NOT_SET], "state", "district", "area"), districts = tally((item) => [item.district ?? NOT_SET], "district", "area"), areas = tally((item) => [item.area ?? NOT_SET], "area"), services = tally((item) => item.services, "service");
  const shown = all.filter((item) => inTab(item, tab) && passes(item));
  const filtered = Object.values(filters).some(Boolean);
  const close = () => navigate({ pathname: "/admin/prospects", search: params.toString() });

  return (
    <div className="adm-stack cv" data-testid="prospects-page">
      <div className="ap-bar">
        <PillTabs<Tab> label="Prospects" value={tab} onChange={setTab} items={([["open", "All open"], ["today", "Call today"], ["new", "To call"], ["called", "Called"], ["interested", "Interested"], ["sent", "Sign-up sent"], ["joined", "Joined"], ["no", "Not interested"]] as [Tab, string][]).map(([key, label]) => { const n = all.filter((item) => inTab(item, key) && passes(item)).length; return { key, label, count: n, warn: key === "today" && n > 0 }; })} />
        <div className="ap-row" style={{ gap: 8 }}><Btn icon="map" onClick={() => navigate("/admin/coverage")}>Coverage map</Btn><Btn variant="dark" icon="person_add" onClick={() => setAdding(true)}>Add a prospect</Btn></div>
      </div>
      <div className="ap-filters cv-filters is-list">
        <CountSelect label="State" all="All states" icon="map" value={filters.state} total={states.total} options={states.options} onChange={(state) => change({ state, district: "", area: "" })} />
        <CountSelect label="District" all="All districts" icon="near_me" value={filters.district} total={districts.total} options={districts.options} onChange={(district) => change({ district, area: "" })} />
        <CountSelect label="Area" all="All areas" icon="location_on" value={filters.area} total={areas.total} options={areas.options} onChange={(area) => change({ area })} />
        <CountSelect label="Service" all="All services" icon="build" value={filters.service} total={services.total} options={services.options.map((item) => ({ ...item, label: service(item.value) }))} onChange={(value) => change({ service: value })} />
        {filtered ? <button type="button" className="cv-link" onClick={() => change({ state: "", district: "", area: "", service: "" })}>Clear</button> : null}
      </div>
      {list.isError ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : !list.data ? <Loading height={360} label="Loading prospects" /> : !shown.length ? (
        <Empty icon="call" title={all.length ? "No one here" : "No prospects yet"} sub={all.length ? "Try another stage or place." : "Open a gap on the coverage map and press Find technicians here, or add someone you spoke to."} />
      ) : (
        <Table label="Prospects" testId="prospects-table" cols={COLS} minWidth={1040} head={["Person", "Number", "Area", "Services", "Stage", "Next call", "With"]} foot={<span>{plural(shown.length, "person", "people")} · people who are not interested are deleted after some months</span>}>
          {shown.map((item) => (
            <Row key={String(item.id)} cols={COLS} label={item.name} onClick={() => navigate({ pathname: `/admin/prospects/${item.id}`, search: params.toString() })}>
              <Cell><Who initials={initials(item.name)} name={item.name} sub={item.shop || "—"} /></Cell>
              <Cell>{item.phone ? <span className="ap-num">{item.phone}</span> : <span className="ap-faint">Hidden</span>}</Cell>
              <Cell><Two top={item.area ?? NOT_SET} bottom={item.district ?? ""} /></Cell>
              <Cell><Two top={item.services.map(service).join(", ") || "Not asked yet"} bottom={item.radiusKm ? `Goes ${item.radiusKm} km` : ""} /></Cell>
              <Cell><Pill tone={STAGES[item.stage].tone}>{STAGES[item.stage].label}</Pill></Cell>
              <Cell><span className={isDue(item) ? "ap-warn" : undefined}>{item.nextCallAt ? dayAndTime(item.nextCallAt) : "—"}</span></Cell>
              <Cell><span className="ap-faint">{item.owner || "—"}</span></Cell>
            </Row>
          ))}
        </Table>
      )}
      {prospectId ? <ProspectPanel id={prospectId} onClose={close} /> : null}
      {adding && coverage.data ? <AddProspectDialog place={null} services={coverage.data.services} trucks={[...new Set(coverage.data.technicians.flatMap((item) => item.trucks))]} vehicles={[...new Set(coverage.data.technicians.flatMap((item) => item.can.map((key) => key.split("|")[1])))]} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

function ProspectPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ["portal", "prospects", id], queryFn: () => getProspect(id) });
  const [note, setNote] = useState("");
  const [next, setNext] = useState("");
  const [asking, setAsking] = useState(false);
  useEffect(() => { setNote(""); setNext(""); setAsking(false); }, [id]);
  const log = useMutation({
    mutationFn: (outcome: ProspectOutcome) => logProspectCall(id, { outcome, note: note.trim() || undefined, ...(next ? { nextCallAt: new Date(next).toISOString() } : {}) }),
    onSuccess: (item) => { client.setQueryData(["portal", "prospects", id], item); setNote(""); setNext(""); setAsking(false); void client.invalidateQueries({ queryKey: ["portal"] }); toast.success(`${STAGES[item.stage].label}`); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save this."),
  });
  const item = query.data;
  if (!item) return <Panel label="Prospect" title={query.isError ? "Prospect" : "Loading…"} onClose={onClose} width={460}><div className="cv-pad">{query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : <Loading label="Loading this person" />}</div></Panel>;
  const open = STAGE_OPEN(item.stage);
  return (
    <Panel label={item.name} title={item.name} badge={<Pill tone={STAGES[item.stage].tone}>{STAGES[item.stage].label}</Pill>} sub={[item.shop, item.area, item.district].filter(Boolean).join(" · ") || "No place yet"} onClose={onClose} width={460} testId="prospect-panel"
      foot={<>{item.area ? <Btn onClick={() => navigate(`/admin/coverage?${new URLSearchParams({ state: item.state ?? "", district: item.district ?? "", area: item.area ?? "" })}`)}>See on map</Btn> : null}
        {item.joinedTechnicianId ? <Btn variant="dark" onClick={() => navigate(`/admin/technicians/${item.joinedTechnicianId}`)}>Open record</Btn> : null}
        {open && item.phone ? <a className="ap-btn is-dark" target="_blank" rel="noopener noreferrer" href={signupMessageUrl(item, window.location.origin)} onClick={() => log.mutate("link_sent")}><Icon name="send" />Send sign-up link</a> : null}</>}>
      <div className="cv-scroll"><div className="cv-pad">
        {item.stage === "dnc" ? <Note tone="bad" icon="block">They asked us not to call again. Their details are gone; only the number is kept, hidden, so that nobody calls by mistake.</Note> : null}
        {item.stage === "joined" ? <Note tone="ok" icon="check_circle">They signed up with this number, so this moved to Joined by itself.</Note> : null}
        {item.phone ? <div className="cv-call"><b>{item.phone}</b>{open ? <a className="ap-btn is-dark" href={`tel:${item.phone.replace(/[^\d+]/g, "")}`}><Icon name="call" />Call</a> : null}</div> : null}
        {open ? (
          <div className="cv-field" role="group" aria-label="How did the call go?"><span>How did the call go?</span>
            <div className="cv-form"><input aria-label="Note" placeholder="Note" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} /><input aria-label="Next call" type="datetime-local" value={next} onChange={(event) => setNext(event.target.value)} /></div>
            <div className="cv-wrap">{CALL_OUTCOMES.map((outcome) => <button key={outcome.key} type="button" className={`cv-out${outcome.key === "do_not_call" ? " is-bad" : ""}`} disabled={log.isPending} onClick={() => (outcome.key === "do_not_call" ? setAsking(true) : log.mutate(outcome.key))}>{outcome.label}</button>)}</div>
            {asking ? <div role="alertdialog" aria-label="Don’t call again" className="cv-ask-box"><p>Their name, shop and notes are deleted, and no one can call or add them again.</p><div className="ap-row"><Btn size="sm" onClick={() => setAsking(false)}>Keep</Btn><Btn size="sm" variant="danger" disabled={log.isPending} onClick={() => log.mutate("do_not_call")}>Delete and don’t call</Btn></div></div> : null}
          </div>
        ) : null}
        {item.stage === "dnc" ? null : <KV rows={[["Services", item.services.map(service).join(", ") || "Not asked yet"], ["Goes", item.radiusKm ? `${item.radiusKm} km` : "Not asked yet"], ["Vehicles", item.vehicles.map(vehicleName).join(", ") || "Not asked yet"], ["Tow trucks", item.towTrucks.map(truckName).join(", ") || "—"], ["Goes to the customer", item.goesToCustomer == null ? "Not asked yet" : item.goesToCustomer ? "Yes" : "No"], ["Next call", item.nextCallAt ? dayAndTime(item.nextCallAt) : "Not set"]]} />}
        <div className="cv-field"><span>History</span><Timeline items={item.events.map((event) => ({ time: event.at ? dayAndTime(event.at) : "", tone: event.outcome === "do_not_call" ? "bad" : event.outcome === "joined" ? "ok" : event.outcome === "note" ? "note" : "", title: OUTCOMES[event.outcome] ?? event.outcome, sub: [event.note, event.by].filter(Boolean).join(" · ") || undefined }))} /></div>
      </div></div>
    </Panel>
  );
}
