import { useEffect } from "react";

import { useLatestCallback } from "@/hooks/useLatestCallback";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { apiFetch, readJsonSafely } from "@/lib/api";
import { announcePushedJobOffer } from "@/lib/jobOfferEvents";

type OpenOffer = { requestId: string; offerId?: string | null; expiresIn?: number | null };

/** An offer with less than this left would be gone before anyone can read it. */
const TOO_LATE_SECONDS = 3;
/** Opening the app fires several of the signals below at once: they share one look. */
const TOGETHER_MS = 300;

type Options = {
  enabled: boolean;
  /** The live connection works. */
  live: boolean;
  /** A card is on screen, or a job is being accepted: leave that one alone. */
  busy: () => boolean;
};

/**
 * Finds a job offer that came while the app was closed, reloading or without signal (T-07): the offer is sent once,
 * so a phone that missed it never showed the card, and the job went past. Asks the server which offers are still open
 * when the page opens, when the connection or the signal comes back and when the app is on screen again. The newest
 * one goes to the card the same way a push does.
 *
 * Call it after the effect that listens with onPushedJobOffer.
 */
export function useOpenJobOffers({ enabled, live, busy }: Options): void {
  const look = useLatestCallback(async () => {
    if (busy() || document.visibilityState === "hidden" || navigator.onLine === false) return;
    try {
      const response = await apiFetch("/api/technicians/me/offers", { technician: true });
      if (!response.ok) return;
      const offers = (await readJsonSafely<{ offers?: OpenOffer[] }>(response))?.offers;
      const newest = (Array.isArray(offers) ? offers : []).find((offer) => offer.expiresIn == null || Number(offer.expiresIn) >= TOO_LATE_SECONDS);
      if (newest && !busy()) announcePushedJobOffer(newest);
    } catch {
      // Without a connection there is nothing to show; the next signal asks again.
    }
  });

  useLiveRefresh(look, { enabled, live, everyMs: 15_000, liveMs: 60_000 });
  useEffect(() => {
    if (!enabled) return;
    let timer: number | undefined;
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void look(), TOGETHER_MS);
    };
    soon();
    window.addEventListener("online", soon);
    document.addEventListener("visibilitychange", soon);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", soon);
      document.removeEventListener("visibilitychange", soon);
    };
  }, [enabled, live, look]);
}
