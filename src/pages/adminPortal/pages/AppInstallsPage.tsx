import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { cn } from "@/lib/utils";
import { getAppInstallSummary, listAppInstallations, type AnalyticsSetup } from "../api/appAnalyticsApi";
import { ago, count, dateLong } from "../format";
import { Card, Cell, Columns, Empty, ErrorState, HBars, Icon, Kpis, Loading, Note, Pager, Row, Select, Table, usePortalHeader } from "../ui";

const PERIODS = [7, 30, 90];
const COLS = "minmax(130px,1.4fr) 130px 140px 110px minmax(130px,1fr)";
/** The database keeps times as "2026-12-01 15:30:00.000", in UTC but without saying so. */
const utc = (value: string | null) => (value ? `${value.replace(" ", "T").replace(/Z$/, "")}Z` : null);

type Step = { key: string; ok: boolean; title: string; text: string };
/** Counting needs four things in a row. Each is named, so "no numbers" always comes with its reason. */
function stepsOf(setup: AnalyticsSetup, reported: number): Step[] {
  const { collection, storage, download } = setup;
  return [
    { key: "collection", ok: collection, title: collection ? "Counting is on" : "Counting is switched off on the server", text: collection ? "The server accepts reports from the app." : "In Railway, remove APP_ANALYTICS_ENABLED or set it to true, then deploy." },
    { key: "storage", ok: storage === "ready", title: storage === "ready" ? "The database is ready" : storage === "failed" ? "The database could not be prepared" : "The database is being prepared", text: storage === "ready" ? "Reports are kept." : "It is tried again by itself every minute." },
    { key: "download", ok: download.state === "ready", title: download.state === "ready" ? `The website's app download works${download.version ? ` (${download.version})` : ""}` : download.state === "unknown" ? "The website's app download could not be checked" : "The website's app download does not work", text: download.state === "ready" ? "Each download from the website is counted." : download.state === "unknown" ? "It is checked again by itself." : download.reason === "no_file" ? "There is no app file on the server, so nobody can download it." : "It waits for an app release that has not been published, so people get an error and nothing can be counted." },
    { key: "reports", ok: reported > 0, title: reported > 0 ? `${count(reported)} ${reported === 1 ? "phone has" : "phones have"} reported` : "No phone has reported yet", text: reported > 0 ? "A phone reports after its owner allows it in the app." : "Version 1.4.8 and older were built without counting. People need the next app release, and have to allow it there." },
  ];
}

function Setup({ setup, reported }: { setup: AnalyticsSetup; reported: number }) {
  const steps = stepsOf(setup, reported);
  return (
    <Card title="What is needed before anything is counted" label="Setup">
      <ul className="ai-steps">
        {steps.map((step) => (
          <li key={step.key} className={cn(step.ok && "is-ok")} data-testid={`setup-${step.key}`} data-ok={step.ok}>
            <Icon name={step.ok ? "check_circle" : "error"} />
            <div><b>{step.title}</b><span>{step.text}</span></div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function AppInstallsPage() {
  const [days, setDays] = useState(30), [role, setRole] = useState("all"), [version, setVersion] = useState(""), [page, setPage] = useState(1);
  usePortalHeader("App installs", "Android phones that reported, and downloads from the website · India days");
  const summary = useQuery({ queryKey: ["portal", "app-installs", days], queryFn: () => getAppInstallSummary({ days }), refetchInterval: (query) => (query.state.data?.state === "preparing" ? 5_000 : 60_000) });
  const list = useQuery({ queryKey: ["portal", "app-installs-list", days, role, version, page], queryFn: () => listAppInstallations({ days, role, version, page, limit: 25 }), enabled: summary.data?.state === "ready" });
  const r = summary.data?.state === "ready" ? summary.data : null, rows = list.data?.state === "ready" ? list.data : null;
  const setup = summary.data?.setup;
  const reported = r?.totals.installations ?? 0;
  const incomplete = Boolean(setup && stepsOf(setup, reported).some((step) => !step.ok));
  return (
    <div className="adm-stack" data-testid="app-installs-page">
      <div className="ap-bar">
        <div className="ap-seg" role="radiogroup" aria-label="Period">
          {PERIODS.map((n) => <button key={n} type="button" role="radio" aria-checked={days === n} className={days === n ? "is-on" : undefined} onClick={() => { setDays(n); setVersion(""); setPage(1); }}>{n} days</button>)}
        </div>
      </div>
      <Note>Only phones whose owner allowed it are counted, so this is not every install. A download does not prove an install. Someone can be both a customer and a technician.</Note>
      {summary.isError && !summary.data ? <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
        : summary.data?.state === "disabled" ? <><Card title="App analytics is disabled"><p className="ai-text">Nothing is being counted, so there are no totals to show.</p></Card>{setup ? <Setup setup={setup} reported={0} /> : null}</>
          : summary.data?.state === "preparing" ? <><Card title={setup?.storage === "failed" ? "Counting cannot start yet" : "Counting is starting"}><p className="ai-text">There are no totals until the database is ready. This page updates by itself.</p></Card>{setup ? <Setup setup={setup} reported={0} /> : null}</>
            : !r ? <Loading label="Loading app analytics" />
              : <>
                {incomplete && setup ? <Setup setup={setup} reported={reported} /> : null}
                {(Boolean(r.health?.dropped) || r.health?.circuitOpen) && <Note tone="warn">Partial coverage: some analytics reports could not be saved. App services and APK delivery remain available.</Note>}
                <Kpis cols={4} items={[
                  { label: "Reported first opens", value: r.totals.installations, note: "Since counting began", testId: "analytics-installations" },
                  { label: "App downloads", value: r.totals.downloads, note: "Since counting began", testId: "analytics-downloads" },
                  { label: "Linked customers", value: r.totals.customers, note: "Signed in on a phone that reports" },
                  { label: "Linked technicians", value: r.totals.technicians, note: "Signed in on a phone that reports" },
                ]} />
                <Card title={`Last ${days} days`}>
                  <Kpis cols={4} items={[{ label: "New phones", value: r.period.installations }, { label: "App downloads", value: r.period.downloads }, { label: "Phones in use", value: r.period.active, testId: "analytics-active" }, { label: "Customers / technicians", value: `${r.period.customers} / ${r.period.technicians}`, note: "Signed in; may overlap" }]} />
                  <p className="ai-text">Downloads without a tracking number: {count(r.totals.unattributedDownloads)}. Linked totals go down when an account is deleted or someone turns reporting off.</p>
                </Card>
                <Card title="New phones each day">{r.perDay.some((day) => day.installations) ? <Columns values={r.perDay.map((x) => x.installations)} labels={r.perDay.map((x, i) => (i % Math.max(1, Math.floor(days / 7)) === 0 ? x.date.slice(5) : ""))} height={220} showValues={days <= 7} gap={days > 30 ? 1 : 4} label="Daily first-seen reported installations" /> : <Empty icon="bar_chart" title="No new phones in this time" />}</Card>
                <Card title="App versions in use">{r.versions.length ? <HBars label="Version distribution" items={r.versions.map((v) => ({ label: `${v.version} (${v.build})`, value: v.installations, fraction: v.installations / Math.max(1, r.period.active) }))} /> : <Empty icon="smartphone" title="No phone was in use in this time" />}</Card>
                <div className="ap-bar">
                  <Select label="Account segment" value={role} onChange={(v) => { setRole(v); setPage(1); }} options={[{ value: "all", label: "All phones" }, { value: "customer", label: "Customer signed in" }, { value: "technician", label: "Technician signed in" }, { value: "never-linked", label: "Never signed in" }, { value: "formerly-linked", label: "Signed in before" }]} />
                  <Select label="App version" value={version} onChange={(v) => { setVersion(v); setPage(1); }} options={[{ value: "", label: "All versions" }, ...Array.from(new Set(r.versions.map((v) => v.version))).map((v) => ({ value: v, label: v }))]} />
                </div>
                <Card title={`Phones in use in the last ${days} days`}>
                  {list.isError ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : !rows ? <Loading /> : <>
                    {rows.total ? <Table label="Reported installations" minWidth={650} cols={COLS} head={["Phone", "First seen", "Last in use", "Version", "Signed in as"]}>
                      {rows.rows.map((row) => (
                        <Row key={row.id} cols={COLS}>
                          <Cell>{row.id.slice(0, 8)}…</Cell><Cell>{dateLong(String(row.firstSeenDay).slice(0, 10))}</Cell><Cell>{ago(utc(row.lastActiveAt)) ?? "—"}</Cell><Cell>{row.version} ({row.build})</Cell>
                          <Cell>{[Number(row.customerLinks) > 0 && "Customer", Number(row.technicianLinks) > 0 && "Technician"].filter(Boolean).join(", ") || (row.everLinked ? "Signed in before" : "Never signed in")}</Cell>
                        </Row>
                      ))}
                    </Table> : <Empty icon="smartphone" title="No phones match" sub={role !== "all" || version ? "Change or clear the filters." : "Phones appear here after they report."} />}
                    {rows.total > 25 ? <Pager page={page} totalPages={Math.max(1, Math.ceil(rows.total / 25))} onPage={setPage} /> : null}
                  </>}
                </Card>
              </>}
    </div>
  );
}
