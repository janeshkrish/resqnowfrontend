import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { PartnerAuthShell } from "@/components/technician/PartnerAuthShell";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useIsPhone } from "@/hooks/use-mobile";
import { formatIndianMobile, nextMobileDigits } from "@/lib/phoneLogin";
import { TECH_SUPPORT_PHONE } from "@/lib/technicianApp";
import { useTechText } from "@/lib/technicianLanguage";
import type { TechTextKey } from "@/lib/technicianText";
import { cn } from "@/lib/utils";
import { askToJoin, joinProblem, missingDetails, type JoinField, type JoinProblem } from "@/services/technicianJoinService";
import { SIGNUP_SERVICES } from "@/utils/technicianSignupPricing";

// Technician sign-up starts here: call the team, or leave four details and get a call. The full form
// (/technician/register/form) is sent by the office after they have spoken.

const SUPPORT_WORDS = `+91 ${formatIndianMobile(TECH_SUPPORT_PHONE.slice(-10))}`;
const FIELD_ERROR: Record<JoinField, TechTextKey> = { name: "join.needName", phone: "join.needPhone", services: "join.needServices", area: "join.needArea" };
const PROBLEM_TEXT: Record<JoinProblem, [TechTextKey, TechTextKey]> = {
  wait: ["login.wait", "login.waitSub"],
  offline: ["login.offline", "login.offlineSub"],
  failed: ["join.failed", "join.failedSub"],
};

export default function TechnicianJoin() {
  const { lang, t } = useTechText();
  const navigate = useNavigate();
  const isPhone = useIsPhone();
  const id = useId();
  const [name, setName] = useState("");
  const [digits, setDigits] = useState("");
  const [services, setServices] = useState<string[]>([]);
  const [typedArea, setTypedArea] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<JoinProblem | null>(null);
  const [sent, setSent] = useState(false);
  const here = useGeolocation();
  const request = useRef<AbortController | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);
  const areaInput = useRef<HTMLInputElement>(null);
  const firstService = useRef<HTMLButtonElement>(null);
  const sentTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (sent) sentTitle.current?.focus({ preventScroll: true });
  }, [sent]);

  // The place is shown once it has a name; without one, the spot itself is enough for the office.
  const point = here.loading ? null : here.coordinates;
  const place = point ? here.place : null;
  const foundArea = place ? (place.subtitle.toLowerCase().includes(place.title.toLowerCase()) ? place.subtitle : [place.title, place.subtitle].filter(Boolean).join(", ")) : "";
  const underPlace = place ? place.subtitle.split(", ").filter((part) => part.toLowerCase() !== place.title.toLowerCase()).join(", ") : "";
  const details = { name, phone: digits, services, area: point ? foundArea : typedArea, point };
  const missing = tried ? missingDetails(details) : [];
  const serviceNames = SIGNUP_SERVICES.filter((service) => services.includes(service.id)).map((service) => t(`service.${service.id}` as TechTextKey)).join(", ");

  const toggle = (service: string) => setServices((now) => (now.includes(service) ? now.filter((item) => item !== service) : [...now, service]));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (request.current || here.loading) return;
    setTried(true);
    setProblem(null);
    const [first] = missingDetails(details);
    if (first) {
      ({ name: nameInput, phone: phoneInput, services: firstService, area: areaInput })[first].current?.focus();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      await askToJoin(details, { language: lang, signal: controller.signal });
      setSent(true);
    } catch (error) {
      if (!controller.signal.aborted) setProblem(joinProblem(error));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  const back = () => {
    if (sent) setSent(false);
    else if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1);
    else navigate("/");
  };
  const errorLine = (field: JoinField) => (missing.includes(field) ? (
    <p className="lgj-err" id={`${id}-${field}-error`} role="alert"><MaterialSymbol name="error" />{t(FIELD_ERROR[field])}</p>
  ) : null);
  const wrong = (field: JoinField) => (missing.includes(field) ? { "aria-invalid": true, "aria-describedby": `${id}-${field}-error` } : {});

  if (sent) {
    const [before, after = ""] = t("join.sentSub", { phone: "\n" }).split("\n");
    return (
      <PartnerAuthShell testId="technician-join" className="is-join" onBack={back}>
        <div className="lgp-sent" role="status">
          <span className="lgp-sent-ic" aria-hidden="true"><MaterialSymbol name="call" /></span>
          <h1 className="lgp-title" ref={sentTitle} tabIndex={-1}>{t("join.sentTitle")}</h1>
          <p className="lgp-lead">{before}<b className="lgj-nb">+91 {formatIndianMobile(digits)}</b>{after}</p>
        </div>
        <section className="lgp-card" aria-labelledby={`${id}-you`}>
          <h2 id={`${id}-you`}>{t("join.you")}</h2>
          <dl className="lgj-you">
            <div><dt>{t("join.youName")}</dt><dd>{name.trim()}</dd></div>
            <div><dt>{t("join.youServices")}</dt><dd>{serviceNames}</dd></div>
            <div><dt>{t("join.youArea")}</dt><dd>{details.area.trim() || t("join.placeFound")}</dd></div>
          </dl>
        </section>
        <section className="lgp-card" aria-labelledby={`${id}-next`}>
          <h2 id={`${id}-next`}>{t("join.next")}</h2>
          <ul>
            <li><MaterialSymbol name="call" />{t("join.next1")}</li>
            <li><MaterialSymbol name="edit_note" />{t("join.next2")}</li>
            <li><MaterialSymbol name="badge" />{t("join.next3")}</li>
          </ul>
        </section>
        <a className="lg-go lgj-go" href={`tel:${TECH_SUPPORT_PHONE}`}><MaterialSymbol name="call" />{t("join.call")}</a>
        <button type="button" className="lgp-quiet" onClick={() => setSent(false)}>{t("join.edit")}</button>
      </PartnerAuthShell>
    );
  }

  const [problemTitle, problemSub] = problem ? PROBLEM_TEXT[problem] : [null, null];
  return (
    <PartnerAuthShell testId="technician-join" className="is-join" onBack={back}>
      <h1 className="lgp-title">{t("join.title")}</h1>
      <p className="lgp-lead">{t("join.lead")}</p>
      <section className="lgj-hero" aria-labelledby={`${id}-talk`}>
        <img src="/images/login/technician.webp" alt="" draggable={false} />
        <h2 id={`${id}-talk`}>{t("join.talk")}</h2>
        {/* The company website does not print the number; the button still calls it. */}
        {isPhone && <p>{SUPPORT_WORDS}</p>}
        <a className="lgj-call" href={`tel:${TECH_SUPPORT_PHONE}`}><MaterialSymbol name="call" />{t("join.call")}</a>
      </section>
      <p className="lg-rule">{t("join.or")}</p>
      <form noValidate onSubmit={submit}>
        <div className={cn("lg-field", name && "has-value", missing.includes("name") && "is-bad")}>
          <div className="lg-fill">
            <label className="lg-label" htmlFor={`${id}-name`}>{t("join.name")}</label>
            <input ref={nameInput} id={`${id}-name`} autoComplete="name" maxLength={80} enterKeyHint="next" value={name} disabled={busy}
              onChange={(event) => setName(event.target.value)} {...wrong("name")} />
          </div>
        </div>
        {errorLine("name")}
        <div className={cn("lg-field lg-phone lgj-gap", digits && "has-value", missing.includes("phone") && "is-bad")}>
          <span className="lg-cc">+91</span>
          <div className="lg-fill">
            <label className="lg-label" htmlFor={`${id}-phone`}>{t("login.phone")}</label>
            <input ref={phoneInput} id={`${id}-phone`} type="tel" inputMode="numeric" autoComplete="tel-national" enterKeyHint="done" value={formatIndianMobile(digits)} disabled={busy}
              onChange={(event) => setDigits((previous) => nextMobileDigits(previous, event.target.value))} {...wrong("phone")} />
          </div>
        </div>
        {errorLine("phone")}
        <fieldset className={cn("lgj-group", missing.includes("services") && "is-bad")} disabled={busy}>
          <legend>{t("join.services")}<small>{t("join.servicesSub")}</small></legend>
          <div className="lgj-services">
            {SIGNUP_SERVICES.map((service, index) => (
              <button key={service.id} ref={index === 0 ? firstService : undefined} type="button" aria-pressed={services.includes(service.id)} onClick={() => toggle(service.id)}>
                <img src={`/images/home/services/${service.id}.webp`} alt="" draggable={false} />
                <span>{t(`service.${service.id}` as TechTextKey)}</span>
                <MaterialSymbol name="check" />
              </button>
            ))}
          </div>
          {errorLine("services")}
        </fieldset>
        <div className="lgj-group" role="group" aria-labelledby={`${id}-where`}>
          <p className="lgj-label" id={`${id}-where`}>{t("join.where")}</p>
          {point ? (
            <div className="lgj-place" role="status">
              <MaterialSymbol name="location_on" />
              <div><b>{place?.title || t("join.placeFound")}</b>{underPlace}</div>
              <button type="button" disabled={busy} onClick={() => { here.reset(); window.setTimeout(() => areaInput.current?.focus(), 0); }}>{t("join.change")}</button>
            </div>
          ) : (
            <>
              <button type="button" className="lgj-gps" disabled={busy || here.loading} onClick={here.requestLocation}>
                <MaterialSymbol name="my_location" />{t(here.loading ? "join.finding" : "join.gps")}
              </button>
              {here.errorCode ? <p className="lgj-err" role="alert"><MaterialSymbol name="error" />{t("join.noPlace")}</p> : null}
              <div className={cn("lg-field lgj-gap", typedArea && "has-value", missing.includes("area") && "is-bad")}>
                <div className="lg-fill">
                  <label className="lg-label" htmlFor={`${id}-area`}>{t("join.area")}</label>
                  <input ref={areaInput} id={`${id}-area`} autoComplete="off" maxLength={120} enterKeyHint="done" value={typedArea} disabled={busy}
                    onChange={(event) => setTypedArea(event.target.value)} {...wrong("area")} />
                </div>
              </div>
            </>
          )}
          {errorLine("area")}
        </div>
        {problemTitle && problemSub ? (
          <div className="lg-banner lgp-banner lgj-banner" role="alert" data-problem={problem}>
            <MaterialSymbol name="error" />
            <div><b>{t(problemTitle)}</b><span>{t(problemSub)}</span></div>
          </div>
        ) : null}
        <button type="submit" className={cn("lg-go lgj-go", busy && "is-busy")} disabled={busy || here.loading}>
          {busy ? <><i aria-hidden="true" />{t("help.busy")}</> : <><MaterialSymbol name="call" />{t("join.go")}</>}
        </button>
        <p className="lgj-why">{t("join.why")}</p>
      </form>
      <p className="lgj-had">{t("join.had")} <Link to="/technician/login">{t("login.go")}</Link></p>
    </PartnerAuthShell>
  );
}
