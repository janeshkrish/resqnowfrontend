import { Link, useNavigate } from "react-router-dom";

import "../styles/delete.css";
import { ACCOUNT_KINDS, useDeleteAccount } from "@/hooks/use-delete-account";
import { DELETE_ACCOUNT, DELETE_ACCOUNT_FOR } from "@/lib/legalText";
import { Field, FormProblem } from "../Field";
import { rise, tick } from "../kit";
import { useStage } from "../motion/stage";
import { Page } from "../Page";
import { to } from "../paths";
import { useSite } from "../site";

/** Closing an account: confirmed with the password when signed in, one line to fill in when not. Google Play links here. */
export default function DeleteAccount() {
  const ui = useStage();
  const navigate = useNavigate();
  const { email } = useSite();
  const { account, kind, setKind, contact, setContact, step, reachedAt, send, sendTyped, deletesNow, ask, keep, proof, typed, setTyped, problem, deleteNow } = useDeleteAccount();
  const sending = step === "sending";
  return (
    <Page name="delete" ui={ui} title="Delete your ResQNow account" sky>
      <section className="dl">
        <div className="w">
          <h1 className="h1" data-line>{rise("Delete your ResQNow account")}</h1>
          <p className="lead" style={{ marginTop: 28 }}>{DELETE_ACCOUNT_FOR}</p>
          <div className="g">
            <section className="dl-ask" aria-label="Ask us to delete your account">
              {step === "deleted" ? (
                <div className="dl-form" role="status">
                  {tick}
                  <h2 className="h3">Your account is deleted</h2>
                  <p className="p">Your name, phone number, email, vehicles and addresses are removed. You are signed out on every device.</p>
                  <button type="button" className="btn o" onClick={() => window.location.assign(to.home)}>Go to the home page</button>
                </div>
              ) : step === "sent" ? (
                <div className="dl-form" role="status">
                  {tick}
                  <h2 className="h3">We have your request</h2>
                  <p className="p">Our team will contact you{reachedAt ? <> on <b>{reachedAt}</b></> : null} to check it is you. Then we delete the account.</p>
                  <button type="button" className="btn o" onClick={() => navigate(-1)}>Go back</button>
                </div>
              ) : account ? (
                <div className="dl-form">
                  <div className="dl-who">
                    <span className="sm">You are signed in as</span>
                    <b>{account.name || account.phone || account.email}</b>
                    {account.name && (account.phone || account.email) ? <span className="p">{account.phone || account.email}</span> : null}
                  </div>
                  {step === "start" ? <button type="button" className="btn" onClick={ask}>Delete my account</button> : deletesNow ? (
                    <form className="dl-form" onSubmit={(event) => void deleteNow(event)}>
                      <p className="dl-sure">Delete this account for good? This can’t be undone.</p>
                      {proof ? (
                        <div>
                          <Field label={proof === "password" ? "Your password" : "Type DELETE to confirm"}>{(field) => <input {...field} key={proof} type={proof === "password" ? "password" : "text"} autoComplete={proof === "password" ? "current-password" : "off"} value={typed} onChange={(event) => setTyped(event.target.value)} />}</Field>
                          {proof === "password" ? <p className="sm"><Link className="lnk" to={to.forgot}>Forgot your password?</Link></p> : null}
                        </div>
                      ) : null}
                      {problem ? <FormProblem><span>{problem.text}{problem.requests ? <> <Link className="lnk" to={to.requests}>Open my requests</Link></> : null}</span></FormProblem> : null}
                      <div className="dl-two">
                        <button type="submit" className="btn" disabled={sending || !typed.trim()}>{sending ? "Deleting" : "Yes, delete it"}</button>
                        <button type="button" className="btn o" disabled={sending} onClick={keep}>Keep my account</button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <p className="dl-sure">Delete this account for good? This can’t be undone.</p>
                      <div className="dl-two">
                        <button type="button" className="btn" disabled={sending} onClick={() => void send(account)}>{sending ? "Sending" : "Yes, delete it"}</button>
                        <button type="button" className="btn o" disabled={sending} onClick={keep}>Keep my account</button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <form className="dl-form" onSubmit={sendTyped}>
                  <div>
                    <span className="lg2" id="delete-kind">I use ResQNow as</span>
                    <div className="pills" role="radiogroup" aria-labelledby="delete-kind">
                      {ACCOUNT_KINDS.map(([value, name]) => <button key={value} type="button" role="radio" aria-checked={kind === value} className={kind === value ? "on" : undefined} onClick={() => setKind(value)}>{name}</button>)}
                    </div>
                  </div>
                  <Field label="Phone number or email on the account">{(field) => <input {...field} type="text" required maxLength={160} autoComplete="email" value={contact} onChange={(event) => setContact(event.target.value)} />}</Field>
                  <button type="submit" className="btn" disabled={sending}>{sending ? "Sending" : "Ask to delete my account"}</button>
                </form>
              )}
              {step === "failed" ? <FormProblem>That did not go through. Please try again{email ? ", or write to us" : ""}.</FormProblem> : null}
              {email && step !== "sent" && step !== "deleted" ? <p className="sm">You can also ask by email at <a className="lnk" href={`mailto:${email}?subject=${encodeURIComponent("Delete my account")}`}>{email}</a></p> : null}
            </section>
            <div className="tx9">
              {DELETE_ACCOUNT.map((section) => (
                <article key={section.title}>
                  <h2>{section.title}</h2>
                  {section.text ? <p>{section.text}</p> : null}
                  {section.points ? <ul>{section.points.map((point) => <li key={point.text}>{point.name ? <b>{point.name}: </b> : null}{point.text}</li>)}</ul> : null}
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>
    </Page>
  );
}
