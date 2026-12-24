import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { LoadMore } from "@/components/LoadMore";
import { useMyRequestList, type Shown } from "@/hooks/use-my-request-list";
import { RATING_WORDS, useRateTechnician } from "@/hooks/use-rate-technician";
import { useRequestNumbers } from "@/hooks/use-request-numbers";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { useRealtimeServiceRequest } from "@/hooks/useRealtimeServiceRequest";
import { askAgainPath, callHref, canRate, serviceState, stageOf, wasCancelled } from "@/lib/activity";
import { firstName } from "@/lib/customerTracking";
import { formatRupees } from "@/lib/homeApi";
import { formatEtaDuration, usableLiveEta } from "@/lib/liveEta";
import { requestClock, requestId, requestTime, type MyRequest } from "@/lib/myRequests";
import { serviceName, serviceOf } from "@/lib/services";
import { Dialog } from "./Dialog";
import { picture } from "../kit";
import { to } from "../paths";

const SHORT_LIST = 5;
const FILTERS: [Shown, string][] = [["all", "All"], ["done", "Completed"], ["cancelled", "Cancelled"]];

/** "14 December", with the year once it is not this year. */
const dayOf = (request: MyRequest) => {
  const time = requestTime(request);
  if (!time) return "";
  const date = new Date(time);
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "long", ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
};
/** What was paid, when the server says. A cancelled request cost nothing. */
const paidFor = (request: MyRequest) => {
  const amount = Number(request.final_price ?? NaN);
  return !wasCancelled(request) && Number.isFinite(amount) && amount > 0 ? formatRupees(amount) : "";
};
const pictureOf = (request: MyRequest) => {
  const service = serviceOf(request.service_type);
  return service ? <img src={picture(`i-${service.id}.webp`)} alt="" /> : <img src={picture("v-tow.webp")} alt="" />;
};
const words = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(", ");

/** The live minutes, from the same place as the tracking page. Nothing is shown while they are not known. */
function Minutes({ id }: { id: string }) {
  const { technician } = useRealtimeServiceRequest(id);
  const eta = usableLiveEta(technician?.liveEta, { requestId: id });
  return eta ? <div className="mn" data-testid="account-minutes">{formatEtaDuration(eta.etaSeconds)}</div> : null;
}

function Now({ request, open }: { request: MyRequest; open: (request: MyRequest) => void }) {
  const stage = stageOf(request);
  const call = callHref(request);
  const clock = requestClock(request);
  const name = serviceName(request.service_type);
  return (
    <article className="bx2" aria-label={`${name}: ${stage.say}`} data-testid="account-active">
      <div className="nw">
        <div className="t">
          {pictureOf(request)}
          <div>
            <b>{stage.say}</b>
            <span className="p">{words(name, request.vehicle_model, clock && `asked at ${clock}`)}</span>
          </div>
        </div>
        {serviceState(request) === "on_the_way" ? <Minutes id={requestId(request)} /> : null}
      </div>
      <ol className="stp4" aria-label={`Step ${stage.now + 1} of 4`}>
        {[stage.firstStep, "On the way", "At vehicle", "Done"].map((step, i) => (
          <li key={step} className={i < stage.now ? "f" : i === stage.now ? "h" : undefined} aria-current={i === stage.now ? "step" : undefined}>{step}</li>
        ))}
      </ol>
      <div className="acts">
        <button type="button" className="btn" onClick={() => open(request)}>{stage.action === "Track live" ? "Follow live" : stage.action}</button>
        {call ? <a className="btn o" href={call}>Call {firstName(request.technician?.name)}</a> : null}
      </div>
    </article>
  );
}

const star = <svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.6 9.4l6.5-.8z" /></svg>;
const Stars = ({ label, lit, pick }: { label: string; lit: number; pick: (stars: number) => void }) => (
  <div className="sts" role="group" aria-label={label}>
    {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className={n <= lit ? "on" : undefined} aria-pressed={n === lit} aria-label={`${n} ${n === 1 ? "star" : "stars"}`} onClick={() => pick(n)}>{star}</button>)}
  </div>
);

function RateDialog({ request, stars, onClose, onRated }: { request: MyRequest; stars: number; onClose: () => void; onRated: () => void }) {
  const name = firstName(request.technician?.name);
  const { rating, setRating, comment, setComment, isSubmitting, handleSubmit } = useRateTechnician({
    isOpen: true, requestId: requestId(request), technicianId: String(request.technician?.id ?? ""), initialRating: stars, onSent: () => { onClose(); onRated(); },
  });
  return (
    <Dialog open onClose={onClose} title={`How was ${name}?`} text={words(serviceName(request.service_type), request.vehicle_model, dayOf(request))}>
      <Stars label="Your rating" lit={rating} pick={setRating} />
      <p className="sm" aria-live="polite">{RATING_WORDS[rating]}</p>
      <textarea aria-label="Anything to add? You can leave this empty" placeholder="Anything to add? You can leave this empty" value={comment} onChange={(event) => setComment(event.target.value)} />
      <div className="acts">
        <button type="button" className="btn" disabled={isSubmitting || rating === 0} onClick={() => void handleSubmit()}>{isSubmitting ? "Sending…" : "Send rating"}</button>
        <button type="button" className="btn o" disabled={isSubmitting} onClick={onClose}>Not now</button>
      </div>
    </Dialog>
  );
}

function Numbers() {
  const { completed, cancelled, inProgress, months, most } = useRequestNumbers({ chart: true }).numbers;
  return (
    <div className="bx2 nb6">
      <dl>
        <div><dt>Completed</dt><dd>{completed}</dd></div>
        <div><dt>In progress</dt><dd>{inProgress}</dd></div>
        <div><dt>Cancelled</dt><dd>{cancelled}</dd></div>
      </dl>
      <div className="br6" role="img" aria-label={`Requests each month: ${months.map((month) => `${month.name} ${month.count}`).join(", ")}`}>
        {months.map((month, i) => (
          <span key={month.name} className={i === months.length - 1 ? "on" : undefined}><b>{month.count}</b><i style={{ height: month.count ? Math.round((month.count / most) * 84) : 3 }} />{month.name}</span>
        ))}
      </div>
    </div>
  );
}

/** Everything the customer has asked for: what is happening now, who is still to be rated, and what came before. */
export function Requests() {
  const [params, setParams] = useSearchParams();
  const { permission, isSupported, requestPermission } = usePushNotifications();
  const [asked, setAsked] = useState(false);
  const [shown, setShown] = useState<Shown>("all");
  const [rating, setRating] = useState<{ request: MyRequest; stars: number } | null>(null);
  const everything = params.get("view") === "all";
  // The short list comes with the first page. More of them, or only one kind, are asked for a page at a time.
  const { recent, requests, isConnected, open, markRated, active, earlier, earlierCounts, toRate, list, picked } = useMyRequestList({ wantsEarlier: everything || shown !== "all", shown });

  if (recent.isPending) return <><h1 className="h2">My requests</h1><div className="bx2 wt3" role="status" aria-label="Loading your requests" /></>;
  if (!requests.length) {
    return (
      <>
        <h1 className="h2">My requests</h1>
        {recent.data ? (
          <div className="bx2 emp">
            <img src={picture("v-car.webp")} alt="" />
            <h2 className="h3">No requests yet</h2>
            <p className="p">When you ask for help, you follow it here, from finding a technician to paying.</p>
            <Link className="btn" to={to.ask}>Get help</Link>
          </div>
        ) : <div className="bx2 emp" role="alert"><h2 className="h3">Your requests did not load</h2><p className="p">Check your connection. We keep trying.</p><button type="button" className="btn o" disabled={recent.isFetching} onClick={() => void recent.refetch()}>Try again</button></div>}
      </>
    );
  }

  // Until its own page is here, what the first page already holds is shown.
  const known = list.data ? picked : earlier.filter((request) => shown === "all" || (shown === "cancelled") === wasCancelled(request));
  const rows = everything ? known : (shown === "all" ? earlier : known).slice(0, SHORT_LIST);
  return (
    <>
      <div className="hdr"><h1 className="h2">My requests</h1>{active.length ? <span className={`lv ${isConnected ? "" : "off"}`} role="status">{isConnected ? "Live" : "Reconnecting…"}</span> : null}</div>
      {isSupported && permission === "default" && !asked ? (
        <div className="bx2 rt5 alr">
          <span>Get an alert on this computer when help arrives</span>
          <span className="rw3">
            <button type="button" className="lnk" onClick={() => void requestPermission().then(() => setAsked(true))}>Turn on</button>
            <button type="button" className="lnk qt" onClick={() => setAsked(true)}>Not now</button>
          </span>
        </div>
      ) : null}
      {active.map((request) => <Now key={requestId(request)} request={request} open={open} />)}
      {active.length ? null : (
        <div className="bx2 rt5"><div><h2 className="h3">Nothing in progress</h2><p className="p">Ask any time, day or night.</p></div><Link className="btn" to={to.ask}>Get help</Link></div>
      )}
      {toRate.map((request) => {
        const name = firstName(request.technician?.name);
        return (
          <div key={requestId(request)} className="bx2 rt5">
            <div><b className="h3">How was {name}?</b><p className="p">{words(serviceName(request.service_type), dayOf(request))}</p></div>
            <Stars label={`Rate ${name}`} lit={0} pick={(stars) => setRating({ request, stars })} />
          </div>
        );
      })}
      {earlierCounts.all ? (
        <div className="bx2">
          <div className="hdr">
            <h2 className="h3">Earlier</h2>
            <div className="pills" role="group" aria-label="Show">
              {FILTERS.map(([id, name]) => <button key={id} type="button" className={shown === id ? "on" : undefined} aria-pressed={shown === id} onClick={() => setShown(id)}>{name}</button>)}
            </div>
          </div>
          {rows.length ? (
            <ul className="hr2">
              {rows.map((request) => {
                const cancelled = wasCancelled(request);
                const again = cancelled ? null : askAgainPath(request);
                const name = serviceName(request.service_type);
                return (
                  <li key={requestId(request)}>
                    {pictureOf(request)}
                    <button type="button" className="opn" onClick={() => open(request)}><b>{name}</b><span className="p">{words(request.vehicle_model, dayOf(request))}</span></button>
                    <span className="n2">{paidFor(request)}</span>
                    <span className="r2">
                      {cancelled ? <span className="sm">Cancelled</span>
                        : canRate(request) ? <button type="button" className="lnk" aria-label={`Rate ${firstName(request.technician?.name)} for ${name}, ${dayOf(request)}`} onClick={() => setRating({ request, stars: 0 })}>Rate</button>
                        : again ? <Link className="lnk" to={again} aria-label={`Ask for ${name} again`}>Ask again</Link> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : list.isFetching || list.isError ? null : <p className="p">Nothing here.</p>}
          {list.isError ? <p className="p" role="alert">The rest did not load. <button type="button" className="lnk" onClick={() => void (list.data ? list.fetchNextPage() : list.refetch())}>Try again</button></p>
            : everything && list.hasNextPage ? <LoadMore className="lnk all" label="Show more" loadingLabel="Loading…" loading={list.isFetchingNextPage} onMore={() => void list.fetchNextPage()} />
              : !everything && earlierCounts[shown] > rows.length ? <button type="button" className="lnk all" onClick={() => setParams({ view: "all" })}>See all {earlierCounts[shown]}</button> : null}
        </div>
      ) : null}
      <h2 className="h3">Your last six months</h2>
      <Numbers />
      {rating?.request.technician ? <RateDialog key={requestId(rating.request)} request={rating.request} stars={rating.stars} onClose={() => setRating(null)} onRated={() => markRated(requestId(rating.request))} /> : null}
    </>
  );
}
