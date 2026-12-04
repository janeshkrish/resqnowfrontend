import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { PartnerAuthShell } from "@/components/technician/PartnerAuthShell";
import { useTypingFocus } from "@/hooks/useTypingFocus";
import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";
import { TECH_SUPPORT_PHONE } from "@/lib/technicianApp";
import { useTechText } from "@/lib/technicianLanguage";
import { passwordProblemText } from "@/lib/technicianPasswordText";
import { cn } from "@/lib/utils";
import {
  MIN_PASSWORD_LENGTH,
  chooseNewPassword,
  newPasswordProblem,
  passwordProblem,
  pendingChoice,
  type PasswordProblem,
} from "@/services/technicianPasswordService";

// After logging in with the temporary password the office read out: choose your own. One box, shown
// as it is typed (fewer mistakes than typing it twice), and one button.

export default function TechnicianNewPassword() {
  const { t } = useTechText();
  const navigate = useNavigate();
  const { adoptLogin } = useTechnicianAuth();
  const [choice] = useState(() => pendingChoice.get());
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<PasswordProblem | null>(null);
  const passwordId = useId();
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const focus = useTypingFocus();

  useEffect(() => () => request.current?.abort(), []);

  if (!choice) return <Navigate to="/technician/login" replace />;

  const longEnough = password.trim().length >= MIN_PASSWORD_LENGTH;
  const ended = problem === "temporary_expired" || problem === "session";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (request.current || ended) return;
    const early = newPasswordProblem(password, choice.temporary);
    if (early) {
      setProblem(early);
      input.current?.focus();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setProblem(null);
    setBusy(true);
    try {
      const saved = await chooseNewPassword(password, { signal: controller.signal });
      adoptLogin(saved.token, saved.technician);
      toast.success(t("newpw.done"));
      navigate("/technician/dashboard", { replace: true });
    } catch (error) {
      if (!controller.signal.aborted) setProblem(passwordProblem(error));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };

  const leave = () => {
    pendingChoice.clear();
    navigate("/technician/login", { replace: true });
  };
  const [title, sub] = problem ? passwordProblemText(problem) : [null, null];
  const bad = Boolean(problem) && !ended && problem !== "offline" && problem !== "wait";

  return (
    <PartnerAuthShell testId="technician-new-password" onBack={leave} typing={focus.typing}>
      <h1 className="lgp-title">{t("newpw.title")}</h1>
      <p className="lgp-lead">
        {choice.name ? <b>{t("newpw.hello", { name: choice.name.split(" ")[0] })} </b> : null}
        {t("newpw.sub")}
      </p>
      {title && sub ? (
        <div className="lg-banner lgp-banner" role="alert" data-problem={problem}>
          <MaterialSymbol name="error" />
          <div><b>{t(title)}</b><span>{t(sub)}</span></div>
        </div>
      ) : null}
      {ended ? (
        <>
          <Link className="lg-go" to="/technician/forgot-password" replace onClick={() => pendingChoice.clear()}>{t("help.go")}</Link>
          <div className="lgp-help">
            <a href={`tel:${TECH_SUPPORT_PHONE}`}><MaterialSymbol name="call" />{t("help.callNow")}</a>
          </div>
        </>
      ) : (
        <form noValidate onSubmit={submit} onFocus={focus.onFocus} onBlur={focus.onBlur}>
          <div className={cn("lg-field", password && "has-value", bad && "is-bad")}>
            <div className="lg-fill">
              <label className="lg-label" htmlFor={passwordId}>{t("newpw.label")}</label>
              <input
                ref={input}
                id={passwordId}
                type={shown ? "text" : "password"}
                autoComplete="new-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setProblem(null);
                }}
                aria-invalid={bad || undefined}
                aria-describedby={`${passwordId}-rule`}
                disabled={busy}
              />
            </div>
            <button type="button" className="lg-show" aria-label={t(shown ? "login.hidePassword" : "login.showPassword")} onClick={() => setShown((value) => !value)}>
              {t(shown ? "login.hide" : "login.show")}
            </button>
          </div>
          <p className={cn("lgp-rule", longEnough && "is-met")} id={`${passwordId}-rule`}>
            <MaterialSymbol name={longEnough ? "check_circle" : "radio_button_unchecked"} />
            {t("newpw.rule")}
          </p>
          <button type="submit" className={cn("lg-go", busy && "is-busy")} disabled={busy}>
            {busy ? <><i aria-hidden="true" />{t("newpw.busy")}</> : t("newpw.go")}
          </button>
        </form>
      )}
    </PartnerAuthShell>
  );
}
