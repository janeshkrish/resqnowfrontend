import { useEffect, useRef, useState, type FocusEvent } from "react";

/** While typing on a phone, extra lines step aside so the button stays above the keyboard. */
export function useTypingFocus() {
  const [typing, setTyping] = useState(false);
  const settle = useRef<number>();
  useEffect(() => () => window.clearTimeout(settle.current), []);
  return {
    typing,
    onFocus: (event: FocusEvent) => {
      window.clearTimeout(settle.current);
      if (event.target instanceof HTMLInputElement) setTyping(true);
    },
    onBlur: (event: FocusEvent<HTMLFormElement>) => {
      if (event.currentTarget.contains(event.relatedTarget)) return;
      window.clearTimeout(settle.current);
      // A tap on a button must land before anything moves.
      settle.current = window.setTimeout(() => setTyping(false), 250);
    },
  };
}
