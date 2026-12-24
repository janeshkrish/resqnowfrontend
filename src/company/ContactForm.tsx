import { useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";

import { apiFetch } from "@/lib/api";
import { Field, FormProblem } from "./Field";
import { tick } from "./kit";

const TOPICS = ["My vehicle", "Our fleet", "Our vehicle brand", "Insurance", "Joining as a technician", "Something else"];
const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());

/** Sends the message to the office by email, through the same address on the server as before. */
export function ContactForm() {
  const start = useLocation().state as { message?: string } | null;
  const [topic, setTopic] = useState(start?.message ? TOPICS.length - 1 : 0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState(start?.message ?? "");
  const [state, setState] = useState<"form" | "checked" | "sending" | "sent">("form");
  const [problem, setProblem] = useState("");
  const errors = state === "form" ? {} : {
    name: name.trim() ? undefined : "Please write your name",
    email: isEmail(email) ? undefined : "Please write an email address we can reply to",
    message: message.trim() ? undefined : "Please write a short message",
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (state === "sending") return;
    setProblem("");
    if (!name.trim() || !isEmail(email) || !message.trim()) { setState("checked"); return; }
    setState("sending");
    try {
      const response = await apiFetch("/api/public/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), subject: TOPICS[topic], message: message.trim() }),
      });
      if (response.ok) { setState("sent"); return; }
      const answer = await response.json().catch(() => ({}));
      setProblem(response.status === 429 ? "You have sent several messages already. Please try again in an hour." : (response.status === 400 && answer?.error) || "Your message could not be sent. Please try again in a moment.");
    } catch {
      setProblem("Your message could not be sent. Check your internet and try again.");
    }
    setState("checked");
  };

  if (state === "sent") {
    return (
      <div className="fmx ok3" role="status">
        {tick}
        <h2 className="h2">Message sent</h2>
        <p className="lead">We have it, and we will write back to you shortly.</p>
        <button type="button" className="btn o" onClick={() => { setMessage(""); setState("form"); }}>Write another</button>
      </div>
    );
  }
  return (
    <form className="fmx" noValidate onSubmit={send} data-testid="contact-form">
      <fieldset>
        <legend className="lg2">What would you like to talk about?</legend>
        <div className="pills">
          {TOPICS.map((text, i) => <button key={text} type="button" className={i === topic ? "on" : undefined} aria-pressed={i === topic} onClick={() => setTopic(i)}>{text}</button>)}
        </div>
      </fieldset>
      <div className="two2">
        <Field label="Full name" error={errors.name}>{(field) => <input {...field} type="text" autoComplete="name" maxLength={120} placeholder="Your name" value={name} onChange={(event) => setName(event.target.value)} />}</Field>
        <Field label="Email address" error={errors.email}>{(field) => <input {...field} type="email" autoComplete="email" maxLength={160} placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />}</Field>
      </div>
      <Field label="Your message" error={errors.message}>{(field) => <textarea {...field} maxLength={5000} placeholder="Tell us a little more" value={message} onChange={(event) => setMessage(event.target.value)} />}</Field>
      {problem ? <FormProblem>{problem}</FormProblem> : null}
      <button type="submit" className="btn" disabled={state === "sending"}>{state === "sending" ? "Sending" : "Send message"}</button>
      <p className="sm">We reply by email, usually within two hours.</p>
    </form>
  );
}
