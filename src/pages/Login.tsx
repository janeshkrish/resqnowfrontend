import { useState } from "react";
import { Link } from "react-router-dom";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { GoogleMark } from "@/components/auth/ClientAuthShell";
import { useCustomerLogin } from "@/hooks/use-customer-login";
import { NAME_MAX_LENGTH, PHONE_CODE_LENGTH, codeDigits, formatCountdown, formatIndianMobile, nextMobileDigits } from "@/lib/phoneLogin";

/** One way in for customers: the mobile number and an SMS code, with Google and email kept. */
const Login = () => {
  const {
    banner, setBanner, mode, setMode, step, digits, setDigits, sending, phoneError, setPhoneError, code, setCode,
    checking, codeError, setCodeError, wrongCode, setWrongCode, serverFailed, setServerFailed, resent, name, setName,
    saving, nameError, setNameError, email, setEmail, password, setPassword, showPassword, setShowPassword,
    emailBusy, emailError, setEmailError, googleBusy, captchaBoxRef, phoneInputRef, codeInputRef, nameInputRef,
    emailInputRef, sendCode, checkCode, changeNumber, saveName, emailLogin, handleGoogleLogin, numberReady,
    secondsLeft, showPhone, showCode, showName,
  } = useCustomerLogin();
  const [codeFocused, setCodeFocused] = useState(false);
  const shortArt = mode === "email" || step !== "phone";

  return (
    <div className="lg" data-testid="customer-login">
      <div className={`lg-art${shortArt ? " is-short" : ""}`}>
        <div className="lg-art-in">
          <Link to="/" className="lg-logo" aria-label="ResQNow home">
            <img src="/images/resqnow-wordmark.png" alt="ResQNow" draggable={false} />
          </Link>
          <div className="lg-hello">
            <h1>Roadside help,<br />wherever you are.</h1>
            <p>Towing, tyres, batteries, fuel and more.</p>
          </div>
          <img className="lg-pic" src="/images/login/customer.webp" alt="" draggable={false} />
        </div>
      </div>

      <main className="lg-panel">
        <div className="lg-panel-in">
          {banner ? (
            <p className="lg-banner" role="alert">
              <MaterialSymbol name="error" />
              <span>{banner}</span>
            </p>
          ) : null}

          {showPhone ? (
            <form
              className="lg-step"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void sendCode();
              }}
            >
              <h2 className="lg-rule">Log in or sign up</h2>
              <label className={`lg-field lg-phone${digits ? " has-value" : ""}${phoneError ? " is-bad" : ""}`}>
                <span className="lg-cc">+91</span>
                <span className="lg-fill">
                  <span className="lg-label">Mobile number</span>
                  <input
                    ref={phoneInputRef}
                    aria-label="Mobile number"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    value={formatIndianMobile(digits)}
                    onChange={(event) => {
                      setDigits((previous) => nextMobileDigits(previous, event.target.value));
                      setPhoneError(null);
                    }}
                    aria-invalid={phoneError ? true : undefined}
                    disabled={sending}
                  />
                </span>
              </label>
              {phoneError ? (
                <p className="lg-note" role="alert">
                  <MaterialSymbol name="error" />
                  {phoneError}
                </p>
              ) : null}
              <button
                type="submit"
                className={`lg-go${numberReady ? "" : " is-off"}${sending ? " is-busy" : ""}`}
                disabled={!numberReady || sending}
              >
                {sending ? (
                  <>
                    <i aria-hidden="true" />
                    Sending code…
                  </>
                ) : (
                  "Get code"
                )}
              </button>
              <div className="lg-or">or</div>
              <button type="button" className="lg-google" onClick={handleGoogleLogin} disabled={googleBusy}>
                <GoogleMark />
                Continue with Google
              </button>
              <p className="lg-alt">
                <button
                  type="button"
                  className="lg-quiet"
                  onClick={() => {
                    setMode("email");
                    setBanner(null);
                  }}
                >
                  Use email and password
                </button>
              </p>
              <p className="lg-legal">
                By continuing, you agree to our <Link to="/terms-of-service">Terms of Service</Link> and{" "}
                <Link to="/privacy-policy">Privacy Policy</Link>.
              </p>
            </form>
          ) : null}

          {showCode ? (
            <div className="lg-step">
              <div className="lg-sent">
                <div>
                  <h2>Enter the 6-digit code</h2>
                  <span>Sent by SMS to +91 {formatIndianMobile(digits)}</span>
                </div>
                <button type="button" className="lg-chip" onClick={changeNumber} disabled={checking}>
                  <MaterialSymbol name="edit" />
                  Change
                </button>
              </div>
              <div className={`lg-code${wrongCode ? " is-bad" : ""}`}>
                <input
                  ref={codeInputRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={PHONE_CODE_LENGTH}
                  value={code}
                  readOnly={checking}
                  aria-label="6-digit code"
                  aria-invalid={wrongCode ? true : undefined}
                  onFocus={() => setCodeFocused(true)}
                  onBlur={() => setCodeFocused(false)}
                  onChange={(event) => {
                    const next = codeDigits(event.target.value);
                    setCode(next);
                    setWrongCode(false);
                    setCodeError(null);
                    setServerFailed(false);
                    if (next.length === PHONE_CODE_LENGTH) void checkCode(next);
                  }}
                />
                <div className="lg-boxes" aria-hidden="true">
                  {Array.from({ length: PHONE_CODE_LENGTH }, (_, index) => (
                    <span
                      key={index}
                      className={codeFocused && !checking && !wrongCode && index === code.length ? "is-now" : undefined}
                    >
                      {code[index] || ""}
                    </span>
                  ))}
                </div>
              </div>
              {codeError ? (
                <p className="lg-note" role="alert">
                  <MaterialSymbol name="error" />
                  <span>
                    {codeError}
                    {serverFailed ? (
                      <>
                        {" "}
                        <button type="button" className="lg-inline" onClick={() => void checkCode(code)}>
                          Try again
                        </button>
                      </>
                    ) : null}
                  </span>
                </p>
              ) : null}
              {checking ? (
                <p className="lg-wait" role="status">
                  <i aria-hidden="true" />
                  Checking the code…
                </p>
              ) : null}
              {resent && !codeError && !checking ? (
                <p className="lg-sentok" role="status">
                  <MaterialSymbol name="check_circle" />
                  New code sent
                </p>
              ) : null}
              {sending ? (
                <p className="lg-resend" role="status">Sending a new code…</p>
              ) : secondsLeft > 0 ? (
                <p className="lg-resend">
                  Resend code in <b>{formatCountdown(secondsLeft)}</b>
                </p>
              ) : (
                <p className="lg-resend">
                  Didn’t get it?{" "}
                  <button type="button" className="lg-inline" onClick={() => void sendCode(true)} disabled={checking}>
                    Resend code
                  </button>
                </p>
              )}
            </div>
          ) : null}

          {showName ? (
            <form className="lg-step" noValidate onSubmit={saveName}>
              <div className="lg-sent">
                <div>
                  <h2>What should we call you?</h2>
                  <span>Your technician sees this name. Asked only once.</span>
                </div>
                <span className="lg-done">
                  <MaterialSymbol name="check_circle" />
                  Verified
                </span>
              </div>
              <label className={`lg-field${name ? " has-value" : ""}${nameError ? " is-bad" : ""}`}>
                <span className="lg-fill">
                  <span className="lg-label">Your name</span>
                  <input
                    ref={nameInputRef}
                    aria-label="Your name"
                    type="text"
                    autoComplete="name"
                    autoCapitalize="words"
                    maxLength={NAME_MAX_LENGTH}
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      setNameError(null);
                    }}
                    aria-invalid={nameError ? true : undefined}
                    disabled={saving}
                  />
                </span>
              </label>
              {nameError ? (
                <p className="lg-note" role="alert">
                  <MaterialSymbol name="error" />
                  {nameError}
                </p>
              ) : null}
              <button type="submit" className={`lg-go${saving ? " is-busy" : ""}`} disabled={saving}>
                {saving ? (
                  <>
                    <i aria-hidden="true" />
                    Saving…
                  </>
                ) : (
                  "Continue"
                )}
              </button>
            </form>
          ) : null}

          {mode === "email" ? (
            <form className="lg-step" noValidate onSubmit={emailLogin}>
              <div className="lg-sent">
                <div>
                  <h2>Log in with email</h2>
                  <span>For accounts made with an email and password.</span>
                </div>
                <button
                  type="button"
                  className="lg-chip"
                  onClick={() => {
                    setMode("phone");
                    setEmailError(null);
                  }}
                >
                  <MaterialSymbol name="phone_iphone" />
                  Use mobile
                </button>
              </div>
              <label className={`lg-field${email ? " has-value" : ""}${emailError ? " is-bad" : ""}`}>
                <span className="lg-fill">
                  <span className="lg-label">Email address</span>
                  <input
                    ref={emailInputRef}
                    aria-label="Email address"
                    type="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setEmailError(null);
                    }}
                    disabled={emailBusy}
                  />
                </span>
              </label>
              <label className={`lg-field${password ? " has-value" : ""}${emailError ? " is-bad" : ""}`}>
                <span className="lg-fill">
                  <span className="lg-label">Password</span>
                  <input
                    aria-label="Password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setEmailError(null);
                    }}
                    disabled={emailBusy}
                  />
                </span>
                <button
                  type="button"
                  className="lg-show"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </label>
              {emailError ? (
                <p className="lg-note" role="alert">
                  <MaterialSymbol name="error" />
                  {emailError}
                </p>
              ) : null}
              <button type="submit" className={`lg-go${emailBusy ? " is-busy" : ""}`} disabled={emailBusy}>
                {emailBusy ? (
                  <>
                    <i aria-hidden="true" />
                    Logging in…
                  </>
                ) : (
                  "Log in"
                )}
              </button>
              <p className="lg-alt">
                <Link to="/forgot-password" className="lg-link">
                  Forgot password?
                </Link>
              </p>
              <p className="lg-alt is-small">
                New to ResQNow?{" "}
                <button type="button" className="lg-link" onClick={() => setMode("phone")}>
                  Sign up with your mobile number
                </button>
              </p>
            </form>
          ) : null}

          {/* Google's invisible check before an SMS is sent. Its floating badge is hidden, so it is named here. */}
          <div ref={captchaBoxRef} className="lg-captcha" />
          {mode === "phone" && step !== "name" ? (
            <p className="lg-legal is-small">
              Protected by reCAPTCHA. Google’s{" "}
              <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Privacy Policy</a> and{" "}
              <a href="https://policies.google.com/terms" target="_blank" rel="noreferrer">Terms</a> apply.
            </p>
          ) : null}
        </div>
      </main>
    </div>
  );
};

export default Login;
