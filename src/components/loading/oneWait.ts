/**
 * A page often opens in steps: its code, then the login, then its data, and each step shows its own PageLoading.
 * To the person it is one wait, so the next one carries on from the first: the line does not start again, and
 * "Taking longer than usual" comes 8 seconds after the beginning, not 8 seconds after the last step.
 */
const SAME_WAIT_MS = 500;
let since = 0;
let path = "";
let open = 0;
let closedAt = 0;

/** When this wait began. */
export function waitBegan(): number {
  const now = Date.now();
  const here = window.location.pathname;
  if (here !== path || (open === 0 && now - closedAt > SAME_WAIT_MS)) since = now;
  path = here;
  return since;
}

/** Call while a PageLoading is on the page; the answer takes it off again. */
export function keepWait(): () => void {
  open += 1;
  return () => {
    open -= 1;
    closedAt = Date.now();
  };
}
