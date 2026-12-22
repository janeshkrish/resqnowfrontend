import { edgeLight } from "./edgeLight";

/** Fetches Thozhan's page and prepares the light while the app is only listening for its name, so he can answer at once. */
export async function warmThozhan(): Promise<void> {
  try {
    await import("@/pages/VoiceThozhanPage");
    edgeLight().warm();
  } catch { /* it loads when it is needed */ }
}

/** Runs when the phone has nothing better to do; returns how to call it off. */
export function whenIdle(work: () => void): () => void {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(work, { timeout: 4000 });
    return () => cancelIdleCallback(id);
  }
  const timer = setTimeout(work, 1500);
  return () => clearTimeout(timer);
}
