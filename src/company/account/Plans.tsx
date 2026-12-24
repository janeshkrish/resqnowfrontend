import { useSubscribe } from "@/hooks/use-subscribe";
import { formatRupees } from "@/lib/homeApi";

/** "SMART CARE" → "Smart Care", "PAY-AS-YOU-GO" → "Pay as you go". */
const planName = (name: string) => (/-/.test(name) ? name.toLowerCase().replace(/-/g, " ").replace(/^\w/, (letter) => letter.toUpperCase()) : name.toLowerCase().replace(/(^|\s)\w/g, (letter) => letter.toUpperCase()));

/** The plans on sale today, from the server, and the one the customer is on. */
export function Plans() {
  const { user, loading, plansAreLive, plansFailed, askAgain, selectedPlan, setSelectedPlan, isProcessing, subscriptionPlans, handleSubscribe, isOwnPlan } = useSubscribe();
  return (
    <>
      <h1 className="h2">Subscription</h1>
      {plansFailed ? (
        <div className="bx2 emp" role="alert"><h2 className="h3">The plans did not load</h2><p className="p">Check your connection and try again.</p><button type="button" className="btn" onClick={askAgain}>Try again</button></div>
      ) : !plansAreLive ? <div className="bx2 wt3" role="status" aria-label="Loading the plans" /> : (
        <div className="pl3">
          {subscriptionPlans.map((plan) => {
            const name = planName(plan.name);
            const amount = Number(plan.amount || 0);
            const buying = isProcessing && selectedPlan === plan.id;
            return (
              <article key={plan.id} className={`bx2 ${plan.recommended ? "rec" : ""}`} aria-label={name}>
                <h2 className="h3">{name}</h2>
                <p className="p">{plan.description}</p>
                <div className="pz">{formatRupees(amount)}<small>a {String(plan.period || "month").replace(/^per\s+/i, "")}</small></div>
                <ul>
                  {(plan.features ?? []).map((text) => <li key={text}>{text.replace(/\s*:$/, "")}</li>)}
                  {(plan.notIncluded ?? []).map((text) => <li key={text} className="no"><span className="sr">Not included: </span>{text}</li>)}
                </ul>
                {plan.idealFor?.length ? <p className="sm">For {plan.idealFor.join(", ").replace(/, ([^,]*)$/, " and $1").toLowerCase()}</p> : null}
                {plan.footer ? <p className="sm">{plan.footer}</p> : null}
                {isOwnPlan(plan) ? <span className="cur">Your plan today</span>
                  : amount <= 0 || plan.id === "free" ? <span className="cur">Included by default</span>
                  : (
                    <button type="button" className={`btn ${plan.recommended ? "" : "o"}`} disabled={loading || !user || isProcessing} onClick={() => { setSelectedPlan(plan.id); void handleSubscribe(plan); }}>
                      {buying ? "Opening payment…" : `Choose ${name}`}
                    </button>
                  )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
