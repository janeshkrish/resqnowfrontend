import { useEffect, useRef } from "react";

import { useLatestCallback } from "@/hooks/useLatestCallback";

/**
 * Runs `run` every `everyMs` while the app is on screen. Coming back to the screen after longer than that
 * runs it at once. Returns the way to stop.
 */
export function pollWhileVisible(run: () => void, everyMs: number): () => void {
  let last = Date.now();
  const refresh = () => {
    last = Date.now();
    run();
  };
  const timer = window.setInterval(() => {
    if (document.visibilityState !== "hidden") refresh();
  }, everyMs);
  const onVisible = () => {
    if (document.visibilityState !== "hidden" && Date.now() - last >= everyMs) refresh();
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

type Options = {
  enabled?: boolean;
  /** The live connection works, so the server already says what changes. */
  live: boolean;
  /** How often to ask without the live connection. */
  everyMs: number;
  /** How often to ask with it, in case one message was missed. */
  liveMs: number;
};

/**
 * Keeps a screen up to date (LOAD-020): often while the live connection is down, seldom while it works, never
 * while the app is in the background, and once as soon as a lost connection is back. The caller does the first load.
 */
export function useLiveRefresh(run: () => void, { enabled = true, live, everyMs, liveMs }: Options): void {
  const refresh = useLatestCallback(run);
  const everyNow = live ? liveMs : everyMs;
  useEffect(() => (enabled ? pollWhileVisible(refresh, everyNow) : undefined), [enabled, everyNow, refresh]);

  const wasLive = useRef(false);
  const lost = useRef(false);
  useEffect(() => {
    if (!live) {
      lost.current = wasLive.current;
      return;
    }
    wasLive.current = true;
    if (!lost.current) return;
    lost.current = false;
    if (enabled) refresh();
  }, [live, enabled, refresh]);
}
