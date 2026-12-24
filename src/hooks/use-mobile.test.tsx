import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useIsMobile, useIsPhone } from "./use-mobile";

const device = (width: number, height: number, touch: boolean) => {
  vi.stubGlobal("innerWidth", width);
  vi.stubGlobal("screen", { width, height });
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(pointer: coarse)" && touch, addEventListener: () => {}, removeEventListener: () => {} }));
};

describe("useIsPhone", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["a phone", 412, 915, true, true],
    ["a phone held sideways", 915, 412, true, true],
    ["a tablet", 1024, 768, true, false],
    ["a laptop", 1366, 768, false, false],
    ["a laptop with a touch screen", 1536, 864, true, false],
  ])("%s", (_name, width, height, touch, phone) => {
    device(width, height, touch);
    expect(renderHook(() => useIsPhone()).result.current).toBe(phone);
    expect(renderHook(() => useIsMobile()).result.current).toBe(width < 768);
  });
});
