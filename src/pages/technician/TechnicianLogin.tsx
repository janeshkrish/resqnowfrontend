import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { TechLanguageSheet } from "@/components/technician/app/TechUi";
import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";
import { formatIndianMobile, isIndianMobile, nextMobileDigits } from "@/lib/phoneLogin";
import { TECH_SUPPORT_PHONE } from "@/lib/technicianApp";
import { useTechText } from "@/lib/technicianLanguage";
import { TECH_LANGUAGES, type TechTextKey } from "@/lib/technicianText";
import { cn } from "@/lib/utils";
import { technicianLoginProblem, type TechnicianLoginProblem } from "@/services/technicianAuthService";
import { pendingChoice } from "@/services/technicianPasswordService";

type Problem = TechnicianLoginProblem | "empty" | "number";

const PROBLEM_TEXT: Record<Problem, [TechTextKey, TechTextKey]> = {
  empty: ["login.empty", "login.emptySub"],
  number: ["login.number", "login.numberSub"],
  wrong: ["login.wrong", "login.wrongSub"],
  expired: ["login.expired", "login.expiredSub"],
  pending: ["login.pending", "login.pendingSub"],
  rejected: ["login.rejected", "login.rejectedSub"],
  wait: ["login.wait", "login.waitSub"],
  offline: ["login.offline", "login.offlineSub"],
  failed: ["login.failed", "login.failedSub"],
};

/** Where a technician goes after logging in: the page or the job that asked them to log in, else Home. */
function takePostLoginPath() {
  const technicianReturnUrl = sessionStorage.getItem("technicianReturnUrl");
  if (technicianReturnUrl) {
    sessionStorage.removeItem("technicianReturnUrl");
    return technicianReturnUrl;
  }

  const pendingJobId = sessionStorage.getItem("resqnow_pending_job_deeplink");
  if (pendingJobId) {
    const pendingAlertAction = String(sessionStorage.getItem("resqnow_pending_job_alert_action") || "").trim();
    const pendingOfferId = sessionStorage.getItem("resqnow_pending_job_offer_id");
    sessionStorage.removeItem("resqnow_pending_job_deeplink");
    sessionStorage.removeItem("resqnow_pending_job_alert_action");
    sessionStorage.removeItem("resqnow_pending_job_offer_id");
    const pendingParams = new URLSearchParams();
    pendingParams.set("jobId", pendingJobId);
    if (pendingOfferId) pendingParams.set("offerId", pendingOfferId);
    if (pendingAlertAction) pendingParams.set("alertAction", pendingAlertAction);
    return `/technician/dashboard?${pendingParams.toString()}`;
  }
  return "/technician/dashboard";
}

const TechnicianLogin = () => {
  const { login, isAuthenticated } = useTechnicianAuth();
  const { lang, t } = useTechText();
  const navigate = useNavigate();
  const location = useLocation();

  const [digits, setDigits] = useState(() => {
    // Back from Forgot password with the number already typed.
    const carried = (location.state as { digits?: unknown } | null)?.digits;
    return typeof carried === "string" ? carried.replace(/\D/g, "").slice(-10) : "";
  });
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [typing, setTyping] = useState(false);
  const [choosingLanguage, setChoosingLanguage] = useState(false);

  const phoneId = useId();
  const passwordId = useId();
  const phoneInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const settle = useRef<number>();

  useEffect(() => () => {
    request.current?.abort();
    window.clearTimeout(settle.current);
  }, []);

  // Also covers opening this page while already logged in.
  useEffect(() => {
    if (isAuthenticated) navigate(takePostLoginPath(), { replace: true });
  }, [isAuthenticated, navigate]);

  // While typing on a phone the picture steps aside, so Log in stays above the keyboard. It comes back
  // a moment after leaving the form: a tap on a button must land before anything moves.
  const onFocus = (event: FocusEvent) => {
    window.clearTimeout(settle.current);
    if (event.target instanceof HTMLInputElement) setTyping(true);
  };
  const onBlur = (event: FocusEvent<HTMLFormElement>) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => setTyping(false), 250);
  };

  const submit = useCallback(async (event: FormEvent) => {
    event.preventDefault();
    if (request.current) return;
    if (!digits || !password) {
      setProblem("empty");
      (digits ? passwordInput : phoneInput).current?.focus();
      return;
    }
    if (!isIndianMobile(digits)) {
      setProblem("number");
      phoneInput.current?.focus();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setProblem(null);
    setBusy(true);
    try {
      const result = await login(digits, password, { signal: controller.signal });
      // A temporary password from the office: choose their own before anything else.
      if (result && "chooseNewPassword" in result) {
        pendingChoice.set(result.chooseNewPassword);
        navigate("/technician/new-password");
      }
    } catch (error) {
      if (!controller.signal.aborted) setProblem(technicianLoginProblem(error));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }, [digits, login, navigate, password]);

  const badPhone = problem === "number" || (problem === "empty" && !digits);
  const badPassword = problem === "wrong" || problem === "expired" || (problem === "empty" && !password);

  return (
    <div className={cn("lg is-partner", typing && "is-typing")} lang={lang} data-testid="technician-login">
      <div className="lg-art">
        <div className="lg-art-in">
          <div className="lgp-top">
            <Link to="/" className="lg-logo" aria-label={t("login.homeLink")}>
              <img src="/images/resqnow-wordmark.png" alt="ResQNow" draggable={false} />
            </Link>
            <button type="button" className="lgp-lang" aria-label={t("lang.change")} onClick={() => setChoosingLanguage(true)}>
              <MaterialSymbol name="translate" />
              {TECH_LANGUAGES.find((language) => language.code === lang)?.name}
            </button>
          </div>
          <p className="lgp-tag">{t("login.tag")}</p>
          <img className="lg-pic" src="/images/login/technician.webp" width={1170} height={975} alt="" draggable={false} />
        </div>
      </div>

      <main className="lg-panel">
        <div className="lg-panel-in">
          <h1 className="lgp-title">{t("login.title")}</h1>
          {problem ? (
            <div className="lg-banner lgp-banner" role="alert" data-problem={problem}>
              <MaterialSymbol name="error" />
              <div>
                <b>{t(PROBLEM_TEXT[problem][0])}</b>
                <span>{t(PROBLEM_TEXT[problem][1])}</span>
              </div>
            </div>
          ) : null}

          <form noValidate onSubmit={submit} onFocus={onFocus} onBlur={onBlur}>
            <div className={cn("lg-field lg-phone", digits && "has-value", badPhone && "is-bad")}>
              <span className="lg-cc">+91</span>
              <div className="lg-fill">
                <label className="lg-label" htmlFor={phoneId}>{t("login.phone")}</label>
                <input
                  ref={phoneInput}
                  id={phoneId}
                  type="tel"
                  inputMode="numeric"
                  autoComplete="username"
                  enterKeyHint="next"
                  value={formatIndianMobile(digits)}
                  onChange={(event) => {
                    setDigits((previous) => nextMobileDigits(previous, event.target.value));
                    setProblem(null);
                  }}
                  aria-invalid={badPhone || undefined}
                  disabled={busy}
                />
              </div>
            </div>
            <div className={cn("lg-field", password && "has-value", badPassword && "is-bad")}>
              <div className="lg-fill">
                <label className="lg-label" htmlFor={passwordId}>{t("login.password")}</label>
                <input
                  ref={passwordInput}
                  id={passwordId}
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="go"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setProblem(null);
                  }}
                  aria-invalid={badPassword || undefined}
                  disabled={busy}
                />
              </div>
              <button
                type="button"
                className="lg-show"
                aria-label={t(showPassword ? "login.hidePassword" : "login.showPassword")}
                onClick={() => setShowPassword((value) => !value)}
              >
                {t(showPassword ? "login.hide" : "login.show")}
              </button>
            </div>
            <p className="lgp-forgot">
              <Link to="/technician/forgot-password" state={{ digits }}>{t("login.forgot")}</Link>
            </p>
            <button type="submit" className={cn("lg-go", busy && "is-busy")} disabled={busy}>
              {busy ? (
                <>
                  <i aria-hidden="true" />
                  {t("login.busy")}
                </>
              ) : t("login.go")}
            </button>
          </form>

          <div className="lgp-help">
            <a href={`tel:${TECH_SUPPORT_PHONE}`}>
              <MaterialSymbol name="call" />
              {t("login.help")}
            </a>
            <Link to="/technician/register">{t("login.join")}</Link>
          </div>
        </div>
      </main>

      <TechLanguageSheet open={choosingLanguage} onClose={() => setChoosingLanguage(false)} />
    </div>
  );
};

export default TechnicianLogin;
