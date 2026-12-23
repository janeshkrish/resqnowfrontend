import { useCallback, useLayoutEffect, useRef } from "react";

/**
 * A function that never changes identity but always runs the newest version of `fn`. For effects that
 * must not start again on every render, and still must not work with old data (BUG-040).
 * Call it from effects and events only, never while rendering.
 */
export function useLatestCallback<Args extends unknown[], Result>(fn: (...args: Args) => Result): (...args: Args) => Result {
  const latest = useRef(fn);
  useLayoutEffect(() => {
    latest.current = fn;
  });
  return useCallback((...args: Args) => latest.current(...args), []);
}
