import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";
import { useTechText } from "@/lib/technicianLanguage";
import { passwordProblemText } from "@/lib/technicianPasswordText";
import { cn } from "@/lib/utils";
import {
  MIN_PASSWORD_LENGTH,
  changePassword,
  newPasswordProblem,
  passwordProblem,
  type PasswordProblem,
} from "@/services/technicianPasswordService";

/** Me → Password: the one they know, then the new one. This phone stays logged in; others are logged out. */
export function ChangePasswordForm({ onDone }: { onDone: () => void }) {
  const { t } = useTechText();
  const { adoptLogin } = useTechnicianAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<PasswordProblem | "empty" | null>(null);
  const id = useId();
  const currentInput = useRef<HTMLInputElement>(null);
  const nextInput = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  // A box can only take focus once it is no longer disabled, so the one to fix is focused after saving ends.
  const refocus = useRef<HTMLInputElement | null>(null);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (busy || !refocus.current) return;
    refocus.current.focus();
    refocus.current = null;
  }, [busy]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (request.current) return;
    if (!current) {
      setProblem("empty");
      currentInput.current?.focus();
      return;
    }
    const early = newPasswordProblem(next, current);
    if (early) {
      setProblem(early);
      nextInput.current?.focus();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setProblem(null);
    setBusy(true);
    try {
      const saved = await changePassword(current, next, { signal: controller.signal });
      adoptLogin(saved.token, saved.technician);
      toast.success(t("change.done"));
      onDone();
    } catch (error) {
      if (controller.signal.aborted) return;
      const found = passwordProblem(error);
      setProblem(found);
      refocus.current = (found === "wrong_current" ? currentInput : nextInput).current;
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };

  const [title, sub] = problem === "empty" ? (["login.empty", "change.emptySub"] as const) : problem ? passwordProblemText(problem) : [null, null];
  const badCurrent = problem === "empty" || problem === "wrong_current";
  const badNext = problem === "short" || problem === "long" || problem === "easy" || problem === "same";
  const longEnough = next.trim().length >= MIN_PASSWORD_LENGTH;

  return (
    <form noValidate onSubmit={submit} className="tp-pw" data-testid="technician-change-password">
      {title && sub ? (
        <div className="tp-error tp-pw-alert" role="alert" data-problem={problem}>
          <MaterialSymbol name="error" />
          <div><b>{t(title)}</b><span>{t(sub)}</span></div>
        </div>
      ) : null}
      <label className="tp-field" htmlFor={`${id}-current`}>
        <small>{t("change.current")}</small>
        <span className={cn("tp-input", badCurrent && "is-bad")}>
          <MaterialSymbol name="lock" />
          <input
            ref={currentInput}
            id={`${id}-current`}
            type={showCurrent ? "text" : "password"}
            autoComplete="current-password"
            autoCapitalize="none"
            spellCheck={false}
            value={current}
            onChange={(event) => { setCurrent(event.target.value); setProblem(null); }}
            aria-invalid={badCurrent || undefined}
            disabled={busy}
          />
          <button type="button" className="tp-pw-show" aria-label={t(showCurrent ? "login.hidePassword" : "login.showPassword")} onClick={() => setShowCurrent((value) => !value)}>
            {t(showCurrent ? "login.hide" : "login.show")}
          </button>
        </span>
      </label>
      <label className="tp-field" htmlFor={`${id}-next`}>
        <small>{t("change.new")}</small>
        <span className={cn("tp-input", badNext && "is-bad")}>
          <MaterialSymbol name="key" />
          <input
            ref={nextInput}
            id={`${id}-next`}
            type={showNext ? "text" : "password"}
            autoComplete="new-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={next}
            onChange={(event) => { setNext(event.target.value); setProblem(null); }}
            aria-invalid={badNext || undefined}
            aria-describedby={`${id}-rule`}
            disabled={busy}
          />
          <button type="button" className="tp-pw-show" aria-label={t(showNext ? "login.hidePassword" : "login.showPassword")} onClick={() => setShowNext((value) => !value)}>
            {t(showNext ? "login.hide" : "login.show")}
          </button>
        </span>
      </label>
      <p className={cn("tp-pw-rule", longEnough && "is-met")} id={`${id}-rule`}>
        <MaterialSymbol name={longEnough ? "check_circle" : "radio_button_unchecked"} />
        {t("newpw.rule")}
      </p>
      <button type="submit" className="tp-big is-ink tp-press" style={{ marginTop: 18 }} disabled={busy}>
        {busy ? t("common.saving") : t("change.go")}
      </button>
      <p className="tp-fine">{t("change.note")}</p>
      <p className="tp-pw-forgot"><Link to="/technician/forgot-password">{t("change.forgot")}</Link></p>
    </form>
  );
}
