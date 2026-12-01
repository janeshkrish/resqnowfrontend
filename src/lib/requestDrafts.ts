// Half-filled service requests saved on this device (launch checklist #7, QA-016).
//
// A draft holds the customer's name, phone, pickup and drop addresses, answers and
// photo/voice links, so it belongs to one signed-in account: the key carries the
// account ID, sign-out clears every draft, and signing in as someone else clears the
// previous customer's drafts. Drafts saved before this (no account in the key) are
// removed rather than shown to whoever opens the form next.
//
// Every draft read or write goes through here; requestDrafts.test.ts fails if
// another file builds a draft key by hand.

const LEGACY_PREFIX = "resqnow_service_request_";
const PREFIX = `${LEGACY_PREFIX}v2:`;

export type RequestDraft<FormData = Record<string, unknown>> = {
  currentStep: number;
  formData: FormData;
};

type AccountId = string | number | null | undefined;

/** Storage key for one account's draft of one service; null when nobody is signed in. */
export function requestDraftKey(accountId: AccountId, service: string, family: string): string | null {
  const account = accountId == null ? "" : String(accountId).trim();
  if (!account) return null;
  return `${PREFIX}${account}:${service}_${family}`;
}

function remove(key: string) {
  try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
}

/** The saved draft, or null. A draft that is broken or not a draft is removed. */
export function readRequestDraft<FormData = Record<string, unknown>>(key: string | null): RequestDraft<FormData> | null {
  if (!key) return null;
  let stored: string | null;
  try { stored = localStorage.getItem(key); } catch { return null; }
  if (stored == null) return null;
  try {
    const parsed = JSON.parse(stored);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)
      && parsed.formData && typeof parsed.formData === "object" && !Array.isArray(parsed.formData)) {
      const step = Number(parsed.currentStep);
      return { currentStep: Number.isInteger(step) && step > 0 ? step : 1, formData: parsed.formData as FormData };
    }
  } catch {
    // Not JSON: fall through and drop it.
  }
  remove(key);
  return null;
}

export function writeRequestDraft(key: string | null, draft: RequestDraft<unknown>) {
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Private mode or storage full: the form simply starts empty next time.
  }
}

const accountOf = (key: string) => key.slice(PREFIX.length).split(":")[0];

/**
 * Remove saved drafts (and their pending-submission records) from this device.
 * With keepAccount, that account's own drafts stay; every other account's and
 * every pre-account draft go.
 */
export function clearRequestDrafts({ keepAccount }: { keepAccount?: AccountId } = {}) {
  const keep = keepAccount == null ? "" : String(keepAccount).trim();
  let keys: string[];
  try {
    keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k): k is string => Boolean(k));
  } catch {
    return;
  }
  for (const key of keys) {
    if (!key.startsWith(LEGACY_PREFIX)) continue;
    if (keep && key.startsWith(PREFIX) && accountOf(key) === keep) continue;
    remove(key);
  }
}
