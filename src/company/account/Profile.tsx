import { useState, type FormEvent } from "react";

import { useAccountSettings } from "@/hooks/use-account-settings";
import { profileProblem } from "@/lib/profileChecks";
import { Field, FormProblem } from "../Field";

const GENDERS = [["female", "Female"], ["male", "Male"], ["other", "Other"], ["", "Rather not say"]] as const;
const dateOnly = (value?: string) => {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date.toISOString().split("T")[0] : "";
};

/** Who the customer is. The technician sees the name and calls the number. */
export function Profile() {
  const { user, me, saveProfile } = useAccountSettings();
  return (
    <>
      <h1 className="h2">Profile</h1>
      {/* The form starts from the account's own record, so it is drawn once that is here. */}
      {user && !me.isPending ? <Details key={String(me.isSuccess)} user={user} save={saveProfile} /> : <div className="bx2 wt3" role="status" aria-label="Loading your details" />}
    </>
  );
}

type User = NonNullable<ReturnType<typeof useAccountSettings>["user"]>;
type Changes = { name?: string; phone?: string; birthday?: string; gender?: string };

function Details({ user, save }: { user: User; save: (changes: Changes) => Promise<void> }) {
  const saved = { name: user.name ?? "", phone: user.phone ?? "", birthday: dateOnly(user.birthday), gender: String(user.gender ?? "").toLowerCase() };
  const [form, setForm] = useState(saved);
  const [problems, setProblems] = useState<Changes>({});
  const [refused, setRefused] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (field: keyof typeof form) => (value: string) => {
    setForm((now) => ({ ...now, [field]: value }));
    setProblems((now) => ({ ...now, [field]: undefined }));
  };
  const changes = Object.fromEntries(Object.entries(form).map(([field, value]) => [field, value.trim()]).filter(([field, value]) => value !== saved[field as keyof typeof saved])) as Changes;
  const changed = Object.keys(changes).length > 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setRefused("");
    const wrong: Changes = {
      name: form.name.trim() ? profileProblem("name", form.name) : "Write your name. Your technician calls you by it.",
      phone: "phone" in changes ? profileProblem("phone", form.phone) : "",
      birthday: "birthday" in changes ? profileProblem("birthday", form.birthday) : "",
    };
    setProblems(wrong);
    if (Object.values(wrong).some(Boolean)) return;
    setSaving(true);
    try {
      await save(changes);
    } catch (error) {
      // What was written stays in the fields.
      setRefused(error instanceof Error ? error.message : "That was not saved. Please try again.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <form className="bx2" noValidate onSubmit={(event) => void submit(event)}>
      <div className="two2">
        <Field label="Full name" error={problems.name || undefined}>{(field) => <input {...field} type="text" autoComplete="name" maxLength={120} value={form.name} onChange={(event) => set("name")(event.target.value)} />}</Field>
        <Field label="Mobile number" error={problems.phone || undefined}>{(field) => <input {...field} type="tel" autoComplete="tel" maxLength={20} placeholder="98765 43210" value={form.phone} onChange={(event) => set("phone")(event.target.value)} />}</Field>
        <Field label="Email address">{(field) => <input {...field} type="email" readOnly placeholder="Not added" value={user.email ?? ""} />}</Field>
        <Field label="Birthday" error={problems.birthday || undefined}>{(field) => <input {...field} type="date" autoComplete="bday" value={form.birthday} onChange={(event) => set("birthday")(event.target.value)} />}</Field>
      </div>
      {user.email ? <p className="vrf">{user.isVerified ? "Your email is verified" : null}<span className="sm">Your email is how you sign in, so it cannot be changed here.</span></p> : null}
      <fieldset>
        <legend className="lg2">Gender</legend>
        <div className="pills">
          {GENDERS.map(([value, name]) => <button key={name} type="button" className={form.gender === value ? "on" : undefined} aria-pressed={form.gender === value} onClick={() => set("gender")(value)}>{name}</button>)}
        </div>
      </fieldset>
      {refused ? <FormProblem>{refused}</FormProblem> : null}
      <button type="submit" className="btn" disabled={saving || !changed}>{saving ? "Saving…" : "Save changes"}</button>
    </form>
  );
}
