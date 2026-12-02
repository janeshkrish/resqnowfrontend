import React, { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";
import { Geolocation } from "@capacitor/geolocation";
import { APP_NAVIGATE_EVENT } from "@/lib/appNavigation";
import { getTechnicianToken } from "@/lib/api";
import { SUPPORT_PHONE } from "@/lib/support";
import { SplashCanvas } from "./loading/SplashCanvas";
import { SPLASH, SPLASH_READY } from "./loading/splashMark";
import { useOnline } from "./loading/useOnline";
import "./loading/loading.css";

const SHOWN_KEY = "resqnow_splash_shown";
const FADE_MS = 150;
/** With animations turned off, the finished logo is held only long enough to be seen. */
const STILL_MS = 600;
/** A phone that never gets round to drawing it goes straight to the app. */
const GIVE_UP_MS = 3000;

type Phase = "playing" | "leaving" | "offline" | "done";

const isInstalled = () =>
  Capacitor.isNativePlatform() ||
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** The website never plays it, and coming back to the app after signing in does not play it twice. */
const shouldPlay = () => {
  if (!isInstalled()) return false;
  try {
    return sessionStorage.getItem(SHOWN_KEY) !== "1";
  } catch {
    return true;
  }
};

const markShown = () => {
  if (!isInstalled()) return;
  try {
    sessionStorage.setItem(SHOWN_KEY, "1");
  } catch {
    // Storage is blocked: the opening simply plays again next time.
  }
};

/** Technicians and admins keep working without internet; only customers are offered a call instead. */
const offersCallWhenOffline = () => {
  if (/^\/(technician|admin)(\/|$)/.test(window.location.pathname)) return false;
  try {
    return !getTechnicianToken();
  } catch {
    return true;
  }
};

let askedForLocation = false;
/** Asked once the opening is over, so the question never holds it up. */
const askForLocation = () => {
  if (askedForLocation || !Capacitor.isNativePlatform()) return;
  askedForLocation = true;
  void Geolocation.requestPermissions().catch((error) => console.warn("Location permission request failed:", error));
};

const hideLaunchPicture = () => {
  if (!Capacitor.isNativePlatform()) return;
  void SplashScreen.hide().catch((error) => console.warn("Launch picture did not hide:", error));
};

const SplashWrapper = ({ children }: { children: React.ReactNode }) => {
  const [phase, setPhase] = useState<Phase>(() => (shouldPlay() ? "playing" : "done"));
  const [still] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [native] = useState(() => Capacitor.isNativePlatform());
  const [started, setStarted] = useState(false);
  const [stillOffline, setStillOffline] = useState(false);
  const online = useOnline();
  const callRef = useRef<HTMLAnchorElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phase !== "playing") return;
    const end = () => setPhase(navigator.onLine === false && offersCallWhenOffline() ? "offline" : "leaving");
    // A timer ends it, not the drawing: a slow or hidden screen is never left covered.
    const length = still ? STILL_MS : (SPLASH.cut - (native ? SPLASH_READY : 0)) * 1000;
    const timer = window.setTimeout(end, started ? length : GIVE_UP_MS);
    // A tapped job alert or link is more urgent than the opening.
    const skip = () => setPhase("done");
    window.addEventListener(APP_NAVIGATE_EVENT, skip);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(APP_NAVIGATE_EVENT, skip);
    };
  }, [phase, started, still, native]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const timer = window.setTimeout(() => setPhase("done"), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "offline") return;
    if (online) {
      setPhase("leaving");
      return;
    }
    // Nothing behind the message can be reached until there is internet again.
    const content = contentRef.current;
    content?.setAttribute("inert", "");
    callRef.current?.focus();
    return () => content?.removeAttribute("inert");
  }, [phase, online]);

  useEffect(() => {
    if (phase !== "done") return;
    hideLaunchPicture();
    markShown();
    askForLocation();
  }, [phase]);

  const covered = phase !== "done";
  return (
    <>
      {covered ? (
        <div className={`rq-splash${phase === "leaving" ? " is-leaving" : ""}`} data-testid="app-splash" data-phase={phase}>
          <SplashCanvas still={still} continues={native} onFirstFrame={hideLaunchPicture} onStart={() => setStarted(true)} />
          {phase === "offline" ? (
            <section className="rq-late" role="dialog" aria-modal="true" aria-labelledby="rq-offline-title" data-testid="app-offline">
              <h2 id="rq-offline-title">No internet</h2>
              <p role="status">{stillOffline ? "Still no internet. You can call us and we will send help." : "You can still call us and we will send help."}</p>
              <div className="rq-late-acts">
                <a ref={callRef} className="rq-late-btn" href={`tel:${SUPPORT_PHONE}`}>Call ResQNow</a>
                <button type="button" className="rq-late-btn is-line" onClick={() => (navigator.onLine === false ? setStillOffline(true) : setPhase("leaving"))}>Try again</button>
              </div>
            </section>
          ) : null}
        </div>
      ) : null}
      {/* The page waits underneath without scrolling, so nothing jumps when the opening leaves. */}
      <div ref={contentRef} className={covered ? "h-screen w-screen overflow-hidden" : ""}>
        {children}
      </div>
    </>
  );
};

export default SplashWrapper;
