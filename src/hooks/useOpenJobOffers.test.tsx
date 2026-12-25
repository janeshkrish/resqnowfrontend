import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { onPushedJobOffer } from "@/lib/jobOfferEvents";
import { useOpenJobOffers } from "./useOpenJobOffers";

// T-07: an offer that came while the app was closed or without signal never showed its card.

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ apiFetch, readJsonSafely: (response: Response) => response.json() }));

const offers = (...rows: object[]) => apiFetch.mockImplementation(async () => new Response(JSON.stringify({ offers: rows })));
const shown = vi.fn();
let stop = () => {};
const busy = { now: false };
const open = (over: { enabled?: boolean; live?: boolean } = {}) =>
  renderHook((props) => useOpenJobOffers({ enabled: true, live: true, busy: () => busy.now, ...props }), { initialProps: over });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  apiFetch.mockReset();
  shown.mockReset();
  busy.now = false;
  stop = onPushedJobOffer((offer) => { shown(offer.requestId); return true; });
});
afterEach(() => { stop(); vi.useRealTimers(); });

it("shows the newest open offer as soon as the page opens, and asks once for signals that come together", async () => {
  offers({ requestId: "new", expiresIn: 20 }, { requestId: "older", expiresIn: 9 });
  open();
  act(() => { window.dispatchEvent(new Event("online")); document.dispatchEvent(new Event("visibilitychange")); });
  await wait(400);
  expect(apiFetch).toHaveBeenCalledTimes(1);
  expect(apiFetch).toHaveBeenCalledWith("/api/technicians/me/offers", { technician: true });
  expect(shown.mock.calls).toEqual([["new"]]);
});

it("asks again when the signal is back", async () => {
  offers();
  open();
  await wait(400);
  expect(shown).not.toHaveBeenCalled();
  offers({ requestId: "missed", expiresIn: 15 });
  act(() => { window.dispatchEvent(new Event("online")); });
  await wait(400);
  expect(shown.mock.calls).toEqual([["missed"]]);
});

it("leaves out an offer that is about to run out", async () => {
  offers({ requestId: "gone", expiresIn: 2 });
  open();
  await wait(400);
  expect(shown).not.toHaveBeenCalled();
});

it("does not disturb a card that is on screen, and asks nothing while signed out", async () => {
  offers({ requestId: "other", expiresIn: 20 });
  busy.now = true;
  const page = open();
  await wait(400);
  expect(apiFetch).not.toHaveBeenCalled();
  busy.now = false;
  page.rerender({ enabled: false });
  await wait(120_000);
  expect(apiFetch).not.toHaveBeenCalled();
});

it("stays quiet when the server cannot answer", async () => {
  apiFetch.mockRejectedValue(new Error("offline"));
  open();
  await wait(400);
  expect(shown).not.toHaveBeenCalled();
});
