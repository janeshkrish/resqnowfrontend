import { useState } from "react";
import { Link } from "react-router-dom";

import { GoogleMark } from "@/components/auth/ClientAuthShell";
import { useEmailSignUp } from "@/hooks/use-email-sign-up";
import { Field, FormProblem } from "../Field";
import { to } from "../paths";
import { SignInFrame } from "../SignInFrame";

const FIELDS = [
  { id: "name", label: "Full name", type: "text", autoComplete: "name", placeholder: "Priya Raman" },
  { id: "email", label: "Email address", type: "email", autoComplete: "email", placeholder: "priya@example.com" },
  { id: "password", label: "Password", type: "password", autoComplete: "new-password", placeholder: "At least 8 characters" },
  { id: "confirmPassword", label: "Confirm password", type: "password", autoComplete: "new-password", placeholder: "The same again" },
] as const;

/** An account with an email address and a password. */
export default function Register() {
  const { form, onSubmit, handleGoogleSignup, isLoading, error } = useEmailSignUp();
  const [agreed, setAgreed] = useState(false);
  const [asked, setAsked] = useState(false);
  const { errors } = form.formState;
  return (
    <SignInFrame title="Create your ResQNow account" testId="customer-register">
      <form className="lgb tight" noValidate onSubmit={(event) => { setAsked(true); if (!agreed) { event.preventDefault(); void form.trigger(); return; } void form.handleSubmit(onSubmit)(event); }}>
        <h1>Create your account</h1>
        {error ? <FormProblem>{error}</FormProblem> : null}
        {FIELDS.map(({ id, label, ...input }) => (
          <Field key={id} label={label} error={errors[id]?.message}>{(field) => <input {...input} {...field} {...form.register(id)} />}</Field>
        ))}
        <div>
          <label className="chk">
            <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
            <span>I agree to the <Link className="lnk" to={to.terms}>Terms of service</Link> and the <Link className="lnk" to={to.privacy}>Privacy policy</Link></span>
          </label>
          {asked && !agreed ? <p className="bad" role="alert">Please tick the box to agree</p> : null}
        </div>
        <button type="submit" className="btn" disabled={isLoading}>{isLoading ? "Creating account…" : "Sign up"}</button>
        <button type="button" className="btn o" disabled={isLoading} onClick={handleGoogleSignup}><GoogleMark className="ggl" />Continue with Google</button>
        <div className="rw"><Link className="lnk" to={to.login}>I have an account</Link></div>
      </form>
    </SignInFrame>
  );
}
