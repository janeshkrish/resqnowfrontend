import { useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { SIGNUP_SERVICES } from "@/utils/technicianSignupPricing";
import { decideJoinRequest, type JoinRequest } from "./api/portalApi";
import { signupMessageUrl } from "./coverage/names";
import { ago, dateLong, dayAndTime, initials } from "./format";
import { phoneWords, telOf } from "./phoneWords";
import { Btn, Icon, Note, Pill } from "./ui";

// Someone who left a name, a number, their services and where they work on the sign-up page. Call them, then
// approve (WhatsApp opens with the link to the full form) or reject. Only the full form makes a technician.

const LANGUAGE: Record<string, string> = { en: "English", ta: "Tamil", hi: "Hindi" };
const serviceNames = (row: JoinRequest) => row.services.map((id) => SIGNUP_SERVICES.find((item) => item.id === id)?.label || id).join(", ");
const placeOf = (row: JoinRequest) => row.area || (row.lat != null && row.lng != null ? "Pinned on the map" : "—");

export function JoinRequestItem({ row, on, onOpen }: { row: JoinRequest; on: boolean; onOpen: () => void }) {
  return (
    <button type="button" className={`pp-li${on ? " is-on" : ""}`} aria-current={on ? "true" : undefined} aria-label={row.name} onClick={onOpen}>
      <div className="pp-li-top"><b>{row.name}</b><span>{row.askedAt ? ago(row.askedAt) : ""}</span></div>
      <span>{[serviceNames(row), row.area].filter(Boolean).join(" · ")}</span>
      <div className="pw-tags">
        {row.status === "waiting" ? <Pill tone="warn" icon="call">Call them</Pill> : row.status === "selected" ? <Pill tone="go">Waiting for full form</Pill> : null}
        {row.askedCount > 1 ? <Pill>Asked {row.askedCount} times</Pill> : null}
      </div>
    </button>
  );
}

export function JoinRequestDetail({ row, onApproved, onRejected }: { row: JoinRequest; onApproved: () => void; onRejected: () => void }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const formUrl = signupMessageUrl(row, window.location.origin);
  const mapUrl = row.lat != null && row.lng != null ? `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${row.lat},${row.lng}` })}` : null;

  const decide = async (decision: "select" | "reject") => {
    if (decision === "reject" && !note.trim()) { setError("Write the reason first. It is kept on record, not sent to them."); return; }
    setBusy(true);
    setError("");
    try {
      await decideJoinRequest(row.id, decision, note.trim());
      toast.success(decision === "select" ? `${row.name} approved · press send in WhatsApp` : `${row.name} rejected`);
      if (decision === "select") onApproved();
      await queryClient.invalidateQueries({ queryKey: ["portal"] });
      if (decision === "reject") onRejected();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="pp-detail" aria-label="Call request" data-testid="join-request">
      <div className="pp-dh">
        <span className="ap-av is-lg" aria-hidden="true">{initials(row.name)}</span>
        <div>
          <h2 className="pj">{row.name}{row.status !== "waiting" ? <Pill tone={row.status === "selected" ? "ok" : "bad"}>{row.status === "selected" ? "Approved" : "Rejected"}</Pill> : null}</h2>
          <span>
            <span><Icon name="call" />{phoneWords(row.phone)}</span>
            {row.askedAt ? <span><Icon name="schedule" />asked {dayAndTime(row.askedAt)}</span> : null}
          </span>
        </div>
        <a className="ap-btn" href={telOf(row.phone)}><Icon name="call" />Call {row.name.split(" ")[0]}</a>
      </div>
      <div className="pp-dbody">
        <div className="pp-sec">
          <p className="ap-cap">Their details</p>
          <div className="ap-facts">
            <div className="ap-fact"><span>Name</span><b>{row.name}</b></div>
            <div className="ap-fact"><span>Mobile number</span><b>{phoneWords(row.phone)}</b></div>
            <div className="ap-fact"><span>Services</span><b>{serviceNames(row)}</b></div>
            <div className="ap-fact"><span>Works in</span><b>{placeOf(row)}</b></div>
            <div className="ap-fact"><span>App language</span><b>{LANGUAGE[row.language || ""] || "English"}</b></div>
          </div>
          {mapUrl ? <a className="ap-link" style={{ fontSize: 13 }} href={mapUrl} target="_blank" rel="noopener noreferrer">See the place on the map</a> : null}
          {row.decidedAt ? <><p className="ap-cap" style={{ marginTop: 8 }}>Decision</p><p className="ap-faint" style={{ fontSize: 12.5, fontWeight: 600 }}><b className="ap-strong">{row.status === "selected" ? "Approved" : "Rejected"}</b> by {row.decidedBy || "admin"} · {dateLong(row.decidedAt)}{row.note ? ` · “${row.note}”` : ""}</p></> : null}
        </div>
        <div className="pp-sec">
          <p className="ap-cap">What to do</p>
          {row.technician ? <Note tone="warn"><b>This number is already with us:</b> {row.technician.name}, {row.technician.status}. <Link className="ap-link" to={row.technician.status === "approved" ? `/admin/technicians/${row.technician.id}` : `/admin/applications/${row.technician.id}`}>Open their record</Link></Note> : null}
          <div className="pp-check">
            <div className={row.status === "waiting" ? "is-warn" : ""}><Icon name={row.status === "waiting" ? "call" : "check_circle"} /><span>Call them and answer their questions</span></div>
            <div className={row.status === "selected" ? "" : "is-off"}><Icon name={row.status === "selected" ? "check_circle" : "radio_button_unchecked"} /><span>Approve, and send the full form on WhatsApp</span></div>
            <div className="is-off"><Icon name="radio_button_unchecked" /><span>Check the full form when it comes in here</span></div>
          </div>
          <Note>This short request has no prices, documents or password, so it cannot take jobs yet. When they fill the full form, it comes here to approve as usual.</Note>
        </div>
      </div>
      {error ? <div style={{ padding: "0 20px 12px" }}><Note tone="bad" icon="error">{error}</Note></div> : null}
      {row.status === "waiting" ? (
        <div className="pp-dfoot">
          <input className="ap-in" aria-label="Note for the record" placeholder="Note for the record (needed to reject)" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
          <Btn variant="danger" disabled={busy} onClick={() => void decide("reject")}>Reject</Btn>
          <a className="ap-btn is-dark" href={formUrl} target="_blank" rel="noopener noreferrer" aria-disabled={busy || undefined} onClick={(event) => { if (busy) event.preventDefault(); else void decide("select"); }}><Icon name="check" />Approve and send form</a>
        </div>
      ) : (
        <div className="pp-dfoot">
          <span className="ap-faint ap-grow" style={{ fontSize: 12.5, fontWeight: 700 }}>{row.status === "selected" ? "Waiting for them to fill the full form." : "Changed your mind? Send them the full form."}</span>
          {row.status === "selected" ? (
            <a className="ap-btn is-dark" href={formUrl} target="_blank" rel="noopener noreferrer"><Icon name="chat" />Send the form again</a>
          ) : (
            <a className="ap-btn is-dark" href={formUrl} target="_blank" rel="noopener noreferrer" aria-disabled={busy || undefined} onClick={(event) => { if (busy) event.preventDefault(); else void decide("select"); }}><Icon name="check" />Approve and send form</a>
          )}
        </div>
      )}
    </section>
  );
}
