import * as React from "react"

const MOBILE_BREAKPOINT = 768

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return window.innerWidth < MOBILE_BREAKPOINT;
    }
    return false;
  });

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    };
    mql.addEventListener("change", onChange);
    setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return isMobile;
}

/** A phone's shorter side, however it is held, is less than this. */
const PHONE_SIDE = 600

/** A phone held sideways is wide, but it is still a phone. */
const isPhoneSideways = () =>
  Math.min(window.screen.width, window.screen.height) < PHONE_SIDE && Boolean(window.matchMedia?.("(pointer: coarse)").matches)

/** The app or the company website: a phone keeps the app however it is held, so turning it never leaves a half-made request. */
export function useIsPhone() {
  return useIsMobile() || isPhoneSideways()
}
