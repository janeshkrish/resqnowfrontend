import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useLiveRefresh } from "./useLiveRefresh";

// LOAD-020: every open screen asked the server again every few seconds, on screen or not.

let hidden = false;
const show = (visible: boolean) => {
  hidden = !visible;
  document.dispatchEvent(new Event("visibilitychange"));
};
beforeEach(() => {
  hidden = false;
  vi.useFakeTimers();
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => (hidden ? "hidden" : "visible"));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const start = (live: boolean, enabled = true) => {
  const run = vi.fn();
  const hook = renderHook((props: { live: boolean; enabled: boolean }) => useLiveRefresh(run, { ...props, everyMs: 10_000, liveMs: 60_000 }), { initialProps: { live, enabled } });
  return { run, ...hook };
};

it("asks often without the live connection and seldom with it", () => {
  const { run, rerender } = start(false);
  act(() => { vi.advanceTimersByTime(60_000); });
  expect(run).toHaveBeenCalledTimes(6);
  rerender({ live: true, enabled: true });
  act(() => { vi.advanceTimersByTime(120_000); });
  expect(run).toHaveBeenCalledTimes(8);
});

it("does not ask while the app is in the background, and asks once on return", () => {
  const { run } = start(false);
  act(() => show(false));
  act(() => { vi.advanceTimersByTime(300_000); });
  expect(run).not.toHaveBeenCalled();
  act(() => show(true));
  expect(run).toHaveBeenCalledTimes(1);
  act(() => { show(false); show(true); });
  expect(run).toHaveBeenCalledTimes(1);
});

it("asks at once when a lost live connection is back, but not when it first connects", () => {
  const { run, rerender } = start(false);
  rerender({ live: true, enabled: true });
  expect(run).not.toHaveBeenCalled();
  rerender({ live: false, enabled: true });
  rerender({ live: true, enabled: true });
  expect(run).toHaveBeenCalledTimes(1);
});

it("does nothing while it is switched off, and stops with the screen", () => {
  const off = start(false, false);
  act(() => { vi.advanceTimersByTime(60_000); });
  expect(off.run).not.toHaveBeenCalled();
  const on = start(false);
  on.unmount();
  act(() => { vi.advanceTimersByTime(60_000); });
  expect(on.run).not.toHaveBeenCalled();
});
