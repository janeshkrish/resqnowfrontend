import { Link } from "react-router-dom";
import MaterialSymbol from "@/components/home/MaterialSymbol";
import { Button } from "@/components/ui/button";

const TEXT = {
  not_found: {
    icon: "search_off",
    title: "Request not found",
    body: "This link does not open a request of yours. It may be wrong, or the request belongs to another account.",
  },
  failed: {
    icon: "cloud_off",
    title: "We could not open this request",
    body: "Check your connection and try again. Your request is safe.",
  },
};

/** The tracking page when there is no request to show: a wrong link, or no answer from the server. */
export function RequestUnavailable({ reason, onRetry }: { reason: "not_found" | "failed"; onRetry: () => void }) {
  const text = TEXT[reason];
  return (
    <main className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 bg-background px-6 py-16 text-center text-foreground" role={reason === "failed" ? "alert" : undefined}>
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted text-muted-foreground" aria-hidden="true">
        <MaterialSymbol name={text.icon} className="text-[32px]" />
      </span>
      <h1 className="text-2xl font-extrabold">{text.title}</h1>
      <p className="max-w-sm text-muted-foreground">{text.body}</p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
        {reason === "failed" ? <Button onClick={onRetry}>Try again</Button> : null}
        <Button asChild variant={reason === "failed" ? "outline" : "default"}><Link to="/">Go to home</Link></Button>
        <Button asChild variant="outline"><Link to="/my-requests">My requests</Link></Button>
      </div>
    </main>
  );
}
