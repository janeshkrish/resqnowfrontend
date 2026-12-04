import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { recordId, type RecordId } from "@/lib/recordId";
import { useAdminEvents } from "@/pages/adminExtended/monitor/adminLive";
import { SIGNUP_SERVICES } from "@/utils/technicianSignupPricing";
import {
  closePasswordRequest,
  givePasswordForRequest,
  listPasswordRequests,
  markPasswordCallUnanswered,
  type PasswordCloseReason,
  type PasswordRequest,
  type TemporaryPassword,
} from "../api/portalApi";
import { ago, dateLong, dayAndTime, initials } from "../format";
import { phoneWords, telOf } from "../phoneWords";
import { GivenPassword } from "../TemporaryPassword";
import { Btn, Check, Dialog, Empty, ErrorState, Icon, Loading, Note, Pill, Radio, usePortalHeader } from "../ui";

// Technicians who forgot their password. Call the number on their record, check it is them,
// then read out a temporary password. It works once, for a day; the app then asks for their own.

type Filter = "open" | "done";
const EVENTS = ["admin:password_request"];

const OUTCOME: Record<NonNullable<PasswordRequest["outcome"]>, { label: string; tone: "ok" | "bad" | "" }> = {
  temporary_password: { label: "Temporary password given", tone: "ok" },
  self: { label: "Logged in on their own", tone: "ok" },
  not_them: { label: "Not them", tone: "bad" },
  remembered: { label: "They remembered it", tone: "" },
  duplicate: { label: "Asked twice", tone: "" },
  unknown_number: { label: "Unknown number", tone: "" },
  other: { label: "Closed", tone: "" },
};
const CLOSE_REASONS: { reason: PasswordCloseReason; label: string; icon: string }[] = [
  { reason: "not_them", label: "Not them: they did not ask", icon: "block" },
  { reason: "remembered", label: "They remembered it", icon: "lightbulb" },
  { reason: "duplicate", label: "Asked twice", icon: "content_copy" },
  { reason: "unknown_number", label: "Unknown number", icon: "search_off" },
  { reason: "other", label: "Other", icon: "more_horiz" },
];

const serviceNames = (ids: string[]) => ids.map((id) => SIGNUP_SERVICES.find((item) => item.id === id)?.label || id).join(", ");
const nameOf = (row: PasswordRequest) => row.technician?.ownerName || row.technician?.shopName || "Unknown number";

export default function PasswordHelpPage() {
  usePortalHeader("Password help", "Technicians who forgot their password. Call them back, check it is them, give a temporary password.");
  const params = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>("open");
  // The password just given stays on screen until it has been read out, even after the list moves on.
  const [given, setGiven] = useState<{ row: PasswordRequest; password: TemporaryPassword } | null>(null);
  const list = useQuery({ queryKey: ["portal", "password-requests", filter], queryFn: () => listPasswordRequests(filter), refetchInterval: 30_000 });
  useAdminEvents(() => {
    void queryClient.invalidateQueries({ queryKey: ["portal", "password-requests"] });
    void queryClient.invalidateQueries({ queryKey: ["portal", "nav-counts"] });
  }, 1_000, EVENTS);

  const rows = (list.data?.rows || []).flatMap((row) => {
    const id = recordId(row.id);
    return id === null ? [] : [{ ...row, id }];
  });
  const wanted = params.requestId ? recordId(params.requestId) : null;
  const selected = given?.row ?? rows.find((row) => row.id === wanted) ?? (wanted ? null : rows[0] ?? null);
  const nextId = (after: RecordId) => rows.find((row) => row.id !== after)?.id ?? null;
  const open = (id: RecordId | null) => navigate(id ? `/admin/password-help/${id}` : "/admin/password-help");

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["portal", "password-requests"] });
    await queryClient.invalidateQueries({ queryKey: ["portal", "nav-counts"] });
  };

  if (list.isError) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
  if (!list.data) return <Loading height={420} label="Loading password requests" />;
  const counts = list.data.counts;

  return (
    <div className="pp-split" data-testid="password-help-page">
      <div className="pp-list">
        <div style={{ display: "flex" }}>
          <span className="ap-seg" role="radiogroup" aria-label="Password requests">
            {(["open", "done"] as Filter[]).map((key) => (
              <button key={key} type="button" role="radio" aria-checked={filter === key} className={filter === key ? "is-on" : undefined}
                onClick={() => { setFilter(key); setGiven(null); navigate("/admin/password-help"); }}>
                {key === "open" ? "Waiting" : "Done, last 30 days"} · {key === "open" ? counts.open : counts.done}
              </button>
            ))}
          </span>
        </div>
        {rows.length === 0 ? (
          <Empty icon="lock_reset" title={filter === "open" ? "Nobody is waiting" : "Nothing in the last 30 days"}
            sub={filter === "open" ? "When a technician taps Forgot password in the app, they show up here." : undefined} />
        ) : rows.map((row) => <ListItem key={row.id} row={row} on={row.id === selected?.id} onOpen={() => { setGiven(null); open(row.id); }} />)}
      </div>
      {selected ? (
        <Detail
          key={selected.id}
          row={selected}
          given={given?.row.id === selected.id ? given.password : null}
          onGiven={(password) => { setGiven({ row: selected, password }); void refresh(); }}
          onDone={() => { const next = nextId(selected.id); setGiven(null); open(next); }}
          onChanged={refresh}
        />
      ) : <Empty icon="inbox" title={wanted ? "This request is no longer waiting" : "Pick a request"} sub={wanted ? <Link to="/admin/password-help">See who is waiting</Link> : undefined} />}
    </div>
  );
}

function ListItem({ row, on, onOpen }: { row: PasswordRequest; on: boolean; onOpen: () => void }) {
  const t = row.technician;
  const outcome = row.outcome ? OUTCOME[row.outcome] : null;
  return (
    <button type="button" className={`pp-li${on ? " is-on" : ""}`} aria-current={on ? "true" : undefined} aria-label={nameOf(row)} onClick={onOpen}>
      <div className="pp-li-top"><b>{nameOf(row)}</b><span>{ago(row.status === "open" ? row.lastAskedAt || row.createdAt : row.handledAt)}</span></div>
      <span>{t ? [t.shopName !== t.ownerName ? t.shopName : "", t.area].filter(Boolean).join(" · ") || phoneWords(t.phone) : phoneWords(row.phone)}</span>
      <div className="pw-tags">
        {row.status === "open" ? (
          <>
            {!t ? <Pill tone="warn" icon="help">No technician has this number</Pill> : null}
            {row.askedCount > 1 ? <Pill tone="hot">Asked {row.askedCount} times</Pill> : null}
            {row.callAttempts ? <Pill icon="do_not_disturb_on">No answer × {row.callAttempts}</Pill> : null}
            {t && row.askedCount <= 1 && !row.callAttempts ? <Pill icon="call">Call back</Pill> : null}
          </>
        ) : outcome ? <Pill tone={outcome.tone}>{outcome.label}</Pill> : null}
      </div>
    </button>
  );
}

function Detail({ row, given, onGiven, onDone, onChanged }: {
  row: PasswordRequest;
  given: TemporaryPassword | null;
  onGiven: (password: TemporaryPassword) => void;
  onDone: () => void;
  onChanged: () => Promise<void>;
}) {
  const t = row.technician;
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState<"give" | "missed" | "close" | null>(null);
  const [error, setError] = useState("");
  const [closing, setClosing] = useState(false);
  const waiting = row.status === "open" && !given;
  const approved = t?.status === "approved";

  const run = async (kind: "give" | "missed" | "close", action: () => Promise<void>) => {
    setBusy(kind);
    setError("");
    try { await action(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "That did not work. Try again."); }
    finally { setBusy(null); }
  };
  const give = () => run("give", async () => onGiven(await givePasswordForRequest(row.id)));
  const missed = () => run("missed", async () => {
    await markPasswordCallUnanswered(row.id);
    toast.success("Noted. Try again in a while.");
    await onChanged();
  });
  const close = (reason: PasswordCloseReason) => run("close", async () => {
    await closePasswordRequest(row.id, reason);
    setClosing(false);
    toast.success("Request closed");
    await onChanged();
    onDone();
  });

  const history: { icon: string; title: string; when: string | null }[] = [
    { icon: "smartphone", title: row.askedCount > 1 ? `Asked from the app, ${row.askedCount} times` : "Asked from the app", when: row.createdAt },
    ...(row.callAttempts ? [{ icon: "do_not_disturb_on", title: `Called, no answer${row.callAttempts > 1 ? ` (${row.callAttempts} times)` : ""}`, when: row.lastCallAt }] : []),
    ...(row.outcome ? [{ icon: row.outcome === "not_them" ? "block" : "check_circle", title: `${OUTCOME[row.outcome].label}${row.handledBy ? ` · ${row.handledBy}` : ""}`, when: row.handledAt }] : []),
  ];

  return (
    <section className="pp-detail pw-detail" aria-label="Password request" data-testid="password-request">
      <div className="pp-dh">
        <span className="ap-av is-lg" aria-hidden="true">{t ? initials(t.ownerName || t.shopName) : <Icon name="help" />}</span>
        <div>
          <h2 className="pj">
            {t ? <>{t.ownerName || t.shopName}{t.ownerName && t.shopName && t.shopName !== t.ownerName ? <span className="pw-shop"> · {t.shopName}</span> : null}</> : "Unknown number"}
            {row.status !== "open" && row.outcome ? <Pill tone={OUTCOME[row.outcome].tone}>{OUTCOME[row.outcome].label}</Pill> : null}
          </h2>
          <span>
            <span><Icon name="schedule" />asked {dayAndTime(row.createdAt || "")}</span>
            {t?.area ? <span><Icon name="location_on" />{t.area}</span> : null}
            {t ? <span><Icon name="open_in_new" /><Link to={`/admin/technicians/${t.id}`}>Their record</Link></span> : null}
          </span>
        </div>
      </div>

      <div className="pp-dbody pw-body">
        {!t ? (
          <div className="pw-full">
            <Note tone="warn" icon="help">
              <b>No technician has {phoneWords(row.phone)} as their main number.</b> It may be a typing mistake, or someone who is not a ResQNow technician.
              Do not give a password to this number. If you know who it is, find them under Technicians and call the number on their record.
            </Note>
          </div>
        ) : given ? (
          <GivenPassword name={t.ownerName || t.shopName} password={given} onDone={onDone} />
        ) : (
          <>
            <div className="pp-sec">
              <p className="ap-cap"><span className="pw-num">1</span>Call the number on their record</p>
              <div className="pw-call">
                <b className="ap-num">{phoneWords(t.phone)}</b>
                <a className="ap-btn is-dark" href={telOf(t.phone)}><Icon name="call" />Call</a>
              </div>
              {t.alternatePhone ? <p className="pw-faint">Second number {phoneWords(t.alternatePhone)}. Use the main number to check it is them.</p> : null}
              <p className="pw-faint">
                {row.callAttempts ? `Tried ${row.callAttempts} time${row.callAttempts === 1 ? "" : "s"}, last ${ago(row.lastCallAt)}. ` : ""}
                Call only this number, even if someone gives you another.
              </p>
              {waiting ? <div><Btn icon="do_not_disturb_on" size="sm" disabled={busy != null} onClick={() => void missed()}>{busy === "missed" ? "Saving…" : "No answer"}</Btn></div> : null}

              <p className="ap-cap pw-gap"><span className="pw-num">2</span>Check it is them</p>
              <p className="pw-faint">Ask, do not tell. They should say these without help.</p>
              <div className="pw-ask">
                <div><span>Owner’s name</span><b>{t.ownerName || "—"}</b></div>
                <div><span>Shop name</span><b>{t.shopName || "—"}</b></div>
                <div><span>Area</span><b>{t.area || "—"}</b></div>
                <div><span>Services</span><b>{serviceNames(t.services) || "—"}</b></div>
                <div><span>With ResQNow since</span><b>{t.joinedAt ? dateLong(t.joinedAt) : "—"}</b></div>
                <div><span>Last logged in</span><b>{t.lastLoginAt ? ago(t.lastLoginAt) : "Never"}</b></div>
              </div>
            </div>
            <div className="pp-sec">
              <p className="ap-cap"><span className="pw-num">3</span>Give a temporary password</p>
              {!approved ? (
                <Note tone="warn">They are not approved yet, so they cannot log in. Approve their application first.</Note>
              ) : waiting ? (
                <>
                  <div className="pw-tick">
                    <Check on={checked} onChange={setChecked} label="I called the number on their record and they answered correctly">
                      I called <b>{phoneWords(t.phone)}</b> and they answered the questions correctly.
                    </Check>
                  </div>
                  <Btn variant="dark" icon="key" disabled={!checked || busy != null} onClick={() => void give()}>
                    {busy === "give" ? "Making it…" : "Make temporary password"}
                  </Btn>
                  <ul className="pw-what">
                    <li><Icon name="pin" />Eight digits, easy to read out. Works once, for 24 hours.</li>
                    <li><Icon name="logout" />Their old password stops working and their other phones are logged out.</li>
                    <li><Icon name="lock" />After logging in, the app asks them to choose their own.</li>
                  </ul>
                </>
              ) : <p className="pw-faint">This request is closed.</p>}
              <p className="ap-cap pw-gap">History</p>
              <ol className="pw-history">
                {history.map((item, index) => (
                  <li key={index}><Icon name={item.icon} /><span>{item.title}</span><small>{item.when ? dayAndTime(item.when) : ""}</small></li>
                ))}
              </ol>
            </div>
          </>
        )}
      </div>
      {error ? <div style={{ padding: "0 20px 12px" }}><Note tone="bad" icon="error">{error}</Note></div> : null}
      {waiting ? (
        <div className="pp-dfoot">
          <span className="ap-faint ap-grow" style={{ fontSize: 12.5, fontWeight: 700 }}>
            {t ? "Not them, or no longer needed? Close it so nobody calls." : "Close it once you have checked."}
          </span>
          <Btn icon="close" disabled={busy != null} onClick={() => setClosing(true)}>Close request</Btn>
        </div>
      ) : null}
      {closing ? <CloseDialog name={nameOf(row)} known={Boolean(t)} busy={busy === "close"} onClose={() => setClosing(false)} onConfirm={(reason) => void close(reason)} /> : null}
    </section>
  );
}

function CloseDialog({ name, known, busy, onClose, onConfirm }: { name: string; known: boolean; busy: boolean; onClose: () => void; onConfirm: (reason: PasswordCloseReason) => void }) {
  const [reason, setReason] = useState<PasswordCloseReason>(known ? "remembered" : "unknown_number");
  return (
    <Dialog label="Close request" title={`Close ${name}’s request`} sub="Nobody will call them about it. Their password does not change." width={460} onClose={onClose} testId="close-password-request"
      foot={<><Btn onClick={onClose}>Cancel</Btn><Btn variant={reason === "not_them" ? "danger" : "dark"} disabled={busy} onClick={() => onConfirm(reason)}>{busy ? "Closing…" : "Close request"}</Btn></>}>
      <div className="pw-reasons" role="radiogroup" aria-label="Why">
        {CLOSE_REASONS.map((item) => (
          <Radio key={item.reason} name="password-close" on={reason === item.reason} onChange={() => setReason(item.reason)}>{item.label}</Radio>
        ))}
      </div>
      {reason === "not_them" ? <Note tone="warn">Someone else asked with their number. Their password stays as it is; tell them to keep it private.</Note> : null}
    </Dialog>
  );
}
