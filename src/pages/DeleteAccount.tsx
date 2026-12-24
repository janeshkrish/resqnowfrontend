import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/contexts/AuthContext";
import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";

const SUPPORT_EMAIL = "resqnow01@gmail.com";
const SUPPORT_PHONE = "+91 95665 10080";

type Kind = "customer" | "technician";
type Account = { kind: Kind; id?: string; name: string; phone: string; email: string };

/** Sends the request to our support inbox, the same way the Contact page does. */
async function sendRequest({ kind, id, name, phone, email }: Account) {
  const who = kind === "technician" ? "Technician or fleet owner" : "Customer";
  const res = await apiFetch("/api/public/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: name || "ResQNow user",
      // The form needs an address to reply to; someone without one is called instead.
      email: email || SUPPORT_EMAIL,
      subject: "Delete my account",
      message: [
        "Please delete this ResQNow account.",
        `Account: ${who}${id ? `, ID ${id}` : ""}`,
        `Phone: ${phone || "not given"}`,
        `Email: ${email || "not given"}`,
        id ? "Sent while signed in to this account." : "Sent without signing in. Check it is the owner before deleting.",
      ].join("\n"),
    }),
  });
  if (!res.ok) throw new Error("not sent");
}

const Heading = ({ children }: { children: string }) => <h2 className="text-xl font-semibold mb-3 text-primary">{children}</h2>;

/**
 * Close a ResQNow account. Google Play needs this inside the app and as a page anyone can open,
 * so it works signed in (two taps) and signed out (one line to fill in).
 */
const DeleteAccount = () => {
  const { user } = useAuth();
  const { technician } = useTechnicianAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const askedAs: Kind = params.get("for") === "technician" ? "technician" : "customer";

  const customerAccount: Account | null = user
    ? { kind: "customer", id: String(user.id), name: user.name || "", phone: user.phone || "", email: user.email || "" } : null;
  const technicianAccount: Account | null = technician
    ? { kind: "technician", id: String(technician.id), name: technician.name || "", phone: technician.phone || "", email: technician.email || "" } : null;
  const account = askedAs === "technician" ? technicianAccount : customerAccount ?? technicianAccount;

  const [kind, setKind] = useState<Kind>(askedAs);
  const [contact, setContact] = useState("");
  const [step, setStep] = useState<"start" | "sure" | "sending" | "sent" | "failed">("start");
  const [reachedAt, setReachedAt] = useState("");

  const send = async (request: Account) => {
    setStep("sending");
    try {
      await sendRequest(request);
      setReachedAt(request.phone || request.email);
      setStep("sent");
    } catch {
      setStep("failed");
    }
  };

  const sendTyped = (event: FormEvent) => {
    event.preventDefault();
    const value = contact.trim();
    if (!value) return;
    const isEmail = value.includes("@");
    void send({ kind, name: "", phone: isEmail ? "" : value, email: isEmail ? value : "" });
  };

  return (
    <div className="container py-12 max-w-2xl">
      <h1 className="text-3xl font-bold mb-2">Delete your ResQNow account</h1>
      <p className="text-muted-foreground mb-8">For customers, technicians and fleet owners who use the ResQNow app or website.</p>

      <section aria-label="Ask us to delete your account" className="rounded-2xl border bg-card p-5 md:p-6 mb-10">
        {step === "sent" ? (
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
              <Button type="button" variant="destructive" size="lg" className="w-full mt-5" onClick={() => setStep("sure")}>Delete my account</Button>
            ) : (
              <div className="mt-5">
                <p className="font-semibold">Delete this account for good? This can’t be undone.</p>
                <div className="grid gap-3 mt-3 sm:grid-cols-2">
                  <Button type="button" variant="destructive" size="lg" disabled={step === "sending"} onClick={() => void send(account)}>{step === "sending" ? "Sending…" : "Yes, delete it"}</Button>
                  <Button type="button" variant="outline" size="lg" disabled={step === "sending"} onClick={() => setStep("start")}>Keep my account</Button>
                </div>
              </div>
            )}
          </>
        ) : (
          <form onSubmit={sendTyped}>
            <p className="font-semibold mb-2" id="delete-kind">I use ResQNow as</p>
            <div role="radiogroup" aria-labelledby="delete-kind" className="grid grid-cols-2 gap-3 mb-5">
              {([["customer", "Customer"], ["technician", "Technician or fleet owner"]] as const).map(([value, label]) => (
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
        <p className="text-sm text-muted-foreground mt-5">
          You can also ask by email at <a href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20account`} className="text-red-600 hover:underline">{SUPPORT_EMAIL}</a> or by phone on <a href={`tel:${SUPPORT_PHONE.replace(/\s+/g, "")}`} className="text-red-600 hover:underline whitespace-nowrap">{SUPPORT_PHONE}</a>.
        </p>
      </section>

      <div className="space-y-6">
        <section>
          <Heading>In the app</Heading>
          <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
            <li><strong>Customers:</strong> Account, then Privacy and security, then Delete my account.</li>
            <li><strong>Technicians and fleet owners:</strong> Me, then Password and app data, then Delete my account.</li>
          </ul>
        </section>
        <Separator />
        <section>
          <Heading>What we delete</Heading>
          <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
            <li><strong>Customers:</strong> your name, phone number, email and other details, saved vehicles, requests with their places and photos, reviews, invoices, our payment records, and anything Thozhan saved.</li>
            <li><strong>Technicians and fleet owners:</strong> your name, phone number, email, photo and documents, services and prices, location history, reviews, and wallet and payout records.</li>
          </ul>
        </section>
        <Separator />
        <section>
          <Heading>What is kept</Heading>
          <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
            <li>Jobs a technician did stay in the customer’s history, no longer linked to the technician’s account.</li>
            <li>Razorpay, the company that handles online payments, keeps its own payment records under its own rules.</li>
            <li>If a job is still running, we delete the account after it ends.</li>
          </ul>
        </section>
        <Separator />
        <section>
          <Heading>Delete only some things</Heading>
          <p className="text-muted-foreground leading-relaxed">You can keep your account and still remove a saved vehicle in My garage, or delete what Thozhan saved in Account, under Help Thozhan learn. For anything else, ask us.</p>
        </section>
      </div>
    </div>
  );
};

export default DeleteAccount;
