import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { useGeolocation } from "@/hooks/useGeolocation";
import { formatIndianMobile, nextMobileDigits } from "@/lib/phoneLogin";
import { askToJoin, joinProblem, missingDetails, type JoinField, type JoinProblem } from "@/services/technicianJoinService";
import { SIGNUP_SERVICES } from "@/utils/technicianSignupPricing";
import { Field, FormProblem } from "./Field";
import { tick } from "./kit";
import { to } from "./paths";

const MISSING: Record<JoinField, string> = {
  name: "Please write your name", phone: "Please write your 10 digit mobile number", services: "Please choose at least one kind of work", area: "Please write where you work",
};
const PROBLEM: Record<JoinProblem, string> = {
  wait: "You have sent this a few times. Please wait a little and try again.",
  offline: "There is no connection. Check your internet and try again.",
  failed: "Your details could not be sent. Please try again.",
};

/** The same four details as in the app. The office sees them under Applications, and calls back. */
export function JoinForm() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [services, setServices] = useState<string[]>([]);
  const [area, setArea] = useState("");
  const [state, setState] = useState<"form" | "checked" | "sending" | "sent">("form");
  const [problem, setProblem] = useState<JoinProblem | null>(null);
  const here = useGeolocation();
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const point = here.loading ? null : here.coordinates;
  const place = point && here.place ? [here.place.title, here.place.subtitle].filter(Boolean).join(", ") : "";
  const details = { name, phone, services, area: point ? place : area, point };
  const missing = state === "form" ? [] : missingDetails(details);
  const error = (field: JoinField) => (missing.includes(field) ? MISSING[field] : undefined);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (state === "sending" || here.loading) return;
    setProblem(null);
    if (missingDetails(details).length) { setState("checked"); return; }
    const controller = (request.current = new AbortController());
    setState("sending");
    try {
      await askToJoin(details, { language: "en", signal: controller.signal });
      setState("sent");
    } catch (reason) {
      if (controller.signal.aborted) return;
      setProblem(joinProblem(reason));
      setState("checked");
    }
  };

  if (state === "sent") {
    return (
      <div className="jfm ok3" role="status">
        {tick}
        <b className="h3">Thank you. We will call you back</b>
        <p className="p">Keep your phone close. We help you set up the rest.</p>
      </div>
    );
  }
  return (
    <form className="jfm" noValidate onSubmit={send} data-testid="join-form">
      <Field label="Your name" error={error("name")}>{(field) => <input {...field} type="text" autoComplete="name" maxLength={80} placeholder="As people know you" value={name} onChange={(event) => setName(event.target.value)} />}</Field>
      <Field label="Mobile number" error={error("phone")}>{(field) => <input {...field} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10 digits" value={formatIndianMobile(phone)} onChange={(event) => setPhone((now) => nextMobileDigits(now, event.target.value))} />}</Field>
      <fieldset>
        <legend className="lg2">What do you do?</legend>
        <div className="pills">
          {SIGNUP_SERVICES.map((service) => {
            const chosen = services.includes(service.id);
            return <button key={service.id} type="button" className={chosen ? "on" : undefined} aria-pressed={chosen} onClick={() => setServices((now) => (chosen ? now.filter((id) => id !== service.id) : [...now, service.id]))}>{service.label}</button>;
          })}
        </div>
        {error("services") ? <p className="bad" role="alert">{error("services")}</p> : null}
      </fieldset>
      {point ? (
        <div className="fl"><span>Your area</span><p className="p">{place || "We have the place you are at now"}. <button type="button" className="go" onClick={here.reset}>Change it</button></p></div>
      ) : (
        <Field label="Your area" error={error("area")}>{(field) => (
          <>
            <input {...field} type="text" autoComplete="off" maxLength={120} placeholder="Town or area" value={area} onChange={(event) => setArea(event.target.value)} />
            <button type="button" className="go near" disabled={here.loading} onClick={here.requestLocation}>{here.loading ? "Finding you" : "Use the place I am at now"}</button>
            {here.errorCode ? <p className="bad" role="alert">We could not find the place. Please write it.</p> : null}
          </>
        )}</Field>
      )}
      {problem ? <FormProblem>{PROBLEM[problem]}</FormProblem> : null}
      <button type="submit" className="btn" disabled={state === "sending" || here.loading}>{state === "sending" ? "Sending" : "Send my details"}</button>
      <p className="sm">Already with us? <Link to={to.technicianLogin} style={{ fontWeight: 600 }}>Partner login</Link></p>
    </form>
  );
}
