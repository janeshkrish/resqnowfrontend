import type { ReactNode } from "react";
import * as Radix from "@radix-ui/react-dialog";

type DialogProps = { open: boolean; onClose: () => void; title: string; text?: ReactNode; children: ReactNode };

/** A small window in the middle of the page. Escape, the cross and a click beside it all close it. */
export function Dialog({ open, onClose, title, text, children }: DialogProps) {
  return (
    <Radix.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <Radix.Portal>
        <div className="cz pg-account">
          <Radix.Overlay className="dl0" />
          <Radix.Content className="dl1" aria-describedby={undefined}>
            <Radix.Title className="h3">{title}</Radix.Title>
            {text ? <p className="p">{text}</p> : null}
            {children}
            <Radix.Close className="dlx" aria-label="Close"><svg className="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg></Radix.Close>
          </Radix.Content>
        </div>
      </Radix.Portal>
    </Radix.Root>
  );
}
