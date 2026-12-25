import { useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { Link, Navigate, useSearchParams } from "react-router-dom";

import { AppAnalyticsConsent } from "@/components/AppAnalyticsConsent";
import { AppUpdatePanel } from "@/components/AppUpdatePanel";
import { useAccountSettings, type ThemeMode } from "@/hooks/use-account-settings";
import { useRecoveryEmail } from "@/hooks/use-recovery-email";
import { setStaySignedIn, staysSignedIn } from "@/lib/staySignedIn";
import { asksFirst, chooseLearning, forgetLearning } from "@/lib/voice/learning";
import { Dialog } from "./Dialog";
import { Field } from "../Field";
import { go } from "../kit";
import { to } from "../paths";

const THEMES: [ThemeMode, string][] = [["light", "Light"], ["dark", "Dark"], ["system", "Automatic"]];
/** The phone app keeps these three inside Account; here each has its own page. */
const MOVED: Record<string, string> = { profile: to.profile, stats: to.requests, garage: to.garage };

const Row = ({ name, say, children }: { name: string; say: ReactNode; children?: ReactNode }) => <li><div><b>{name}</b><span className="p">{say}</span></div>{children}</li>;
const Switch = ({ name, say, on, disabled, flip }: { name: string; say: ReactNode; on: boolean; disabled?: boolean; flip: (next: boolean) => void }) => (
  <Row name={name} say={say}><button type="button" className={`tgl ${on ? "on" : ""}`} role="switch" aria-checked={on} aria-label={name} disabled={disabled} onClick={() => flip(!on)}><i /></button></Row>
);

export function Settings() {
  const [params] = useSearchParams();
  const { user, theme, settings, settingsLoading, disabled, updateSettings, wakeAvailable, heyOn, heyBusy, micRefused, flipHey, learn, learnSaved, learnBusy, changeLearning } = useAccountSettings();
  const [stays, setStays] = useState(staysSignedIn);

  const moved = MOVED[params.get("tab") ?? ""];
  if (moved) return <Navigate to={moved} replace />;

  const picked = settings.appearance.theme || (theme as ThemeMode);
  return (
    <>
      <h1 className="h2">Settings</h1>
      <div className="bx2">
        <ul className="sw3" aria-busy={settingsLoading}>
          <Switch name="Alerts" say="A message when help is close, and when it arrives" on={settings.notifications.trip_alerts !== false} disabled={disabled} flip={(trip_alerts) => void updateSettings({ notifications: { trip_alerts } })} />
          {wakeAvailable ? <Switch name="Open Thozhan by voice" say={micRefused ? "Allow the microphone for ResQNow first" : "Say Hey ResQNow to begin. It listens only while this page is open, and nothing is sent until Thozhan opens"} on={heyOn} disabled={heyBusy} flip={(next) => void flipHey(next)} />
            : <Row name="Talk to Thozhan" say="Tap the microphone and say what happened">{go("Open Thozhan", "/thozhan")}</Row>}
          {Capacitor.isNativePlatform() ? null : <Switch name="Stay signed in" say={stays ? "On this computer" : "Off. You are logged out when you close the browser"} on={stays} flip={(next) => { setStaySignedIn(next); setStays(next); }} />}
          {learn && (learn.available || learn.on || learn.saved > 0) ? (
            <Switch name="Help Thozhan learn" on={learn.on} disabled={learnBusy || (!learn.available && !learn.on)}
              say={<>
                What you say to Thozhan teaches it to understand people better, as text, never as sound. {asksFirst() ? "In this app, nothing is saved unless you turn it on. If you are under 18, please keep it off." : "On unless you turn it off. If you are under 18, please turn it off."} <Link className="lnk" to={`${to.privacy}#voice`}>How it is used</Link>
                {learn.saved > 0 ? <> · {learnSaved}. <button type="button" className="lnk" disabled={learnBusy} onClick={() => void changeLearning(forgetLearning, "Deleted.")}>Delete what is saved</button></> : null}
              </>}
              flip={(next) => void changeLearning(() => chooseLearning(next), next ? "Thank you. Thozhan will learn from your words." : "Turned off. What was saved is deleted.")} />
          ) : null}
          <Row name="Appearance" say="For live tracking, the map and the phone app. The website itself stays light">
            <div className="pills" role="group" aria-label="Appearance">
              {THEMES.map(([mode, name]) => <button key={mode} type="button" className={picked === mode ? "on" : undefined} aria-pressed={picked === mode} disabled={disabled} onClick={() => void updateSettings({ appearance: { theme: mode, force_dark_mode: mode === "dark" } })}>{name}</button>)}
            </div>
          </Row>
        </ul>
      </div>
      <div className="bx2">
        <h2 className="h3">Privacy and security</h2>
        <ul className="sw3">
          <Password key={user?.id} />
          <Row name="Privacy policy" say="How your words, your voice and your place are used">{go("Read it", to.privacy)}</Row>
          <Row name="Delete my account" say="Removes your details, vehicles and addresses for good. We ask you to confirm first"><Link className="lnk red" to={to.leave} aria-label="Delete my account">Delete</Link></Row>
        </ul>
      </div>
      <AppAnalyticsConsent />
      <AppUpdatePanel />
    </>
  );
}

/** Choosing a new password by email, once the email is known to be the customer's own. */
function Password() {
  const { status, password, setPassword, error, message, busy, submit, refresh } = useRecoveryEmail("user");
  const [proving, setProving] = useState(false);
  if (!status) return <Row name="Password" say={error || "Checking your recovery email…"}>{error ? <button type="button" className="btn o s" onClick={refresh}>Try again</button> : null}</Row>;
  if (!status.hasPassword) return <Row name="Password" say="You sign in with Google or your mobile number, so there is no password to reset" />;
  if (!status.email) return <Row name="Password" say="Your account has no email address to send a link to. Write to us and we will add it">{go("Write to us", to.contact)}</Row>;
  if (status.verified) return <Row name="Password" say="We email you a link to choose a new one"><Link className="btn o s" to={to.forgot}>Reset password</Link></Row>;
  return (
    <Row name="Password" say={message || "Verify your email, so you can choose a new password if you forget yours"}>
      {message ? <button type="button" className="btn o s" onClick={refresh}>I have done it</button> : <button type="button" className="btn o s" onClick={() => setProving(true)}>Verify my email</button>}
      <Dialog open={proving && !message} onClose={() => setProving(false)} title="Verify your email" text={`We send a link to ${status.email}. Type your password first, so we know it is you.`}>
        <form className="dlf" onSubmit={(event) => void submit(event)}>
          <Field label="Current password" error={error || undefined}>{(field) => <input {...field} type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />}</Field>
          <button type="submit" className="btn" disabled={busy}>{busy ? "Sending…" : "Send the link"}</button>
        </form>
      </Dialog>
    </Row>
  );
}
