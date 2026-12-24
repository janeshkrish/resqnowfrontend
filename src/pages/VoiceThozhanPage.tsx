import { Fragment, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";
import MaterialSymbol from "@/components/home/MaterialSymbol";
import LearnNotice from "@/components/voice/LearnNotice";
import { asksFirst } from "@/lib/voice/learning";
import Thozhan from "@/components/voice/Thozhan";
import type { Moment, Point } from "@/components/voice/thozhanMotion";
import { SERVICE_SPECS, serviceSpecFor, type ServiceKey } from "@/config/requestQuestions";
import { useThozhanMotion } from "@/hooks/useThozhanMotion";
import { ThozhanVisitContext } from "@/hooks/useThozhanVisit";
import { useVoiceThozhan, type Turn } from "@/hooks/useVoiceThozhan";
import { GARAGE_QUERY_KEY, listVehicles } from "@/lib/garage";
import { hasAnswer, shownQuestions } from "@/lib/requestForm";
import { displayName, hasVehicle } from "@/lib/vehicleChoice";
import { vehicleClassInfo, type VehicleFamily } from "@/lib/vehicleClasses";
import { cn } from "@/lib/utils";
import { useLearning, useVoiceStatus } from "@/hooks/useVoiceEnabled";
import type { VoiceStatus } from "@/lib/voice/api";
import { wakeEnabledForStatus } from "@/lib/voice/availability";
import { answerChips, contextOf, FAMILIES, FAMILY_TITLES, isMulti, questionOf, repliesFor, type Reply, type Via, type VoiceDraft } from "@/lib/voice/engine";
import { LINES, NOD, UI } from "@/lib/voice/lexicon";
import { segments, vehicleArt } from "@/lib/voice/talk";

/** Inside the Android app the microphone is allowed in phone Settings, not the browser. */
const inApp = Capacitor.isNativePlatform();

const SAMPLES = [
  { text: "Ennoda bike puncture aayiduchu", tag: "Tanglish" },
  { text: "En Splendor-la petrol theernduchu", tag: "Tanglish" },
  { text: "My car won't start, I think the battery is dead", tag: "English" },
  { text: "Vandi kuzhila maattikichu", tag: "Tanglish" },
];
const LANG_NAMES = { en: "English", tg: "Tanglish", ta: "தமிழ்" } as const;

type Token = { label: string; value: string; sub: string; art: string | null; icon: string; filled: boolean; done: boolean; active: boolean };

/** The four parts of the request form, as they fill: problem, vehicle, the service's questions, location. */
function tokensFor(draft: VoiceDraft, stepKind: string | undefined, stepId: string | undefined, placeTitle: string | null): Token[] {
  const spec = draft.service ? serviceSpecFor(draft.service) : null;
  const questions = spec ? shownQuestions(spec, draft.answers, contextOf(draft)) : [];
  const answered = questions.filter((q) => hasAnswer(draft.answers, q.id));
  const required = questions.filter((q) => !q.optional);
  const chips = answerChips(draft);
  const vehicleKinds = ["family", "garage", "brand", "model", "name", "class"];
  const classLabel = vehicleClassInfo(draft.vehicle.vehicleSubtype)?.label;
  const quote = (key: string) => draft.sources[key]?.quote;
  return [
    { label: "Problem", value: spec?.title ?? "Problem", sub: spec ? (quote("service") ? `“${quote("service")}”` : "you chose") : stepKind === "service" ? "asking…" : "what happened",
      art: spec?.art ?? null, icon: "build", filled: Boolean(spec), done: Boolean(spec), active: stepKind === "service" },
    { label: "Vehicle", value: hasVehicle(draft.vehicle) ? displayName(draft.vehicle) : draft.family ? FAMILY_TITLES[draft.family] : "Vehicle",
      sub: vehicleKinds.includes(stepKind ?? "") ? "asking…" : classLabel || (draft.family ? "which one?" : "bike, car…"),
      art: draft.family ? vehicleArt(draft.family) : null, icon: "two_wheeler", filled: Boolean(draft.family),
      done: Boolean(draft.family && (draft.service === "sos" || (hasVehicle(draft.vehicle) && draft.vehicle.vehicleSubtype))), active: vehicleKinds.includes(stepKind ?? "") },
    { label: "Details", value: chips.length ? chips.join(" · ") : "Details", sub: stepKind === "question" ? "asking…" : spec ? `${answered.length} of ${questions.length} answered` : "form questions",
      art: null, icon: "tune", filled: answered.length > 0, done: Boolean(spec) && required.every((q) => hasAnswer(draft.answers, q.id)) && (questions.length === 0 || answered.length > 0), active: stepKind === "question" && Boolean(stepId) },
    { label: "Location", value: placeTitle ?? "Location", sub: stepKind === "location" ? "checking…" : stepKind === "drop" ? "drop point?" : stepKind === "landmark" ? "landmark?" : placeTitle ? "pin on the map" : "where you are",
      art: null, icon: "location_on", filled: Boolean(placeTitle), done: draft.located, active: ["location", "drop", "landmark"].includes(stepKind ?? "") },
  ];
}

/** What the customer said, tapped or typed; `live` while they are still saying it. One bubble from first word to last. */
function Yours({ text, keys, via, old = false }: { text: string; keys: string[]; via: Via | "live"; old?: boolean }) {
  const [icon, label] = via === "live" ? ["mic", "You · listening"] : via === "typed" ? ["keyboard", "You typed"] : via === "tap" ? ["touch_app", "You tapped"] : ["graphic_eq", "You said"];
  return (
    <div className={cn("vt-you", old && "is-old", via === "tap" && "is-tap", via === "live" && "is-live")}>
      <small><MaterialSymbol name={icon} />{label}</small>
      <p>{text.split(/\s+/).map((word, i) => {
        const clean = word.toLowerCase().replace(/[^\w஀-௿'-]/g, "");
        const key = keys.some((k) => k && clean.length > 2 && (k.includes(clean) || clean.includes(k)));
        return <Fragment key={i}>{i ? " " : null}<span className={cn("uw", key && "is-key")}>{word}</span></Fragment>;
      })}{via === "live" ? <span className="vt-caret" /> : null}</p>
    </div>
  );
}

export default function VoiceThozhanPage() {
  const navigate = useNavigate();
  const status = useVoiceStatus();
  const { from, leaving } = useContext(ThozhanVisitContext);
  /** "Start again" begins a new conversation on the same screen. */
  const [run, setRun] = useState(0);

  if (status.data && !status.data.enabled) return <Navigate to="/" replace />;
  if (!status.data) return (
    <div className={cn("vt", leaving && "is-leaving")}><div className="vt-ground" /><div className="vt-frame">
      <p role="status">{status.isError || status.isPaused ? "Voice settings are unavailable. Try again or use the request form." : "Checking voice availability…"}</p>
      <button type="button" className="vt-chip" onClick={() => void status.refetch()} disabled={status.isFetching}>Retry</button>
      <button type="button" className="vt-chip" onClick={() => navigate("/")}>Go to services</button>
    </div></div>
  );
  return <Conversation key={run} voice={status.data} calledFrom={run ? null : from} leaving={leaving} onRestart={() => setRun((n) => n + 1)} />;
}

function Conversation({ voice, calledFrom, leaving, onRestart }: { voice: VoiceStatus; calledFrom: Point | null; leaving: boolean; onRestart: () => void }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const garageQuery = useQuery({ queryKey: GARAGE_QUERY_KEY, queryFn: listVehicles, staleTime: 60_000 });
  const preset = useMemo(() => {
    const service = params.get("service");
    const family = params.get("family");
    return {
      service: service && service in SERVICE_SPECS ? (service as ServiceKey) : null,
      family: family && (FAMILIES as string[]).includes(family) ? (family as VehicleFamily) : null,
    };
  }, [params]);
  const learning = useLearning(true);
  const learn = learning.data;
  // On the website: on by default, but nothing is saved until the notice has been on the screen. In the app: only after a
  // yes (learn.on stays false until then). A no counts from the tap itself.
  const [noticeSeen, setNoticeSeen] = useState(false);
  const [refused, setRefused] = useState(false);
  const vt = useVoiceThozhan({
    learning: learn?.on === true && !refused && (learn.chosen || noticeSeen),
    garage: garageQuery.data ?? [],
    naturalVoice: Boolean(voice.voice),
    preset,
    onHandoff: (path) => navigate(path, { replace: true }),
  });
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const stopCapture = vt.stopCapture;

  const woke = params.get("wake") === "1";
  const wakeAllowed = wakeEnabledForStatus(voice);
  const startListening = useRef(vt.startHandsFree);
  startListening.current = vt.startHandsFree;
  useEffect(() => {
    if (!woke || !wakeAllowed) return;
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) startListening.current(); });
    return () => { cancelled = true; };
  }, [woke, wakeAllowed]);
  useEffect(() => {
    if (voice.recognition === false || (woke && !wakeAllowed)) stopCapture();
  }, [voice.recognition, wakeAllowed, stopCapture, woke]);
  useEffect(() => {
    if (vt.reviewText) { setTyped(vt.reviewText); setTyping(true); }
  }, [vt.reviewText]);

  const leave = vt.leave;
  useEffect(() => { if (leaving) leave(); }, [leaving, leave]);

  const { draft, turns, phase, step, lang, langPref, picks, place } = vt;
  const listening = vt.status === "listening";
  const thinking = vt.status === "thinking";
  const talking = vt.status === "talking";
  const opening = vt.status === "starting";
  // The conversation begins with the first word heard, not once the sentence is over.
  const speaking = listening && Boolean(vt.live);
  const hello = phase === "hello" && !speaking;

  // Someone is hurt, or it's an emergency: he stays concerned, whatever is tapped.
  const serious = draft.service === "sos" || turns.some((turn) => turn.who === "thozhan" && turn.call);
  const moment: Moment = leaving ? "away" : phase === "handing" ? "send" : speaking ? "say" : listening || opening ? "open" : thinking ? "think" : talking ? "tell" : "rest";
  const [from] = useState(calledFrom);
  const { root, light, pop, stage, nudge, ringFrom } = useThozhanMotion({ from, moment, small: !hello });
  const { opened } = useContext(ThozhanVisitContext);
  useEffect(() => { if (stage === "open") opened(); }, [stage, opened]);
  const [glad, setGlad] = useState(false);
  const gladTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(gladTimer.current), []);
  const smile = useCallback(() => {
    nudge();
    setGlad(true);
    clearTimeout(gladTimer.current);
    gladTimer.current = setTimeout(() => setGlad(false), 850);
  }, [nudge]);
  useEffect(() => { if (vt.nod) nudge(); }, [vt.nod, nudge]);
  const felt = stage === "wake" ? "asleep" : stage === "greet" || glad ? "happy" : listening || opening ? "listen" : thinking ? "think" : vt.mood;
  const mood = serious && felt === "happy" ? "concern" : felt;

  // The hello leaves in place while the conversation comes in under it, so nothing jumps.
  const helloBox = useRef<HTMLDivElement>(null);
  const helloWas = useRef({ top: 0, height: 0 });
  const [helloGone, setHelloGone] = useState(!hello);
  useLayoutEffect(() => { if (hello && helloBox.current) helloWas.current = { top: helloBox.current.offsetTop, height: helloBox.current.offsetHeight }; });
  useEffect(() => {
    if (hello) { setHelloGone(false); return; }
    const timer = setTimeout(() => setHelloGone(true), 280);
    return () => clearTimeout(timer);
  }, [hello]);

  const replies = step && phase === "convo" && !listening && !thinking && !vt.busy ? repliesFor(step, draft, garageQuery.data ?? [], UI, lang) : [];
  const multi = step ? isMulti(step, draft) : false;
  const optionalMulti = multi && step?.kind === "question" && Boolean(questionOf(draft.service, step.id)?.optional);
  const known = tokensFor(draft, step?.kind, step?.kind === "question" ? step.id : undefined, place?.title ?? null);
  // A tile fills the moment its word is heard; it is ticked once Thozhan has the whole sentence.
  const tokens = vt.glimpse ? tokensFor(vt.glimpse.draft, step?.kind, step?.kind === "question" ? step.id : undefined, place?.title ?? null).map((token, i) => ({ ...token, done: token.done && known[i].done })) : known;
  const doneCount = tokens.filter((t) => t.done).length;
  const showTyping = typing || voice.recognition === false || vt.trouble === "blocked" || vt.trouble === "nomic" || vt.trouble === "unsupported" || vt.trouble === "offline";
  const lastThozhan = turns.reduce((last, t, i) => (t.who === "thozhan" ? i : last), -1);
  const lastLength = lastThozhan >= 0 ? segments((turns[lastThozhan] as Extract<Turn, { who: "thozhan" }>).line, lang).length : 0;
  const after = lastLength * 0.075 + 0.35;

  let caption = "Tap the mic and say what happened · or type";
  if (phase === "handing") caption = "Opening your request…";
  // Blocked, no microphone and unsupported open the typing box, so these say "type here".
  else if (vt.trouble === "blocked") caption = inApp ? "Allow the microphone for ResQNow in phone Settings, or type here." : "Microphone blocked. Tap the lock by the web address to allow it, or type here.";
  else if (vt.trouble === "nomic") caption = "No microphone found. Type here instead.";
  else if (vt.trouble === "offline") caption = "Listening needs the internet. Check your connection, or type instead.";
  else if (vt.trouble === "unsupported") caption = inApp ? "This phone can’t listen right now. Type here instead." : "This browser can’t listen. Use Chrome or the ResQNow app, or type here.";
  else if (vt.reviewText) caption = "Check what I heard. Edit the words and tap Send.";
  else if (vt.trouble === "unheard") caption = "I didn’t catch that. Tap the mic and try again.";
  else if (vt.status === "starting") caption = "Opening microphone…";
  else if (listening) caption = "Listening · tap when you’re done";
  else if (thinking) caption = "ResQNow-Thozhan is thinking…";
  else if (talking) caption = "ResQNow-Thozhan is talking";
  else if (multi) caption = "Tap all that apply, then “That’s all”";
  else if (step && phase === "convo") caption = "Tap an answer, or tap the mic and say it";
  const statusText = phase === "handing" ? "Opening your request" : listening ? "Listening to you" : vt.status === "starting" ? "Opening microphone" : thinking ? "Thinking" : talking ? "Talking" : "Here for you";

  const submitTyped = (event: FormEvent) => {
    event.preventDefault();
    const text = typed.trim();
    if (!text || vt.busy) return;
    setTyped("");
    setTyping(false);
    void vt.handleInput(text, "typed");
  };

  const answer = (reply: Reply) => {
    if (!reply.danger && !multi) smile();
    vt.choose(reply.v, reply.label);
  };
  /** He can always be tapped. When nobody is talking it also starts the microphone; the microphone button stops it. */
  const poke = () => {
    smile();
    if (listening || opening || vt.busy || phase === "handing" || voice.recognition === false) return;
    setTyping(false);
    void vt.toggleMic();
  };
  const ringOnTap = (event: MouseEvent<HTMLDivElement>) => {
    const tapped = (event.target as Element).closest?.("button, a");
    if (tapped && root.current?.contains(tapped)) ringFrom(tapped);
  };

  // Never in an emergency: then nobody should read about anything else, and nothing is saved unless they saw it before.
  const notice = learn?.available && (learn.on || asksFirst()) && !learn.chosen && !serious
    ? <LearnNotice lang={lang} onSeen={() => setNoticeSeen(true)} onRefuse={() => setRefused(true)} /> : null;

  // The customer's bubbles are numbered among themselves: the one being spoken keeps its place when the sentence ends.
  let yours = 0;
  const thread: ReactNode[] = turns.map((turn, index) => {
    const old = index < turns.length - 3;
    if (turn.who === "you") return <Yours key={`you-${yours++}`} text={turn.text} keys={turn.keys} via={turn.via} old={old} />;
    const fresh = index === lastThozhan;
    return (
      <div key={turn.id} style={{ display: "contents" }}>
        <p className={cn("vt-say", old && "is-old")}>
          {segments(turn.line, lang).map((seg, k) => (
            <Fragment key={k}>{k ? " " : null}{seg.chip ? (
              <span className="kwrap"><span className="kc" style={{ animationDelay: fresh ? `${k * 0.075}s` : "0s" }}>
                {seg.art ? <img src={seg.art} alt="" /> : <MaterialSymbol name={seg.icon || "build"} />}{seg.text}
              </span>{seg.after}</span>
            ) : (
              <span className="kw" style={{ animationDelay: fresh ? `${k * 0.075}s` : "0s" }}><span>{seg.text}</span></span>
            )}</Fragment>
          ))}
        </p>
        {turn.call ? <a className="vt-call" href={`tel:${turn.call}`}><MaterialSymbol name="call" />Call {turn.call}</a> : null}
      </div>
    );
  });
  if (speaking) thread.push(<Yours key={`you-${yours}`} text={vt.live} keys={vt.glimpse?.keys ?? []} via="live" />);

  return (
    <div ref={root} className={cn("vt", from && "is-called", stage === "open" ? "is-open" : "is-up", listening && "is-listening", !hello && "is-talking-phase", phase === "handing" && "is-handing", leaving && "is-leaving")} data-testid="voice-thozhan" onClickCapture={ringOnTap}>
      <div className="vt-ground" />
      <div ref={light} className="vt-light" aria-hidden="true" />
      {from && stage !== "open" ? <span className="vt-heard" style={{ left: from[0], top: from[1] }} aria-hidden="true"><MaterialSymbol name="mic" />Hey ResQNow</span> : null}
      <div className="vt-frame">

        <header className="vt-top">
          <div className="vt-bar vt-glass">
            <span className="vt-name">
              <b>ResQNow<span>-Thozhan</span></b>
              <small aria-live="polite" aria-atomic="true" className={cn((listening || thinking || phase === "handing") && "is-live")}><i />{statusText}</small>
            </span>
            <button type="button" className="vt-chip" onClick={vt.cycleLang} aria-label="Change the language ResQNow-Thozhan speaks">
              <MaterialSymbol name="translate" />
              <span>{LANG_NAMES[lang]}{langPref === "auto" ? <small>auto</small> : null}</span>
            </button>
            <button type="button" className="vt-round" onClick={vt.toggleMute} aria-label={vt.muted ? "Let ResQNow-Thozhan speak aloud" : "Mute ResQNow-Thozhan's voice"}>
              <MaterialSymbol name={vt.muted ? "volume_off" : "volume_up"} />
            </button>
            <button type="button" className="vt-round" onClick={() => navigate(-1)} aria-label="Close ResQNow-Thozhan">
              <MaterialSymbol name="close" />
            </button>
          </div>
        </header>

        <div className="vt-charbox">
          <button type="button" className="vt-charbtn" onClick={poke} aria-label={listening || opening ? "ResQNow-Thozhan is listening" : "Talk to ResQNow-Thozhan"}>
            <span ref={pop} className="vt-pop"><Thozhan size={160} mood={mood} talking={talking} burst={vt.burst && !serious} full /></span>
          </button>
          {vt.nod && listening ? <span className="vt-nod" key={vt.nod}>{NOD[vt.nod][lang]}</span> : null}
        </div>

        {hello || !helloGone ? (
          <div ref={helloBox} className={cn("vt-hello", !hello && "is-leaving")} style={hello ? undefined : helloWas.current} aria-hidden={!hello || undefined}>
            <p className="vt-hi">
              {LINES.hello[lang].split(/\s+/).map((word, i) => <Fragment key={i}>{i ? " " : null}<span className={cn(/ResQNow/.test(word) && "is-name")}>{word}</span></Fragment>)}
            </p>
            <p className="vt-hi-sub">{LINES.helloSub[lang]}</p>
            <span className="vt-trust"><MaterialSymbol name="verified_user" />Verified technicians · pay only after the work</span>
            {notice ?? (learn?.available ? (
              <button type="button" className="vt-learn" onClick={() => navigate("/settings?tab=learning")}>Help Thozhan learn: <b>{learn.on ? "on" : "off"}</b></button>
            ) : null)}
            <div className="vt-try">
              <small>Try saying</small>
              {SAMPLES.map((sample) => (
                <button key={sample.text} type="button" onClick={() => void vt.handleInput(sample.text, "typed")}>
                  <MaterialSymbol name="graphic_eq" /><span>{sample.text}</span><em>{sample.tag}</em>
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {hello ? null : (
          <div className="vt-thread" aria-live="polite">
            {notice}
            {thread}
            {thinking ? <div className="vt-typing" aria-label="ResQNow-Thozhan is thinking"><i /><i /><i /></div> : null}
            {step?.kind === "location" && place && !thinking ? (
              <div className="vt-place" style={{ animationDelay: `${after}s` }}>
                <MaterialSymbol name="location_on" />
                <span><b>{place.title}</b><small>{place.subtitle}</small></span>
              </div>
            ) : null}
            {replies.length ? (
              <div className="vt-replies">
                <small style={{ animationDelay: `${after}s` }}>Tap one, or just say it</small>
                <div className="vt-reps">
                  {replies.map((reply, i) => (
                    <button key={reply.v} type="button"
                      className={cn("vt-rep", reply.main && "is-main", reply.art && "has-art", reply.danger && "is-danger", multi && picks.includes(reply.v) && "is-on")}
                      style={{ animationDelay: `${after + 0.1 + i * 0.05}s` }}
                      onClick={() => answer(reply)}>
                      {reply.art ? <img src={reply.art} alt="" /> : null}{reply.label}
                    </button>
                  ))}
                  {multi ? (
                    <button type="button" className="vt-rep is-main" disabled={!picks.length && !optionalMulti}
                      style={{ animationDelay: `${after + 0.1 + replies.length * 0.05}s` }}
                      onClick={() => vt.finishPicks(replies.filter((r) => picks.includes(r.v)).map((r) => r.label), UI.skip[lang])}>
                      {picks.length ? UI.done[lang] : UI.skip[lang]}
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        )}

        {!hello ? (
          <div className="vt-strip vt-glass" aria-label="What ResQNow-Thozhan has so far">
            <span className="vt-strip-bar" style={{ transform: `scaleX(${doneCount / 4})` }} />
            <ul className="vt-toks">
              {tokens.map((token) => (
                <li key={token.label} className={cn("vt-tok", token.filled && "is-filled", token.active && "is-active")}>
                  <span className="vt-tok-pic">
                    {token.art ? <img src={token.art} alt="" /> : <MaterialSymbol name={token.icon} />}
                    {token.done ? <span className="vt-tok-tick"><MaterialSymbol name="check" /></span> : null}
                  </span>
                  <b>{token.value}</b>
                  <small>{token.sub}</small>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="vt-dock">
          {showTyping ? (
            <>
              {vt.trouble ? <p className="vt-cap is-top" role="status">{caption}</p> : null}
              <form className="vt-type vt-glass" onSubmit={submitTyped}>
                <input value={typed} onChange={(event) => setTyped(event.target.value)} placeholder={UI.typeHere[lang]} aria-label="Type to ResQNow-Thozhan" autoFocus />
                <button type="submit" className="vt-send" disabled={vt.busy} aria-label="Send"><MaterialSymbol name="arrow_forward" /></button>
              </form>
            </>
          ) : (
            <>
              <p className="vt-cap">{caption}</p>
              <nav className="vt-nav vt-glass" aria-label="Talk to ResQNow-Thozhan">
                <button type="button" className="vt-side" onClick={() => { vt.stopCapture(); setTyping(true); }} aria-label="Type instead"><MaterialSymbol name="keyboard" /><span>Type</span></button>
                <button type="button" className={cn("vt-mic", listening && "is-live")} onClick={() => void vt.toggleMic()} disabled={phase === "handing" || vt.busy}
                  aria-label={listening ? "Stop listening" : "Talk to ResQNow-Thozhan"}>
                  {listening ? <span className="vt-stop" /> : <MaterialSymbol name="mic" />}
                </button>
                <button type="button" className="vt-side" onClick={onRestart} aria-label="Start again"><MaterialSymbol name="replay" /><span>Start again</span></button>
              </nav>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
