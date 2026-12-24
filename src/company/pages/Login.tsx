import { useState } from "react";
import { Link } from "react-router-dom";

import { GoogleMark } from "@/components/auth/ClientAuthShell";
import { useAuth } from "@/contexts/AuthContext";
import { useCustomerLogin } from "@/hooks/use-customer-login";
import { firstName } from "@/lib/customerTracking";
import { NAME_MAX_LENGTH, PHONE_CODE_LENGTH, codeDigits, formatCountdown, formatIndianMobile, nextMobileDigits } from "@/lib/phoneLogin";
import { Field, FormProblem } from "../Field";
import { tick } from "../kit";
import { to } from "../paths";
import { Agreement, SignInFrame } from "../SignInFrame";

/** Log in or sign up: one mobile number for both, with Google and email kept. The steps are the phone app's own. */
export default function Login() {
  const [isIn, setIsIn] = useState(false);
  const { user } = useAuth();
  const {
    banner, setBanner, mode, setMode, digits, setDigits, sending, phoneError, setPhoneError, code, setCode, checking, codeError, setCodeError,
    wrongCode, setWrongCode, serverFailed, setServerFailed, resent, name, setName, saving, nameError, setNameError, email, setEmail, password,
    setPassword, showPassword, setShowPassword, emailBusy, emailError, setEmailError, googleBusy, captchaBoxRef, phoneInputRef, codeInputRef,
    nameInputRef, emailInputRef, sendCode, checkCode, changeNumber, saveName, emailLogin, handleGoogleLogin, numberReady, secondsLeft, showPhone,
    showCode, showName, step,
  } = useCustomerLogin({ onIn: () => setIsIn(true) });

  if (isIn) {
    return (
      <SignInFrame title="You are in, ResQNow" testId="customer-login">
        <div className="lgb" role="status">
          {tick}
          <h1>{user?.name ? `You are in, ${firstName(user.name)}` : "You are in"}</h1>
          <p className="lead">Your vehicles, your requests and your bills are ready.</p>
          <Link className="btn" to={to.requests}>Go to my account</Link>
          <Link className="btn o" to={to.ask}>Get help now</Link>
        </div>
      </SignInFrame>
    );
  }
  return (
    <SignInFrame title="Log in or sign up to ResQNow" testId="customer-login">
      {showPhone ? (
        <form className="lgb" noValidate onSubmit={(event) => { event.preventDefault(); void sendCode(); }}>
          <h1>Log in or sign up</h1>
          <p className="lead">One number for both. We send you a six-digit code.</p>
          {banner ? <FormProblem>{banner}</FormProblem> : null}
          <Field label="Mobile number" error={phoneError ?? undefined}>
            {(field) => (
              <div className="pnm">
                <span aria-hidden="true">+91</span>
                <input {...field} ref={phoneInputRef} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210" value={formatIndianMobile(digits)} disabled={sending}
                  onChange={(event) => { setDigits((previous) => nextMobileDigits(previous, event.target.value)); setPhoneError(null); }} />
              </div>
            )}
          </Field>
          <button type="submit" className="btn" disabled={!numberReady || sending}>{sending ? "Sending code…" : "Get code"}</button>
          <div className="orr">or</div>
          <button type="button" className="btn o" disabled={googleBusy} onClick={handleGoogleLogin}><GoogleMark className="ggl" />Continue with Google</button>
          <button type="button" className="btn o" onClick={() => { setMode("email"); setBanner(null); }}>Use email and password</button>
          <Agreement />
        </form>
      ) : null}

      {showCode ? (
        <div className="lgb">
          <h1>Enter the 6-digit code</h1>
          <p className="lead">Sent by SMS to +91 {formatIndianMobile(digits)}</p>
          <Field label="6-digit code" error={codeError ?? undefined}>
            {(field) => (
              <input {...field} aria-invalid={wrongCode ? true : undefined} ref={codeInputRef} className="cde" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={PHONE_CODE_LENGTH}
                placeholder="000000" value={code} readOnly={checking}
                onChange={(event) => {
                  const next = codeDigits(event.target.value);
                  setCode(next);
                  setWrongCode(false);
                  setCodeError(null);
                  setServerFailed(false);
                  // Six digits check by themselves.
                  if (next.length === PHONE_CODE_LENGTH) void checkCode(next);
                }} />
            )}
          </Field>
          {serverFailed ? <button type="button" className="btn" onClick={() => void checkCode(code)}>Try again</button> : null}
          {checking ? <p className="sm" role="status">Checking the code…</p> : null}
          {resent && !codeError && !checking ? <p className="sm good" role="status">New code sent</p> : null}
          <div className="rw">
            <button type="button" className="lnk" disabled={checking} onClick={changeNumber}>Change number</button>
            {sending ? <span className="wait" role="status">Sending a new code…</span>
              : secondsLeft > 0 ? <span className="wait">Resend code in {formatCountdown(secondsLeft)}</span>
              : <button type="button" className="lnk" disabled={checking} onClick={() => void sendCode(true)}>Resend code</button>}
          </div>
        </div>
      ) : null}

      {showName ? (
        <form className="lgb" noValidate onSubmit={saveName}>
          <h1>What should we call you?</h1>
          <p className="lead">Your technician sees this name. Asked only once.</p>
          <Field label="Your name" error={nameError ?? undefined}>
            {(field) => <input {...field} ref={nameInputRef} type="text" autoComplete="name" autoCapitalize="words" maxLength={NAME_MAX_LENGTH} value={name} disabled={saving} onChange={(event) => { setName(event.target.value); setNameError(null); }} />}
          </Field>
          <button type="submit" className="btn" disabled={saving}>{saving ? "Saving…" : "Continue"}</button>
        </form>
      ) : null}

      {mode === "email" ? (
        <form className="lgb" noValidate onSubmit={emailLogin}>
          <h1>Log in with email</h1>
          <p className="lead">For accounts made with an email and password.</p>
          <Field label="Email address">
            {(field) => <input {...field} ref={emailInputRef} type="email" autoComplete="email" autoCapitalize="none" value={email} disabled={emailBusy} onChange={(event) => { setEmail(event.target.value); setEmailError(null); }} />}
          </Field>
          <Field label="Password" error={emailError ?? undefined}>
            {(field) => (
              <div className="pwd">
                <input {...field} type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} disabled={emailBusy} onChange={(event) => { setPassword(event.target.value); setEmailError(null); }} />
                <button type="button" className="lnk" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? "Hide" : "Show"}</button>
              </div>
            )}
          </Field>
          <button type="submit" className="btn" disabled={emailBusy}>{emailBusy ? "Logging in…" : "Log in"}</button>
          <div className="rw"><Link className="lnk" to={to.forgot}>Forgot password?</Link><Link className="lnk" to={to.register}>Create an account</Link></div>
          <div className="rw"><button type="button" className="lnk" onClick={() => { setMode("phone"); setEmailError(null); }}>Use my mobile number</button></div>
        </form>
      ) : null}

      {/* Google's invisible check before an SMS is sent. Its floating badge is hidden, so it is named here. */}
      <div ref={captchaBoxRef} className="lg-captcha" />
      {mode === "phone" && step !== "name" ? (
        <p className="sm cap">
          Protected by reCAPTCHA. Google’s <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a> and <a href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer">Terms</a> apply.
        </p>
      ) : null}
    </SignInFrame>
  );
}
