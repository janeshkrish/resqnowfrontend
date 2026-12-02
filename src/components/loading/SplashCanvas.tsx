import { useLayoutEffect, useRef } from "react";
import { SPLASH, SPLASH_READY, createSplashMark } from "./splashMark";

type Props = {
  /** Only the finished logo, for people who have turned animations off. */
  still: boolean;
  /** The phone's launch picture is already the closed name, so start from that very frame. */
  continues: boolean;
  /** The first frame is drawn: whatever was covering it can go. */
  onFirstFrame: () => void;
  /** The screen has begun to show it. */
  onStart: () => void;
};

export function SplashCanvas({ still, continues, onFirstFrame, onStart }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const firstFrame = useRef(onFirstFrame);
  const started = useRef(onStart);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) {
      firstFrame.current();
      return;
    }
    const from = continues ? SPLASH_READY : 0;
    let mark = createSplashMark(window.innerWidth, window.innerHeight);
    let startedAt: number | null = null;
    let frame = 0;
    const now = () => {
      if (still) return SPLASH.cut;
      return startedAt === null ? from : Math.min(SPLASH.cut, from + (performance.now() - startedAt) / 1000);
    };
    const fit = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(window.innerWidth * ratio);
      canvas.height = Math.round(window.innerHeight * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      mark = createSplashMark(window.innerWidth, window.innerHeight);
      mark.draw(context, now());
    };
    const tick = () => {
      if (startedAt === null) {
        startedAt = performance.now();
        started.current();
      }
      const t = now();
      mark.draw(context, t);
      if (t < SPLASH.cut) frame = requestAnimationFrame(tick);
    };
    fit();
    // Not from an animation frame: Android draws none while its launch picture is still up.
    firstFrame.current();
    window.addEventListener("resize", fit);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", fit);
    };
  }, [still, continues]);

  return <canvas ref={ref} aria-hidden="true" />;
}
