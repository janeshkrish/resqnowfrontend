import { Link } from "react-router-dom";

import { useEmailCode } from "@/hooks/use-email-code";
import { Field, FormProblem } from "../Field";
import { to } from "../paths";
import { SignInFrame } from "../SignInFrame";

/** The six digits sent to the email address: the last step of making an account. */
export default function EmailCode() {
  const { form, onSubmit, isLoading, error, email, resend, resending, resent, secondsLeft } = useEmailCode();
  if (!email) return null;
  return (
    <SignInFrame title="Check your email, ResQNow" testId="customer-email-code">
      <form className="lgb" noValidate onSubmit={form.handleSubmit(onSubmit)}>
        <h1>Check your email</h1>
        <p className="lead">We sent a six-digit code to {email}. Look in your spam folder too</p>
        {error ? <FormProblem>{error}</FormProblem> : null}
        <Field label="6-digit code" error={form.formState.errors.otp ? "Please write all six digits" : undefined}>
          {(field) => <input {...field} {...form.register("otp")} className="cde" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" />}
        </Field>
        <button type="submit" className="btn" disabled={isLoading}>{isLoading ? "Checking…" : "Create my account"}</button>
        {resent ? <p className="sm" role="status">We sent a new code. The old one no longer works</p> : null}
        <div className="rw">
          <button type="button" className="lnk" disabled={secondsLeft > 0 || resending} onClick={() => void resend()}>{resending ? "Sending…" : secondsLeft > 0 ? `Resend code in ${secondsLeft} s` : "Resend code"}</button>
          <Link className="lnk" to={to.register}>Change my email address</Link>
        </div>
      </form>
    </SignInFrame>
  );
}
