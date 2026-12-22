import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import MaterialSymbol from "@/components/home/MaterialSymbol";
import { useWakeEnabled } from "@/hooks/useVoiceEnabled";
import type { WakeState } from "@/hooks/useThozhanVisit";
import { listenForWakeWord, listensHere, onWakeWordChange, stopSpotter, wakeWordOn } from "@/lib/voice/wake";
import Thozhan from "./Thozhan";
import { warmThozhan, whenIdle } from "./warmThozhan";
import "./hey.css";

const visibleNow = () => typeof document === "undefined" || document.visibilityState === "visible";

/**
 * "Hey ResQNow" anywhere in the customer's app opens ResQNow-Thozhan, who comes up out of the badge that heard his
 * name. It listens only while the app is on screen, on the customer's pages, once they've turned it on; a small badge
 * shows whenever it is listening, and tapping it leads to the switch.
 */
export default function HeyResQNow() {
  const voiceOn = useWakeEnabled();
  const [on, setOn] = useState(wakeWordOn);
  const [state, setState] = useState<"starting" | "listening" | "blocked" | "unavailable">("starting");
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const badge = useRef<HTMLAnchorElement>(null);
  const [warming, setWarming] = useState(false);
  const active = voiceOn && on && listensHere(pathname);

  useEffect(() => onWakeWordChange((next) => { setOn(next); if (!next) stopSpotter(); }), []);
  useEffect(() => {
    setState("starting");
    if (!active) return;
    let session: AbortController | undefined;
    const pause = () => {
      session?.abort();
      session = undefined;
      setState("starting");
    };
    const syncVisibility = () => {
      if (!visibleNow()) { pause(); return; }
      if (session) return;
      const controller = session = new AbortController();
      const failed = (error: Error) => {
        if (controller.signal.aborted) return;
        setState(error.name === "NotAllowedError" || error.name === "SecurityError" ? "blocked" : "unavailable");
      };
      void listenForWakeWord(() => {
        controller.abort();
        const box = badge.current?.getBoundingClientRect();
        const state: WakeState = { wokeFrom: box ? [box.left + box.width / 2, box.top + box.height / 2] : undefined };
        navigate("/thozhan?wake=1", { state });
      }, {
        signal: controller.signal,
        onListening: () => setState("listening"),
        onError: failed,
      }).catch(failed);
    };
    document.addEventListener("visibilitychange", syncVisibility);
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", syncVisibility);
    syncVisibility();
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", syncVisibility);
      session?.abort();
    };
  }, [active, navigate]);

  // Once it is listening, and the phone is free, everything his arrival needs is made ready: drawn once, too faint to see.
  const listening = active && state === "listening";
  useEffect(() => {
    if (!listening) return;
    let done: ReturnType<typeof setTimeout> | undefined;
    const cancel = whenIdle(() => {
      void warmThozhan();
      setWarming(true);
      done = setTimeout(() => setWarming(false), 800);
    });
    return () => { cancel(); clearTimeout(done); setWarming(false); };
  }, [listening]);

  if (!active || state === "starting") return null;
  if (state === "unavailable") return (
    <div className="hey-status">
      <Link to="/thozhan" className="hey-badge is-blocked" aria-label="Wake listening paused. Open Thozhan">
        <MaterialSymbol name="mic_off" /><span>Wake paused · Open Thozhan</span>
      </Link>
    </div>
  );
  const blocked = state === "blocked";
  return (
    <div className="hey-status">
      <Link ref={badge} to="/settings?tab=voice" className={blocked ? "hey-badge is-blocked" : "hey-badge"} aria-label={blocked ? "Hey ResQNow needs the microphone" : "Listening for Hey ResQNow"}>
        <MaterialSymbol name={blocked ? "mic_off" : "mic"} />
        <span>{blocked ? "Allow mic" : "Hey ResQNow"}</span>
      </Link>
      {blocked && <Link to="/thozhan" className="hey-manual">Open Thozhan</Link>}
      {warming && <span className="hey-warm" aria-hidden="true"><Thozhan size={160} mood="asleep" full /></span>}
    </div>
  );
}
