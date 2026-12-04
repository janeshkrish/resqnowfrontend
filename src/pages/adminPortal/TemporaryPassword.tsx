import { useEffect, useState } from "react";
import { toast } from "sonner";

import type { RecordId } from "@/lib/recordId";
import { giveTechnicianTemporaryPassword, type TemporaryPassword } from "./api/portalApi";
import { dayAndTime } from "./format";
import { phoneWords } from "./phoneWords";
import { Btn, Check, Dialog, Note } from "./ui";

// A temporary password for a technician who forgot theirs: eight digits, read out on the call.
// It works once, for a day; the app then asks them to choose their own. Never kept, so shown only once.

/** The password, big, to read out once. */
export function GivenPassword({ name, password, onDone }: { name: string; password: TemporaryPassword; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(password.password); setCopied(true); }
    catch { toast.error("Could not copy. Read it from the screen."); }
  };
  return (
    <div className="pw-full pw-given" role="status" data-testid="temporary-password">
      <p className="ap-cap">Read this out to {name.split(" ")[0]}, slowly</p>
      <div className="pw-digits" aria-label={`Temporary password ${password.password.split("").join(" ")}`}>
        <span>{password.password.slice(0, 4)}</span><span>{password.password.slice(4)}</span>
      </div>
      <p className="pw-faint">
        Works once, until {dayAndTime(password.expiresAt)}. When they log in with it, the app asks them to choose their own.
        This is the only time it is shown.
      </p>
      <p className="pw-faint">If their app is old and does not ask, they can log in at <b>resqnow.org/technician/login</b> in their phone’s browser.</p>
      <div className="pw-given-btns">
        <Btn icon={copied ? "check" : "content_copy"} onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</Btn>
        <Btn variant="dark" icon="check" onClick={onDone}>Done, they have it</Btn>
      </div>
    </div>
  );
}

/** From a technician's record, when they call the office instead of asking in the app. */
export function TemporaryPasswordDialog({ technicianId, name, phone, onClose }: { technicianId: RecordId; name: string; phone: string; onClose: () => void }) {
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [given, setGiven] = useState<TemporaryPassword | null>(null);
  const give = async () => {
    setBusy(true);
    setError("");
    try { setGiven(await giveTechnicianTemporaryPassword(technicianId)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "That did not work. Try again."); }
    finally { setBusy(false); }
  };
  return (
    <Dialog label="Temporary password" title={given ? "Temporary password" : `Temporary password for ${name}`} width={520} onClose={onClose} testId="temporary-password-dialog"
      sub={given ? undefined : "For a technician who forgot their password and called us."}
      foot={given ? undefined : <><Btn onClick={onClose}>Cancel</Btn><Btn variant="dark" icon="key" disabled={!checked || busy} onClick={() => void give()}>{busy ? "Making it…" : "Make temporary password"}</Btn></>}>
      {given ? <GivenPassword name={name} password={given} onDone={onClose} /> : (
        <div className="pw-dialog">
          <p className="pw-faint">Call them back on the number on their record, <b>{phone ? phoneWords(phone) : "no number on file"}</b>, and ask their owner’s name, shop name and area. Do not read these out to them.</p>
          <Check on={checked} onChange={setChecked} label="I called the number on their record and they answered correctly">
            I called the number on their record and they answered correctly.
          </Check>
          <p className="pw-faint">Their old password stops working and their other phones are logged out.</p>
          {error ? <Note tone="bad" icon="error">{error}</Note> : null}
        </div>
      )}
    </Dialog>
  );
}
