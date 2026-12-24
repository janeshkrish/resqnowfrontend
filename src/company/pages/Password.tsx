import { Link } from "react-router-dom";

import { usePasswordRecovery, type RecoveryProps } from "@/hooks/use-password-recovery";
import { Field, FormProblem } from "../Field";
import { tick } from "../kit";
import { to } from "../paths";
import { SignInFrame } from "../SignInFrame";

const WORDS = {
  request: { title: "Reset your password", lead: "We email you a link to choose a new one. It works once your recovery email is confirmed. If you log in with Google or your mobile number, keep using that.", send: "Send the link" },
  reset: { title: "Choose a new password", lead: "Use at least 12 characters. Then log in again with it.", send: "Save my new password" },
  verify: { title: "Confirm your recovery email", lead: "We use this address if you ever forget your password.", send: "Confirm this email" },
} as const;

/** A customer's password: asking for the link, choosing a new one, and confirming the recovery email. */
export default function Password({ mode }: { mode: RecoveryProps["mode"] }) {
  return <Form key={mode} mode={mode} />;
}

function Form({ mode }: { mode: RecoveryProps["mode"] }) {
  const { email, setEmail, password, setPassword, confirmation, setConfirmation, busy, error, message, invalid, submit } = usePasswordRecovery({ role: "user", mode });
  const words = WORDS[mode];
  const backToLogin = <Link className="lnk" to={to.login}>Back to log in</Link>;
  if (message) {
    return (
      <SignInFrame title={`${words.title}, ResQNow`} testId="customer-password">
        <div className="lgb">{tick}<h1>{mode === "request" ? "Check your email" : "All done"}</h1><p className="lead" role="status">{message}</p><div className="rw">{backToLogin}</div></div>
      </SignInFrame>
    );
  }
  return (
    <SignInFrame title={`${words.title}, ResQNow`} testId="customer-password">
      <form className="lgb" onSubmit={submit}>
        <h1>{words.title}</h1>
        {invalid ? <FormProblem>This link is invalid or missing. Request a new link.</FormProblem> : <p className="lead">{words.lead}</p>}
        {error ? <FormProblem>{error}</FormProblem> : null}
        {mode === "request" ? <Field label="Email address">{(field) => <input {...field} type="email" autoComplete="email" required placeholder="priya@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />}</Field> : null}
        {mode === "reset" && !invalid ? (
          <>
            <Field label="New password">{(field) => <input {...field} type="password" autoComplete="new-password" required minLength={12} value={password} onChange={(event) => setPassword(event.target.value)} />}</Field>
            <Field label="Confirm new password">{(field) => <input {...field} type="password" autoComplete="new-password" required minLength={12} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />}</Field>
          </>
        ) : null}
        {invalid ? null : <button type="submit" className="btn" disabled={busy}>{busy ? "Please wait…" : words.send}</button>}
        <div className="rw">{backToLogin}{mode === "request" ? null : <Link className="lnk" to={to.forgot}>Request a new link</Link>}</div>
        {mode === "verify" ? <p className="sm">Need a new link for this? Log in, then open Settings.</p> : null}
      </form>
    </SignInFrame>
  );
}
