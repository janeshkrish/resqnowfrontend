import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";
import { apiFetch, readJsonSafely } from "@/lib/api";
import { recoveryRequest } from "@/lib/passwordRecovery";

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

/** What a customer types so that nobody else can delete the account: their password, or the word DELETE without one. */
type Proof = "password" | "word";

/**
 * Closing an account. Shared by the phone page and the desktop page. A signed-in customer's account is deleted right
 * away (T-44). A technician's, and that of someone who is not signed in, is a request to our team.
 */
export function useDeleteAccount() {
  const { user, endSession } = useAuth();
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
  const [step, setStep] = useState<"start" | "sure" | "sending" | "sent" | "failed" | "deleted">("start");
  const [reachedAt, setReachedAt] = useState("");
  const [proof, setProof] = useState<Proof | null>(null);
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<{ text: string; requests?: boolean } | null>(null);
  const deletesNow = account?.kind === "customer";

  /** The question before anything is sent. A customer is also asked for the password, if the account has one. */
  const ask = () => {
    setStep("sure");
    if (!deletesNow || proof) return;
    recoveryRequest("user", "status", undefined, true)
      .then((status: { hasPassword?: boolean }) => setProof(status?.hasPassword ? "password" : "word"))
      .catch(() => setProof("word")); // The server says so if it wants the password after all.
  };
  const keep = () => {
    setStep("start");
    setTyped("");
    setProblem(null);
  };

  const deleteNow = async (event: FormEvent) => {
    event.preventDefault();
    if (step === "sending" || !typed.trim()) return;
    setStep("sending");
    setProblem(null);
    try {
      const res = await apiFetch("/api/users/me/delete", { method: "POST", body: JSON.stringify(proof === "password" ? { password: typed } : { confirm: typed.trim() }) });
      if (res.ok) {
        setStep("deleted");
        endSession();
        return;
      }
      const answer = await readJsonSafely<{ code?: string; error?: string }>(res).catch(() => null);
      if (answer?.code === "PASSWORD_REQUIRED") {
        setProof("password");
        setTyped("");
      }
      setProblem({ text: answer?.error || "Your account could not be deleted. Nothing was changed. Please try again.", requests: ["BOOKING_OPEN", "PAYMENT_OPEN"].includes(String(answer?.code)) });
    } catch {
      setProblem({ text: "Could not connect. Nothing was changed. Check your connection and try again." });
    }
    setStep("sure");
  };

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

  return { account, kind, setKind, contact, setContact, step, reachedAt, send, sendTyped, deletesNow, ask, keep, proof, typed, setTyped, problem, deleteNow };
}
