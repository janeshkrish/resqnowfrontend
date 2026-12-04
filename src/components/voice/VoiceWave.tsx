import { cn } from "@/lib/utils";

/** One soft band of the wave, two periods wide so it can slide by half its width forever without a seam. */
function bandPath(phase: number) {
  const width = 800, mid = 50, top: string[] = [], bottom: string[] = [];
  for (let x = 0; x <= width; x += 10) {
    const angle = (x / width) * Math.PI * 4 + phase;
    top.push(`${x},${(mid - 40 * Math.sin(angle)).toFixed(1)}`);
    bottom.push(`${x},${(mid + 22 * Math.sin(angle + 0.9)).toFixed(1)}`);
  }
  return `M${top.join("L")}L${bottom.reverse().join("L")}Z`;
}
const BANDS = [0, 1.7, 3.4].map(bandPath);

/**
 * The two voices as one live wave behind the bottom bar: crimson while the customer talks, navy while
 * ResQNow-Thozhan does, and gone when nobody is talking.
 *
 * The bands are drawn once; the phone's graphics chip only slides and breathes them. (It used to be redrawn on a
 * canvas on every frame, forever, and that loop made the browser redo the whole screen 60 times a second.)
 */
export default function VoiceWave({ who }: { who: "you" | "thozhan" | null }) {
  return (
    <div className={cn("vt-wave", who && `is-${who}`)} aria-hidden="true">
      {BANDS.map((d, i) => (
        <span key={i} className={`vt-band b${i}`}>
          <svg viewBox="0 0 800 100" preserveAspectRatio="none"><path d={d} /></svg>
        </span>
      ))}
    </div>
  );
}
