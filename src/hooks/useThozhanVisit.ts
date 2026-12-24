import { createContext, useCallback, useContext, useEffect, useRef, useState, type ContextType } from "react";
import { UNSAFE_LocationContext as LocationContext, type Location } from "react-router-dom";

/**
 * `from`: the middle of the "Hey ResQNow" badge that heard its name, when that is what opened Thozhan.
 * `leaving`: the customer has gone on to another page, and Thozhan is fading off it.
 * `opened`: Thozhan's page calls it once he has come up and his screen has opened.
 */
export type ThozhanVisit = { from: readonly [number, number] | null; leaving: boolean; opened: () => void };
export const ThozhanVisitContext = createContext<ThozhanVisit>({ from: null, leaving: false, opened: () => {} });

/** What HeyResQNow hands to Thozhan's page through the router. */
export type WakeState = { wokeFrom?: readonly [number, number] };

/**
 * How long the page underneath stays once Thozhan has opened over it, when it goes if he never says so, and how long
 * Thozhan takes to fade off the next one. He comes up more slowly on a slow phone, so no fixed time fits them all.
 */
const OPENS = 750;
const OPENS_BY = 6000;
const LEAVES = 380;

export const isThozhanPath = (path: string) => /^\/thozhan\/?$/.test(path);
const prefersStill = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/** What the router tells the pages about where they are. */
export type Where = ContextType<typeof LocationContext>;

/**
 * Which page to show, and whether Thozhan is over it. The address changes at once either way (so Thozhan starts
 * listening the moment he is called); only the picture of the old page stays a little longer.
 *
 * `page` is the very object the router gave the page underneath, so while it stays it isn't even drawn again.
 */
export function useThozhanVisit(): ThozhanVisit & { page: Where; visit: Location | null } {
  const where = useContext(LocationContext);
  const { location, navigationType } = where;
  const here = isThozhanPath(location.pathname);
  const [settled, setSettled] = useState(where);
  const under = useRef<Where | null>(here ? null : where);
  const visit = useRef<Location | null>(here ? location : null);
  const now = useRef(where);
  now.current = where;
  const [openedOver, setOpenedOver] = useState<Where | null>(null);
  const opened = useCallback(() => setOpenedOver(now.current), []);
  const hasOpened = openedOver === where;

  const wokeFrom = here && navigationType === "PUSH" && !prefersStill() ? (location.state as WakeState | null)?.wokeFrom ?? null : null;
  const opening = Boolean(wokeFrom && settled !== where && under.current);
  const leaving = Boolean(!here && settled !== where && visit.current && !prefersStill());

  useEffect(() => {
    if (here) visit.current = location;
    else under.current = where;
    if (!opening && !leaving) { if (!here) visit.current = null; return; }
    const timer = setTimeout(() => {
      if (!here) visit.current = null;
      setSettled(where);
    }, !opening ? LEAVES : hasOpened ? OPENS : OPENS_BY);
    return () => clearTimeout(timer);
    // One timer for each page the customer goes to: the rest follows from `where`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [where, hasOpened]);

  return { page: opening ? under.current! : where, visit: here ? location : leaving ? visit.current : null, from: wokeFrom, leaving, opened };
}
