import { useEffect, useState } from "react";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { TechSheet } from "@/components/technician/app/TechUi";
import { techText, useTechText } from "@/lib/technicianLanguage";
import type { ReasonAsk } from "@/lib/technicianJobSteps";
import type { TechTextKey } from "@/lib/technicianText";
import { cn } from "@/lib/utils";

const REASONS: Record<ReasonAsk["kind"], TechTextKey[]> = {
  "hand-over": ["why.vehicle", "why.reach", "why.tools", "why.emergency"],
  "too-far": ["why.moved", "why.pin", "why.gps"],
};
const OTHER = "why.other";

/** Asks why the technician cannot continue, or why they mark an arrival from far away. The office reads the answer in English. */
export default function JobReasonSheet({ ask, busy, onClose, onSend }: { ask: ReasonAsk | null; busy: boolean; onClose: () => void; onSend: (reason: string) => void }) {
  const { t } = useTechText();
  const [picked, setPicked] = useState<TechTextKey | null>(null);
  const [words, setWords] = useState("");
  // A new question starts empty.
  useEffect(() => {
    setPicked(null);
    setWords("");
  }, [ask]);

  const kind = ask?.kind ?? "hand-over";
  const reason = picked === OTHER ? words.trim() : picked ? techText("en", picked) : "";
  return (
    <TechSheet
      over
      open={Boolean(ask)}
      onClose={onClose}
      title={t(kind === "hand-over" ? "why.handOverTitle" : "why.tooFarTitle")}
      sub={kind === "hand-over" ? t("why.handOverSub") : (ask?.kind === "too-far" && ask.note) || undefined}
    >
      <div role="radiogroup" aria-label={t("why.ask")} style={{ marginTop: 6 }}>
        {[...REASONS[kind], OTHER as TechTextKey].map((key) => (
          <button key={key} type="button" role="radio" aria-checked={picked === key} className={cn("tp-pick tp-press", picked === key && "is-on")} onClick={() => setPicked(key)}>
            <span>{t(key)}</span>
            {picked === key ? <MaterialSymbol name="check_circle" /> : null}
          </button>
        ))}
      </div>
      {picked === OTHER ? (
        <label className="tp-field">
          <small>{t("why.words")}</small>
          <span className="tp-input"><textarea rows={2} maxLength={300} value={words} onChange={(event) => setWords(event.target.value)} /></span>
        </label>
      ) : null}
      <button type="button" className={cn("tp-big tp-press", kind === "hand-over" && "is-red")} disabled={!reason || busy} onClick={() => onSend(reason)}>
        {t(busy ? "why.sending" : kind === "hand-over" ? "why.handOver" : "why.markAnyway")}
      </button>
      <button type="button" className="tp-big is-plain tp-press" disabled={busy} onClick={onClose}>
        {t(kind === "hand-over" ? "why.keep" : "why.goCloser")}
      </button>
    </TechSheet>
  );
}
