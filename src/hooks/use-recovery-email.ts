import { useEffect, useState, type FormEvent } from "react";

import { recoveryRequest, type RecoveryRole } from "@/lib/passwordRecovery";

type Status = { email: string | null; hasPassword: boolean; verified: boolean };

/** Whether an account can reset its password by email, and proving the email when it cannot yet. Shared by the phone page and the desktop page. */
export function useRecoveryEmail(role: RecoveryRole) {
  const [status, setStatus] = useState<Status | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    setStatus(null);
    recoveryRequest(role, "status", undefined, true)
      .then((value) => { if (active) setStatus(value); })
      .catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [role, reload]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await recoveryRequest(role, "verification/request", { currentPassword: password }, true);
      setMessage(result.message);
      setPassword("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return { status, password, setPassword, error, message, busy, submit, refresh: () => setReload((n) => n + 1) };
}
