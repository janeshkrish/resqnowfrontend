import { useEffect, useRef } from "react";

import { useLatestCallback } from "@/hooks/useLatestCallback";

type Props = {
  label: string;
  loadingLabel: string;
  loading: boolean;
  /** Off after a failure, so that the list does not ask again and again by itself. */
  auto?: boolean;
  className?: string;
  onMore: () => void;
};

/** The end of a long list: the next page loads when it comes into view, or with a tap. */
export function LoadMore({ label, loadingLabel, loading, auto = true, className, onMore }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const more = useLatestCallback(() => {
    if (!loading) onMore();
  });

  useEffect(() => {
    if (!auto || !button.current || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) more();
    }, { rootMargin: "300px" });
    observer.observe(button.current);
    return () => observer.disconnect();
    // Watched afresh after each page, so that a page too short to fill the screen brings the next one.
  }, [auto, loading, more]);

  return (
    <button ref={button} type="button" className={className} disabled={loading} onClick={more}>
      {loading ? loadingLabel : label}
    </button>
  );
}
