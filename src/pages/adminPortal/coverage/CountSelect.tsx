import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { Icon } from "../ui";

// Seven districts have thousands of places: the list shows the first ones, and the search finds the rest.
const SHOWN = 150;
export type CountOption = { value: string; label: string; count: number };

/** A filter whose every choice shows the number it would leave. Long lists can be searched. */
export function CountSelect({ label, all, icon, value, total, options, onChange, bars = true }: {
  label: string; all: string; icon: string; value: string; total: number; options: CountOption[]; onChange: (value: string) => void; bars?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape, true); };
  }, [open]);

  const current = options.find((option) => option.value === value);
  const found = !open ? [] : text.trim() ? options.filter((option) => option.label.toLowerCase().includes(text.trim().toLowerCase())) : options;
  const shown = found.slice(0, SHOWN);
  if (!text.trim() && current && found.length > SHOWN && !shown.includes(current)) shown.unshift(current);
  const max = options.reduce((most, option) => Math.max(most, option.count), 1);
  const pick = (next: string) => {
    setOpen(false);
    setText("");
    button.current?.focus();
    onChange(next);
  };
  const row = (option: CountOption, bar: boolean) => (
    <button key={option.value || "all"} type="button" role="option" aria-selected={option.value === value} className={cn("cv-opt", option.value === value && "is-on", option.count === 0 && "is-zero")} onClick={() => pick(option.value)}>
      <b>{option.label}</b>
      {bar && bars ? <em aria-hidden="true"><i style={{ width: `${(100 * option.count) / max}%` }} /></em> : null}
      <span>{option.count.toLocaleString("en-IN")}</span>
    </button>
  );
  return (
    <div className="cv-drop" ref={box}>
      <button ref={button} type="button" className={cn("ap-filter cv-f", value && "is-set", open && "is-open")} aria-label={`${label}: ${value ? current?.label ?? value : all}`} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} onClick={() => { setOpen(!open); setText(""); }}>
        <Icon name={icon} />
        <span>{value ? current?.label ?? value : all}</span>
        <i>{(value ? current?.count ?? 0 : total).toLocaleString("en-IN")}</i>
        <Icon name="expand_more" />
      </button>
      {open ? (
        <div className="cv-list">
          {options.length > 8 ? (
            <label className="cv-find"><Icon name="search" /><input type="search" autoFocus value={text} placeholder="Find" aria-label={`Find in ${label.toLowerCase()}`} onChange={(event) => setText(event.target.value)} /></label>
          ) : null}
          <div id={listId} className="cv-opts" role="listbox" aria-label={label}>
            {text.trim() ? null : row({ value: "", label: all, count: total }, false)}
            {shown.map((option) => row(option, true))}
            {found.length > shown.length ? <p className="cv-nothing">{(found.length - shown.length).toLocaleString("en-IN")} more: type to find one</p> : null}
            {text.trim() && !shown.length ? <p className="cv-nothing">Nothing called “{text.trim()}”</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
