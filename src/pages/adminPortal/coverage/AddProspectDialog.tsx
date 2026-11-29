import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { addProspect, type ProspectOutcome } from "../api/coverageApi";
import { service } from "../format";
import { Btn, Dialog, Note } from "../ui";
import { truckName, vehicleName } from "./names";

const Chips = ({ label, options, value, onChange, single }: { label: string; options: { value: string; label: string }[]; value: string[]; onChange: (value: string[]) => void; single?: boolean }) => (
  <div className="cv-field" role="group" aria-label={label}>
    <span>{label}</span>
    <div className="cv-wrap">
      {options.map((option) => {
        const on = value.includes(option.value);
        return <button key={option.value} type="button" aria-pressed={on} className={cn("cv-chip", on && "is-on")} onClick={() => onChange(single ? [option.value] : on ? value.filter((item) => item !== option.value) : [...value, option.value])}>{option.label}</button>;
      })}
    </div>
  </div>
);

/** What someone told us on a call. Nothing is filled in from anywhere else. */
export default function AddProspectDialog({ place, services, trucks, vehicles, startService, onClose }: {
  place: { ref: string; name: string; district: string } | null; services: string[]; trucks: string[]; vehicles: string[]; startService?: string; onClose: () => void;
}) {
  const client = useQueryClient();
  const id = useId();
  const [form, setForm] = useState({ name: "", shop: "", phone: "", km: "", note: "", next: "" });
  const [chosen, setChosen] = useState<string[]>(startService ? [startService] : []);
  const [fleet, setFleet] = useState<string[]>([]);
  const [kinds, setKinds] = useState<string[]>([]);
  const [goes, setGoes] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<string[]>(["interested"]);
  const save = useMutation({
    mutationFn: () => addProspect({
      name: form.name.trim(), phone: form.phone, shop: form.shop.trim() || undefined, placeRef: place?.ref ?? null, services: chosen, vehicles: kinds, towTrucks: chosen.includes("towing") ? fleet : [],
      radiusKm: form.km.trim() ? Number(form.km) : null, goesToCustomer: goes.length ? goes[0] === "yes" : null, outcome: outcome[0] as ProspectOutcome, note: form.note.trim() || undefined,
      nextCallAt: form.next ? new Date(form.next).toISOString() : null,
    }),
    onSuccess: (added) => {
      toast.success(`${added.name} added to Prospects`);
      void client.invalidateQueries({ queryKey: ["portal"] });
      onClose();
    },
  });
  const ready = form.name.trim().length > 0 && form.phone.replace(/\D/g, "").length >= 10;
  const field = (key: keyof typeof form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="cv-field"><label htmlFor={`${id}${key}`}>{label}</label><input id={`${id}${key}`} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} autoComplete="off" {...props} /></div>
  );
  const stopped = outcome[0] === "do_not_call";
  return (
    <Dialog label="Add a prospect" title="Add to Prospects" sub={`${place ? `${place.name}, ${place.district}. ` : ""}Type what they told you on the call. Nothing is copied from Google.`} onClose={onClose} testId="add-prospect"
      footNote="Name and number are needed" foot={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="dark" disabled={!ready || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save"}</Btn></>}>
      {save.isError ? <div role="alert"><Note tone="bad" icon="error">{save.error instanceof Error ? save.error.message : "Could not save."}</Note></div> : null}
      <div className="cv-form">
        {field("name", "Their name", { maxLength: 160 })}
        {field("shop", "Shop name", { maxLength: 160 })}
        {field("phone", "Mobile number", { type: "tel", inputMode: "tel", maxLength: 20 })}
        {field("km", "How far they go (km)", { inputMode: "numeric", maxLength: 3 })}
      </div>
      <Chips label="Services" options={services.map((key) => ({ value: key, label: service(key) }))} value={chosen} onChange={setChosen} />
      {chosen.includes("towing") && trucks.length ? <Chips label="Tow trucks" options={trucks.map((key) => ({ value: key, label: truckName(key) }))} value={fleet} onChange={setFleet} /> : null}
      {vehicles.length ? <Chips label="Vehicles" options={vehicles.map((key) => ({ value: key, label: vehicleName(key) }))} value={kinds} onChange={setKinds} /> : null}
      <Chips label="Do they go to the customer?" options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} value={goes} onChange={setGoes} single />
      <Chips label="How did it go?" options={[{ value: "interested", label: "Interested" }, { value: "call_back", label: "Call back later" }, { value: "no_answer", label: "No answer" }, { value: "not_interested", label: "Not interested" }, { value: "do_not_call", label: "Don’t call again" }]} value={outcome} onChange={setOutcome} single />
      {stopped ? <Note tone="warn" icon="block">Only the number is kept, so that nobody calls them again.</Note> : (
        <div className="cv-form">{field("next", "Next call", { type: "datetime-local" })}{field("note", "Note", { maxLength: 500 })}</div>
      )}
    </Dialog>
  );
}
