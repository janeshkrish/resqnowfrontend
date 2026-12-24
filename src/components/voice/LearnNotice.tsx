import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { LEARNING_KEY, asksFirst, chooseLearning } from "@/lib/voice/learning";
import { UI, type Lang } from "@/lib/voice/lexicon";

/** Long enough on the screen to have been noticed. */
const NOTICED_MS = 1200;

/**
 * "Thozhan learns from your words": shown until the customer taps one of its buttons. Learning is on by default, so
 * nothing is saved before this has been on their screen (onSeen). In the app it is a question instead, and only a tap on
 * yes counts. It never covers anything or holds the talk up.
 */
export default function LearnNotice({ lang, onSeen, onRefuse }: { lang: Lang; onSeen: () => void; onRefuse: () => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const card = useRef<HTMLElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [title, say, no, yes] = asksFirst()
    ? [UI.learnAskTitle, UI.learnAskSay, UI.learnNo, UI.learnYes]
    : [UI.learnTitle, UI.learnSay, UI.learnOff, UI.learnOk];
  const seen = useRef(onSeen);
  seen.current = onSeen;

  useEffect(() => {
    if (!card.current || typeof IntersectionObserver === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watch = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (entry.isIntersecting) timer = setTimeout(() => seen.current(), NOTICED_MS);
    }, { threshold: 0.9 });
    watch.observe(card.current);
    return () => { clearTimeout(timer); watch.disconnect(); };
  }, []);

  const choose = async (on: boolean) => {
    if (!on) onRefuse(); // From this moment nothing is shared, even if the server can't be reached.
    setBusy(true);
    setFailed(false);
    try { queryClient.setQueryData([...LEARNING_KEY, user?.id], await chooseLearning(on)); }
    catch { setFailed(true); setBusy(false); }
  };

  return (
    <aside ref={card} className="vt-notice" aria-label={title[lang]}>
      <b>{title[lang]}</b>
      <p>{say[lang]} <button type="button" className="vt-notice-more" onClick={() => navigate("/settings?tab=learning")}>{UI.learnMore[lang]}</button></p>
      {failed ? <p role="alert">{UI.learnFailed[lang]}</p> : null}
      <div>
        <button type="button" disabled={busy} onClick={() => void choose(false)}>{no[lang]}</button>
        <button type="button" className="is-main" disabled={busy} onClick={() => void choose(true)}>{yes[lang]}</button>
      </div>
    </aside>
  );
}
