import { Fragment } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ACCOUNT_KINDS, DELETE_ACCOUNT_EMAIL as SUPPORT_EMAIL, useDeleteAccount } from "@/hooks/use-delete-account";
import { DELETE_ACCOUNT, DELETE_ACCOUNT_FOR } from "@/lib/legalText";
import { cn } from "@/lib/utils";

const SUPPORT_PHONE = "+91 95665 10080";

const Heading = ({ children }: { children: string }) => <h2 className="text-xl font-semibold mb-3 text-primary">{children}</h2>;

/**
 * Close a ResQNow account. Google Play needs this inside the app and as a page anyone can open,
 * so it works signed in (confirmed with the password) and signed out (one line to fill in).
 */
const DeleteAccount = () => {
  const navigate = useNavigate();
  const { account, kind, setKind, contact, setContact, step, reachedAt, send, sendTyped, deletesNow, ask, keep, proof, typed, setTyped, problem, deleteNow } = useDeleteAccount();

  return (
    <div className="container py-12 max-w-2xl">
      <h1 className="text-3xl font-bold mb-2">Delete your ResQNow account</h1>
      <p className="text-muted-foreground mb-8">{DELETE_ACCOUNT_FOR}</p>

      <section aria-label="Ask us to delete your account" className="rounded-2xl border bg-card p-5 md:p-6 mb-10">
        {step === "deleted" ? (
          <div role="status">
            <p className="text-lg font-semibold">Your account is deleted</p>
            <p className="text-muted-foreground mt-1">Your name, phone number, email, vehicles and addresses are removed. You are signed out on every device.</p>
            <Button type="button" variant="outline" size="lg" className="w-full mt-5" onClick={() => window.location.assign("/")}>Go to the home page</Button>
          </div>
        ) : step === "sent" ? (
          <div role="status">
            <p className="text-lg font-semibold">We have your request</p>
            <p className="text-muted-foreground mt-1">Our team will contact you{reachedAt ? <> on <b className="text-foreground">{reachedAt}</b></> : null} to check it is you. Then we delete the account.</p>
            <Button type="button" variant="outline" size="lg" className="w-full mt-5" onClick={() => navigate(-1)}>Go back</Button>
          </div>
        ) : account ? (
          <>
            <p className="text-muted-foreground">You are signed in as</p>
            <p className="text-lg font-semibold break-words">{account.name || account.phone || account.email}</p>
            {account.name && (account.phone || account.email) ? <p className="text-muted-foreground break-words">{account.phone || account.email}</p> : null}
            {step === "start" ? (
              <Button type="button" variant="destructive" size="lg" className="w-full mt-5" onClick={ask}>Delete my account</Button>
            ) : deletesNow ? (
              <form className="mt-5" onSubmit={(event) => void deleteNow(event)}>
                <p className="font-semibold">Delete this account for good? This can’t be undone.</p>
                {proof ? (
                  <>
                    <label htmlFor="delete-proof" className="mt-4 block font-medium">{proof === "password" ? "Your password" : "Type DELETE to confirm"}</label>
                    <Input key={proof} id="delete-proof" type={proof === "password" ? "password" : "text"} autoComplete={proof === "password" ? "current-password" : "off"} autoCapitalize={proof === "password" ? "none" : "characters"} value={typed} onChange={(event) => setTyped(event.target.value)} className="h-12 mt-2 text-base" />
                    {proof === "password" ? <Link to="/forgot-password" className="mt-2 inline-block text-sm text-red-600 hover:underline">Forgot your password?</Link> : null}
                  </>
                ) : null}
                {problem ? <p role="alert" className="mt-4 font-medium text-red-600">{problem.text}{problem.requests ? <> <Link to="/my-requests" className="underline">Open my requests</Link></> : null}</p> : null}
                <div className="grid gap-3 mt-4 sm:grid-cols-2">
                  <Button type="submit" variant="destructive" size="lg" disabled={step === "sending" || !typed.trim()}>{step === "sending" ? "Deleting…" : "Yes, delete it"}</Button>
                  <Button type="button" variant="outline" size="lg" disabled={step === "sending"} onClick={keep}>Keep my account</Button>
                </div>
              </form>
            ) : (
              <div className="mt-5">
                <p className="font-semibold">Delete this account for good? This can’t be undone.</p>
                <div className="grid gap-3 mt-3 sm:grid-cols-2">
                  <Button type="button" variant="destructive" size="lg" disabled={step === "sending"} onClick={() => void send(account)}>{step === "sending" ? "Sending…" : "Yes, delete it"}</Button>
                  <Button type="button" variant="outline" size="lg" disabled={step === "sending"} onClick={keep}>Keep my account</Button>
                </div>
              </div>
            )}
          </>
        ) : (
          <form onSubmit={sendTyped}>
            <p className="font-semibold mb-2" id="delete-kind">I use ResQNow as</p>
            <div role="radiogroup" aria-labelledby="delete-kind" className="grid grid-cols-2 gap-3 mb-5">
              {ACCOUNT_KINDS.map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={kind === value} onClick={() => setKind(value)}
                  className={cn("min-h-12 rounded-xl border px-3 py-2 font-medium", kind === value ? "border-red-600 bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-200" : "text-foreground")}>{label}</button>
              ))}
            </div>
            <label htmlFor="delete-contact" className="font-semibold">Phone number or email on the account</label>
            <Input id="delete-contact" required value={contact} onChange={(event) => setContact(event.target.value)} autoComplete="tel" className="h-12 mt-2 text-base" />
            <Button type="submit" variant="destructive" size="lg" className="w-full mt-4" disabled={step === "sending"}>{step === "sending" ? "Sending…" : "Ask to delete my account"}</Button>
          </form>
        )}
        {step === "failed" ? <p role="alert" className="mt-4 font-medium text-red-600">That did not go through. Please try again, or call or email us.</p> : null}
        <p className={cn("text-sm text-muted-foreground mt-5", step === "deleted" && "hidden")}>
          You can also ask by email at <a href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20account`} className="text-red-600 hover:underline">{SUPPORT_EMAIL}</a> or by phone on <a href={`tel:${SUPPORT_PHONE.replace(/\s+/g, "")}`} className="text-red-600 hover:underline whitespace-nowrap">{SUPPORT_PHONE}</a>.
        </p>
      </section>

      <div className="space-y-6">
        {DELETE_ACCOUNT.map((section, i) => (
          <Fragment key={section.title}>
            {i > 0 ? <Separator /> : null}
            <section>
              <Heading>{section.title}</Heading>
              {section.text ? <p className="text-muted-foreground leading-relaxed">{section.text}</p> : null}
              {section.points ? (
                <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
                  {section.points.map((point) => <li key={point.text}>{point.name ? <strong>{point.name}:</strong> : null} {point.text}</li>)}
                </ul>
              ) : null}
            </section>
          </Fragment>
        ))}
      </div>
    </div>
  );
};

export default DeleteAccount;
