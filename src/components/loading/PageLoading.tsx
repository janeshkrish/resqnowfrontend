import { useEffect, useState, type CSSProperties } from "react";
import { SUPPORT_PHONE } from "@/lib/support";
import { LoadingLine } from "./LoadingLine";
import { keepWait, waitBegan } from "./oneWait";
import { shapeForPath, type PageShape } from "./pageShape";
import { useOnline } from "./useOnline";

/** How long a page may take before we say so and offer a way out. */
const LATE_AFTER_MS = 8000;

function Shape({ shape }: { shape: PageShape }) {
  if (shape === "tracking") {
    return (
      <>
        <div className="rq-opening-top"><i /><i /></div>
        <div className="rq-opening-track">
          <div className="rq-opening-shape">
            <i className="is-a" />
            <i className="is-big" />
            <i className="is-b" />
            <div className="rq-opening-steps"><i /><i /><i /><i /></div>
            <div className="rq-opening-who"><i className="is-pic" /><i className="is-name" /><i className="is-call" /></div>
          </div>
        </div>
      </>
    );
  }
  if (shape === "list") {
    return (
      <div className="rq-opening-list">
        <div className="rq-opening-shape">
          <i className="is-title" />
          {[0, 1].map((group) => (
            <div key={group}>
              <i className="is-month" />
              <div className="rq-opening-card">
                {[0, 1, 2].map((row) => (
                  <div className="rq-opening-row" key={row}><i className="is-pic" /><span><i className="is-a" /><i className="is-b" /></span><i className="is-btn" /></div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
}

/** A page on its way: its shape, the line above it and, if it takes too long, plain words and a way out. */
export default function PageLoading({ shape, label = "Loading" }: { shape?: PageShape; label?: string }) {
  const [waited] = useState(() => Date.now() - waitBegan());
  const [late, setLate] = useState(waited >= LATE_AFTER_MS);
  const online = useOnline();
  const kind = shape ?? shapeForPath(window.location.pathname);

  useEffect(keepWait, []);
  useEffect(() => {
    const timer = window.setTimeout(() => setLate(true), Math.max(0, LATE_AFTER_MS - waited));
    return () => window.clearTimeout(timer);
  }, [waited]);

  return (
    <>
      <div className={`rq-opening is-${kind}`} style={{ "--waited": `${waited}ms` } as CSSProperties} role="status" aria-label={label} aria-busy="true" data-testid="page-loading">
        <LoadingLine />
        <div aria-hidden="true"><Shape shape={kind} /></div>
      </div>
      {late ? (
        <section className="rq-late" role="alert" data-testid="page-late">
          <h2>{online ? "Taking longer than usual" : "No internet"}</h2>
          <p>{online ? "Your internet looks slow. We are still trying." : "You can still call us and we will send help."}</p>
          <div className="rq-late-acts">
            <button type="button" className="rq-late-btn" onClick={() => window.location.reload()}>Try again</button>
            <a className="rq-late-btn is-line" href={`tel:${SUPPORT_PHONE}`}>Call ResQNow</a>
          </div>
        </section>
      ) : null}
    </>
  );
}
