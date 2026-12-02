import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./loading.css";

/** The app's one sign of waiting. `inline` is the short one that sits where an icon would. */
export function LoadingLine({ inline = false, className }: { inline?: boolean; className?: string }) {
  return <span className={cn("rq-line", inline && "is-inline", className)} aria-hidden="true" />;
}

/** A button's words while it works: they stay as they are, and the line runs under them. */
export function BusyLabel({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <span className="rq-busy">
      {children}
      {busy ? <LoadingLine /> : null}
    </span>
  );
}
