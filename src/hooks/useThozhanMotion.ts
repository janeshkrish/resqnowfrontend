import { useCallback, useLayoutEffect, useEffect, useRef, useState } from "react";
import { POPPED, ThozhanMotion, type Moment, type Point } from "@/components/voice/thozhanMotion";

export type Stage = "wake" | "greet" | "open";

/** Runs the light and the character for Thozhan's page. `stage` is how far he has got when he was called by name. */
export function useThozhanMotion({ from, moment, small }: { from: Point | null; moment: Moment; small: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLSpanElement>(null);
  const motion = useRef<ThozhanMotion | null>(null);
  const [stage, setStage] = useState<Stage>(from ? "wake" : "open");

  useLayoutEffect(() => {
    if (!root.current || !light.current || !pop.current) return;
    const running = motion.current = new ThozhanMotion(root.current, light.current, pop.current, { from, onStage: (next) => setStage((now) => (now === "open" ? now : next)) });
    return () => { running.stop(); motion.current = null; };
  }, [from]);
  useLayoutEffect(() => { motion.current?.show(stage === "open" || moment === "away" ? moment : stage, small); }, [stage, moment, small, from]);
  // Whatever happens to the drawing, the screen opens.
  useEffect(() => {
    if (stage === "open") return;
    const timer = setTimeout(() => setStage("open"), POPPED * 1000 + 900);
    return () => clearTimeout(timer);
  }, [stage]);

  const nudge = useCallback(() => motion.current?.nudge(), []);
  const ringFrom = useCallback((element: Element) => motion.current?.ringFrom(element), []);
  return { root, light, pop, stage, nudge, ringFrom };
}
