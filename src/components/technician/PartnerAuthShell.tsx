import { useState, type ReactNode } from "react";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { TechLanguageSheet } from "@/components/technician/app/TechUi";
import { useTechText } from "@/lib/technicianLanguage";
import { TECH_LANGUAGES } from "@/lib/technicianText";
import { cn } from "@/lib/utils";

/**
 * The frame of the technician's password screens. On a phone it is a plain white page with a back
 * arrow and the language; on a computer the partner picture stays on the left, as on the login page.
 */
export function PartnerAuthShell({ testId, className, onBack, typing = false, children }: {
  testId: string;
  className?: string;
  onBack?: () => void;
  typing?: boolean;
  children: ReactNode;
}) {
  const { lang, t } = useTechText();
  const [choosingLanguage, setChoosingLanguage] = useState(false);
  return (
    <div className={cn("lg is-partner is-plain", typing && "is-typing", className)} lang={lang} data-testid={testId}>
      <div className="lg-art" aria-hidden="true">
        <div className="lg-art-in">
          <div className="lgp-top">
            <span className="lg-logo"><img src="/images/resqnow-wordmark.png" alt="" draggable={false} /></span>
          </div>
          <p className="lgp-tag">{t("login.tag")}</p>
          <img className="lg-pic" src="/images/login/technician.webp" width={1170} height={975} alt="" draggable={false} />
        </div>
      </div>
      <main className="lg-panel">
        <div className="lg-panel-in">
          <div className="lgp-bar">
            {onBack ? (
              <button type="button" className="lgp-back" aria-label={t("common.back")} onClick={onBack}>
                <MaterialSymbol name="arrow_back" />
              </button>
            ) : <span />}
            <button type="button" className="lgp-chip" aria-label={t("lang.change")} onClick={() => setChoosingLanguage(true)}>
              <MaterialSymbol name="translate" />
              {TECH_LANGUAGES.find((language) => language.code === lang)?.name}
            </button>
          </div>
          {children}
        </div>
      </main>
      <TechLanguageSheet open={choosingLanguage} onClose={() => setChoosingLanguage(false)} />
    </div>
  );
}
