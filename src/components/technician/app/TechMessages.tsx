import { useEffect, useRef, useState } from "react";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { TechBack } from "@/components/technician/app/TechUi";
import { techDayLabel, techTime, useTechText } from "@/lib/technicianLanguage";
import { cn } from "@/lib/utils";

export type TechMessage = {
  id: string | number;
  type?: string | null;
  title?: string | null;
  message?: string | null;
  is_read?: boolean | null;
  created_at?: string | null;
  /** A job offer that is still open: the request it is for. */
  request_id?: string | null;
};

const LOOK: Record<string, { icon: string; tone: string }> = {
  success: { icon: "check", tone: "is-green" },
  warning: { icon: "warning", tone: "is-amber" },
  info: { icon: "info", tone: "is-blue" },
  job_offer: { icon: "notifications_active", tone: "is-green" },
};

type Props = {
  messages: TechMessage[];
  onBack: () => void;
  /** The messages on this page are read now. Offers are not among them: they go away by themselves. */
  onSeen: (ids: string[]) => void;
  onOpenOffer: (requestId: string) => void;
};

/** What ResQNow has told the technician: new ones first, then the ones already seen. */
export default function TechMessages({ messages, onBack, onSeen, onOpenOffer }: Props) {
  const { lang, t } = useTechText();
  // Opening this page reads the messages (T-20). They stay under "New" until the technician leaves it.
  const [justRead, setJustRead] = useState<string[]>([]);
  const told = useRef(new Set<string>());
  const unread = messages.filter((message) => !message.is_read && message.type !== "job_offer").map((message) => String(message.id)).join(" ");
  useEffect(() => {
    const ids = unread.split(" ").filter((id) => id && !told.current.has(id));
    if (!ids.length) return;
    ids.forEach((id) => told.current.add(id));
    setJustRead((before) => [...new Set([...before, ...ids])]);
    onSeen(ids);
  }, [unread, onSeen]);
  const isFresh = (message: TechMessage) => !message.is_read || justRead.includes(String(message.id));
  const fresh = messages.filter(isFresh);
  const seen = messages.filter((message) => !isFresh(message));

  const group = (label: string, rows: TechMessage[]) =>
    rows.length === 0 ? null : (
      <>
        <p className="tp-day">{label}</p>
        <div className="tp-list">
          {rows.map((message) => {
            const look = LOOK[String(message.type || "")] ?? { icon: "notifications", tone: "" };
            const when = [techDayLabel(lang, message.created_at), techTime(lang, message.created_at)].filter(Boolean).join(" · ");
            const inner = (
              <>
                <span className={cn("tp-ic", look.tone)} aria-hidden="true"><MaterialSymbol name={look.icon} /></span>
                <span className="tp-text">
                  <b>{message.title}</b>
                  {message.message ? <span className="is-wrap">{message.message}</span> : null}
                  {when ? <span>{when}</span> : null}
                </span>
              </>
            );
            return message.type === "job_offer" && message.request_id
              ? <button key={message.id} type="button" className="tp-row is-tall tp-press" onClick={() => onOpenOffer(String(message.request_id))}>{inner}<MaterialSymbol name="chevron_right" className="tp-chev" /></button>
              : <div key={message.id} className="tp-row is-tall">{inner}</div>;
          })}
        </div>
      </>
    );

  return (
    <div id="dashboard-notifications" data-testid="technician-messages">
      <TechBack onClick={onBack} />
      <h1 className="tp-h1 tp-pj">{t("messages.title")}</h1>
      {messages.length === 0 ? (
        <div className="tp-list" style={{ marginTop: 14 }}><p className="tp-empty">{t("messages.none")}</p></div>
      ) : (
        <>
          {group(t("messages.new"), fresh)}
          {group(t("messages.before"), seen)}
        </>
      )}
    </div>
  );
}
