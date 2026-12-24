import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";
import { apiFetch } from "@/lib/api";

export const DELETE_ACCOUNT_EMAIL = "resqnow01@gmail.com";

type Kind = "customer" | "technician";
type Account = { kind: Kind; id?: string; name: string; phone: string; email: string };

export const ACCOUNT_KINDS: Array<[Kind, string]> = [["customer", "Customer"], ["technician", "Technician or fleet owner"]];

/** Sends the request to our support inbox, the same way the Contact page does. */
async function sendRequest({ kind, id, name, phone, email }: Account) {
  const who = kind === "technician" ? "Technician or fleet owner" : "Customer";
  const res = await apiFetch("/api/public/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: name || "ResQNow user",
      // The form needs an address to reply to; someone without one is called instead.
      email: email || DELETE_ACCOUNT_EMAIL,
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

/** Asking for an account to be deleted, signed in or not. Shared by the phone page and the desktop page. */
export function useDeleteAccount() {
  const { user } = useAuth();
  const { technician } = useTechnicianAuth();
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

  /** The one line of someone who is not signed in: a phone number or an email. */
  const sendTyped = (event: FormEvent) => {
    event.preventDefault();
    const value = contact.trim();
    if (!value) return;
    const isEmail = value.includes("@");
    void send({ kind, name: "", phone: isEmail ? "" : value, email: isEmail ? value : "" });
  };

  return { account, kind, setKind, contact, setContact, step, setStep, reachedAt, send, sendTyped };
}
