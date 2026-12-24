import { useState, type FormEvent } from 'react';
import { recoveryRequest, type RecoveryRole } from '@/lib/passwordRecovery';
import { clearRecoveryToken, getRecoveryToken } from '@/lib/passwordRecoveryLink';

export type RecoveryProps = { role: RecoveryRole; mode: 'request' | 'reset' | 'verify' };
/** Asking for a password link, choosing the new password, and confirming the recovery email. */
export function usePasswordRecovery({ role, mode }: RecoveryProps) {
  const [token] = useState(getRecoveryToken);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const prefix = role === 'technician' ? '/technician' : '';
  const invalid = mode !== 'request' && !token;
  const title = mode === 'request' ? 'Forgot password' : mode === 'reset' ? 'Set a new password' : 'Verify recovery email';

  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (busy) return;
    setError('');
    if (mode === 'reset') {
      if (password !== confirmation) { setError('Your passwords must match.'); return; }
      if (password.trim().length < 12 || new TextEncoder().encode(password).length > 72) { setError('Use at least 12 nonblank characters and no more than 72 UTF-8 bytes.'); return; }
    }
    setBusy(true);
    try {
      const result = await recoveryRequest(role, mode === 'request' ? 'request' : mode === 'reset' ? 'confirm' : 'verification/confirm',
        mode === 'request' ? { email } : mode === 'reset' ? { token, password } : { token });
      setMessage(result.message); setPassword(''); setConfirmation('');
      if (mode !== 'request') clearRecoveryToken();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Please try again.'); }
    finally { setBusy(false); }
  };

  return { email, setEmail, password, setPassword, confirmation, setConfirmation, busy, error, message, prefix, invalid, title, submit };
}
