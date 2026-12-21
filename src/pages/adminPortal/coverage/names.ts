import type { Prospect, ProspectOutcome, ProspectStage } from "../api/coverageApi";
import type { Tone } from "../ui";
import type { CoverageData, CoverageStatus } from "./types";

const title = (key: string) => key.replace(/[-_]+/g, " ").replace(/^./, (letter) => letter.toUpperCase());
/** "heavy-duty-wrecker" → "Heavy duty wrecker". */
export const truckName = (key: string) => title(key);
export const vehicleName = (key: string) => (key === "ev" ? "EV" : title(key));
export const plural = (n: number, word: string, many = `${word}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? word : many}`;
/** 0 → "12 am", 18 → "6 pm". */
export const hourName = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;
export const round = (n: number) => Math.round(n);
/** A share in whole percent. 100% only when it is all of it, and 0% only when it is none: rounding must not hide the rest. */
export const percent = (value: number, all = true) => (value <= 0 ? "0%" : value > 1 - 1e-9 && all ? "100%" : value < 0.005 ? "<1%" : `${Math.min(99, Math.round(value * 100))}%`);

// Dispatch's reasons for offering someone nothing, the one to put right first.
const REASONS: [RegExp, string][] = [
  [/^service_profile_missing$/, "No services saved"],
  [/^vehicle_profile_missing$/, "No vehicle types saved"],
  [/^tow_truck_profile_missing$/, "No tow truck saved"],
  [/^tow_truck_unavailable$/, "Their tow truck is marked not available"],
  [/^tow_truck_mismatch$/, "Their tow truck does not fit the vehicles they take"],
  [/^vehicle_mismatch$/, "Their vehicle types do not fit their services"],
  [/^ev_/, "Their EV details are not complete"],
];
/** Why someone gets no jobs, in words an admin can act on. */
export const whyNoJobs = (codes: string[]) => REASONS.filter(([test]) => codes.some((code) => test.test(code))).map(([, text]) => text).slice(0, 2).join(" · ") || "None of their services can be booked";

export const providerName = (key: string) => ({ tomtom: "TomTom" } as Record<string, string>)[key] ?? title(key);
/** Why there is no live traffic although it is set up. */
export const trafficProblem = ({ providers, problems }: Pick<CoverageData["traffic"], "providers" | "problems">) => {
  const why = { refused: "refused our key or account", quota: "says we have used up our limit", silent: "is not answering" };
  return problems.length ? `${problems.map((item) => `${providerName(item.provider)} ${why[item.reason]}`).join(", and ")}.` : `Live traffic is set up with ${providers.map(providerName).join(" and ")}, but has not been measured here in the last hour.`;
};

export const STATUS: Record<CoverageStatus, { label: string; tone: Tone; tab: string }> = {
  none: { label: "No technician", tone: "bad", tab: "None" },
  slow: { label: "Too slow", tone: "hot", tab: "Slow" },
  few: { label: "Too few", tone: "warn", tab: "Few" },
  ok: { label: "Enough", tone: "go", tab: "Enough" },
};

export const STAGES: Record<ProspectStage, { label: string; tone: Tone }> = {
  new: { label: "To call", tone: "" }, called: { label: "Called", tone: "warn" }, interested: { label: "Interested", tone: "go" }, sent: { label: "Sign-up sent", tone: "go" },
  joined: { label: "Joined", tone: "ok" }, no: { label: "Not interested", tone: "" }, dnc: { label: "Don’t call", tone: "bad" },
};
export const OUTCOMES: Record<string, string> = {
  added: "Added", no_answer: "No answer", call_back: "Asked to call back", interested: "Interested", link_sent: "Sign-up link sent", not_interested: "Not interested", do_not_call: "Asked us not to call again", note: "Note", joined: "Joined",
};
export const CALL_OUTCOMES: { key: ProspectOutcome; label: string }[] = [
  { key: "no_answer", label: "No answer" }, { key: "call_back", label: "Call back later" }, { key: "interested", label: "Interested" }, { key: "not_interested", label: "Not interested" }, { key: "do_not_call", label: "Don’t call again" },
];
export const STAGE_OPEN = (stage: ProspectStage) => !["joined", "no", "dnc"].includes(stage);

/** Shades of the density view: how many technicians are within a few kilometres. */
export const DENSITY_STEPS = [{ from: 1, color: "#C3D1E8", label: "1–2" }, { from: 3, color: "#8FAAD4", label: "3–5" }, { from: 6, color: "#5077B3", label: "6–9" }, { from: 10, color: "#23427A", label: "10 or more" }];

const DAY = 86_400_000, IST = 19_800_000;
/** Due by the end of today in India. */
export const isDue = (prospect: Pick<Prospect, "stage" | "nextCallAt">, now = Date.now()) =>
  STAGE_OPEN(prospect.stage) && prospect.nextCallAt != null && Date.parse(prospect.nextCallAt) < (Math.floor((now + IST) / DAY) + 1) * DAY - IST;

export const googleSearchUrl = (what: string, where: string) => `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${what} near ${where}` })}`;
/** WhatsApp opens the admin's own chat with this person, with the link to the full sign-up form; they read it and press send themselves. */
export const signupMessageUrl = (prospect: Pick<Prospect, "phone" | "name">, origin: string) => {
  const digits = String(prospect.phone || "").replace(/\D/g, "").replace(/^0+/, "");
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}?${new URLSearchParams({ text: `Hello ${prospect.name}, this is ResQNow. As we spoke, you can join as a partner here: ${origin}/technician/register/form` })}`;
};
