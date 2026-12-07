// Map pins are HTML strings the map places as they are, so every value is escaped.
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] as string);

type LogoInput = { logo?: string | null; photo?: string | null; initials: string };

function logoHtml({ logo, photo, initials }: LogoInput, className: string) {
  if (logo) return `<span class="${className} rqr-logo--brand"><img src="${escapeHtml(logo)}" alt="" draggable="false"></span>`;
  if (photo) return `<span class="${className} rqr-logo--photo"><img src="${escapeHtml(photo)}" alt="" draggable="false"></span>`;
  return `<span class="${className}">${escapeHtml(initials)}</span>`;
}

/** The chosen pin's name card: its name and one line of what matters, above the pin. */
function nameCardHtml(name: string, detail?: string) {
  const line = detail ? `<span class="rqr-mcard__meta">${escapeHtml(detail)}</span>` : "";
  return `<span class="rqr-mcard" aria-hidden="true"><span class="rqr-mcard__name">${escapeHtml(name)}</span>${line}</span>`;
}

/** A technician: their photo or initials in a pin whose tip marks the spot; the chosen one shows its name card. */
export function technicianPinHtml(input: LogoInput & { name: string; selected: boolean; detail?: string }) {
  const card = input.selected ? nameCardHtml(input.name, input.detail) : "";
  return `<div class="rqr-pin${input.selected ? " is-sel" : ""}" role="img" aria-label="${escapeHtml(input.name)}">${card}${logoHtml(input, "rqr-logo rqr-logo--pin")}</div>`;
}

/** A charger or fuel pump: its brand logo, with power or price when known; the chosen one shows its name card. */
export function placePinHtml(input: LogoInput & { name: string; label: string; selected: boolean; detail?: string; tone?: "fast" | "closed" | "fuel" }) {
  const tone = input.tone ? `is-${input.tone}` : "";
  const classes = ["rqr-ppin", tone, input.selected ? "is-sel" : "", input.label ? "" : "rqr-ppin--icon"].filter(Boolean).join(" ");
  const label = input.label ? `<span class="rqr-ppin__val">${escapeHtml(input.label)}</span>` : "";
  const card = input.selected ? nameCardHtml(input.name, input.detail) : "";
  return `<div class="${classes}" role="img" aria-label="${escapeHtml(input.name)}">${card}${logoHtml(input, "rqr-logo rqr-logo--xs")}${label}</div>`;
}

/** The name card's line for a charger or pump: how far, whether it is open, and the plug for a charger. */
export function placeDetail(view: { km: string; status: { tone: "open" | "closed" | "none" }; connectors?: string[] }) {
  const open = view.status.tone === "open" ? "Open now" : view.status.tone === "closed" ? "Closed now" : null;
  return [view.km === "—" ? null : view.km, open, view.connectors?.[0] ?? null].filter(Boolean).join(" · ");
}

export const technicianPinSize = (selected: boolean) => (selected ? { width: 48, height: 54 } : { width: 40, height: 46 });
export const placePinSize = (label: string, selected: boolean) => (label
  ? { width: Math.round(36 + label.length * (selected ? 7.4 : 6.6)), height: selected ? 34 : 30 }
  : { width: selected ? 34 : 30, height: selected ? 34 : 30 });

/** A trip's destination, or the point where the battery would run out: a round marker with an icon. */
export function tripMarkHtml(kind: "end" | "out", name: string) {
  const icon = kind === "end" ? "flag" : "warning";
  return `<div class="rqr-tmark is-${kind}" role="img" aria-label="${escapeHtml(name)}"><span class="rq-symbol" aria-hidden="true">${icon}</span></div>`;
}
export const tripMarkSize = { width: 34, height: 34 };
