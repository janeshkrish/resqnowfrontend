import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { POPPED } from "@/components/voice/thozhanMotion";
import { useThozhanMotion } from "./useThozhanMotion";

const called = vi.hoisted(() => ({ onStage: (_stage: "greet" | "open") => {} }));
vi.mock("@/components/voice/thozhanMotion", async (original) => ({
  ...(await original<typeof import("@/components/voice/thozhanMotion")>()),
  ThozhanMotion: class { constructor(_root: unknown, _light: unknown, _pop: unknown, options: typeof called) { called.onStage = options.onStage; } show() {} stop() {} },
}));
afterEach(() => vi.useRealTimers());

const FROM = [10, 10] as const;
function Screen() {
  const { root, light, pop, stage } = useThozhanMotion({ from: FROM, moment: "open", small: false });
  return <div ref={root}><div ref={light} /><span ref={pop} /><p>{stage}</p></div>;
}

it("opens Thozhan's screen even when nothing is drawn, and a late picture does not close it again", () => {
  vi.useFakeTimers();
  render(<Screen />);
  expect(screen.getByText("wake")).toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(POPPED * 1000 + 901); });
  expect(screen.getByText("open")).toBeInTheDocument();
  act(() => called.onStage("greet"));
  expect(screen.getByText("open")).toBeInTheDocument();
});
