import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { PartnerAuthShell } from "@/components/technician/PartnerAuthShell";
import { useTypingFocus } from "@/hooks/useTypingFocus";
import { formatIndianMobile, isIndianMobile, nextMobileDigits } from "@/lib/phoneLogin";
import { TECH_SUPPORT_PHONE } from "@/lib/technicianApp";
import { useTechText } from "@/lib/technicianLanguage";
import type { TechTextKey } from "@/lib/technicianText";
import { cn } from "@/lib/utils";
import { askForCall, lastAsked, passwordProblem, type PasswordProblem } from "@/services/technicianPasswordService";

// Forgot password: one number, one button. The office calls back on the number on the technician's
// record, checks it is them and reads out a temporary password. No SMS, no email.

type Problem = "empty" | "number" | PasswordProblem;
const PROBLEM_TEXT: Partial<Record<Problem, [TechTextKey, TechTextKey]>> = {
  empty: ["login.number", "login.numberSub"],
  number: ["login.number", "login.numberSub"],
  wait: ["login.wait", "login.waitSub"],
  offline: ["login.offline", "login.offlineSub"],
};
const problemText = (problem: Problem): [TechTextKey, TechTextKey] => PROBLEM_TEXT[problem] ?? ["pw.failed", "pw.failedSub"];

const LOCALE = { en: "en-IN", ta: "ta-IN", hi: "hi-IN" } as const;

export default function TechnicianPasswordHelp() {
  const { lang, t } = useTechText();
  const navigate = useNavigate();
  const location = useLocation();
  const fromLogin = (location.state as { digits?: unknown } | null)?.digits;
  const asked = useState(() => lastAsked())[0];

  const [digits, setDigits] = useState(() => (typeof fromLogin === "string" ? fromLogin.replace(/\D/g, "").slice(-10) : asked?.digits ?? ""));
  const [sentAt, setSentAt] = useState<number | null>(() => (asked && (!fromLogin || fromLogin === asked.digits) ? asked.at : null));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const phoneId = useId();
  const phoneInput = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const focus = useTypingFocus();

  useEffect(() => () => request.current?.abort(), []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (request.current) return;
    if (!digits || !isIndianMobile(digits)) {
      setProblem(digits ? "number" : "empty");
      phoneInput.current?.focus();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setProblem(null);
    setBusy(true);
    try {
      await askForCall(digits, { signal: controller.signal });
      setSentAt(Date.now());
    } catch (error) {
      if (!controller.signal.aborted) setProblem(passwordProblem(error));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };

  const toLogin = () => navigate("/technician/login", { state: { digits } });

  if (sentAt != null) {
    const time = new Date(sentAt).toLocaleTimeString(LOCALE[lang], { hour: "numeric", minute: "2-digit" });
    return (
      <PartnerAuthShell testId="technician-password-help" onBack={toLogin}>
        <div className="lgp-sent" role="status">
          <span className="lgp-sent-ic" aria-hidden="true"><MaterialSymbol name="call" /></span>
          <h1 className="lgp-title">{t("help.sentTitle")}</h1>
          <p className="lgp-lead">
            {t("help.sentSub", { phone: `+91 ${formatIndianMobile(digits)}` })} <span className="lgp-faint">{t("help.sentAt", { time })}</span>
          </p>
        </div>
        <section className="lgp-card" aria-labelledby={`${phoneId}-when`}>
          <h2 id={`${phoneId}-when`}>{t("help.whenTitle")}</h2>
          <ul>
            <li><MaterialSymbol name="badge" />{t("help.when1")}</li>
            <li><MaterialSymbol name="edit_note" />{t("help.when2")}</li>
            <li><MaterialSymbol name="schedule" />{t("help.when3")}</li>
          </ul>
        </section>
        <button type="button" className="lg-go" onClick={toLogin}>{t("help.backToLogin")}</button>
        <button type="button" className="lgp-quiet" onClick={() => { setSentAt(null); window.setTimeout(() => phoneInput.current?.focus(), 0); }}>
          {t("help.changeNumber")}
        </button>
        <div className="lgp-help">
          <a href={`tel:${TECH_SUPPORT_PHONE}`}><MaterialSymbol name="call" />{t("help.callNow")}</a>
        </div>
      </PartnerAuthShell>
    );
  }

  const [title, sub] = problem ? problemText(problem) : [null, null];
  const bad = problem === "empty" || problem === "number";
  return (
    <PartnerAuthShell testId="technician-password-help" onBack={toLogin} typing={focus.typing}>
      <h1 className="lgp-title">{t("help.title")}</h1>
      <p className="lgp-lead">{t("help.sub")}</p>
      {title && sub ? (
        <div className="lg-banner lgp-banner" role="alert" data-problem={problem}>
          <MaterialSymbol name="error" />
          <div><b>{t(title)}</b><span>{t(sub)}</span></div>
        </div>
      ) : null}
      <ol className="lgp-steps" aria-label={t("help.how")}>
        <li><i aria-hidden="true">1</i><span>{t("help.step1")}</span></li>
        <li><i aria-hidden="true">2</i><span>{t("help.step2")}</span></li>
        <li><i aria-hidden="true">3</i><span>{t("help.step3")}</span></li>
      </ol>
      <form noValidate onSubmit={submit} onFocus={focus.onFocus} onBlur={focus.onBlur}>
        <div className={cn("lg-field lg-phone", digits && "has-value", bad && "is-bad")}>
          <span className="lg-cc">+91</span>
          <div className="lg-fill">
            <label className="lg-label" htmlFor={phoneId}>{t("login.phone")}</label>
            <input
              ref={phoneInput}
              id={phoneId}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              enterKeyHint="send"
              value={formatIndianMobile(digits)}
              onChange={(event) => {
                setDigits((previous) => nextMobileDigits(previous, event.target.value));
                setProblem(null);
              }}
              aria-invalid={bad || undefined}
              disabled={busy}
            />
          </div>
        </div>
        <button type="submit" className={cn("lg-go", busy && "is-busy")} disabled={busy}>
          {busy ? <><i aria-hidden="true" />{t("help.busy")}</> : <><MaterialSymbol name="call" />{t("help.go")}</>}
        </button>
      </form>
      <div className="lgp-help">
        <a href={`tel:${TECH_SUPPORT_PHONE}`}><MaterialSymbol name="call" />{t("help.callNow")}</a>
        <Link to="/technician/forgot-password/email">{t("help.email")}</Link>
      </div>
    </PartnerAuthShell>
  );
}
