import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import { useLatestCallback } from "./useLatestCallback";

test("it keeps one identity and always works with the newest values", () => {
  const { result, rerender } = renderHook(({ value }) => useLatestCallback((extra: number) => value + extra), { initialProps: { value: 1 } });
  const first = result.current;
  expect(first(1)).toBe(2);
  act(() => rerender({ value: 10 }));
  expect(result.current).toBe(first);
  expect(first(1)).toBe(11);
});
