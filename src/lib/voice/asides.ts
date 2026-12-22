/**
 * Things customers say to Thozhan that are not an answer: "how much will it cost?", "cancel", "wait". Without this a
 * question said at the landmark step would be sent to the technician as the landmark.
 */
import type { LineKey } from "./talk";

export type Aside = "cost" | "time" | "repeat" | "cancel" | "wait";

const ONLY = (words: string) => new RegExp(String.raw`^(?:${words})(?:\s+(?:please|sir|anna|bro|it|this|that|pannunga|pannu|panniru|pannidunga|venum))*[\s.,!?]*$`, "i");
const RULES: Array<[Aside, RegExp]> = [
  ["cost", /\bhow much (?:will|does|is|do|would|money|for|to pay)\b|\bhow much\s*\??$|\bwhat(?:['’]?s| is| will)?(?: be)? (?:the |your )?(?:cost|price|rate|charges|fees?)\b|\b(?:evlo|evvalavu|evalo) (?:aagum|agum|aaguthu|aagudhu|kaasu|panam|rate|amount|selavu|charge pann\w*|charges)\b|\b(?:price|rate|cost|charges|amount) (?:enna|evlo)\b|எவ்(?:ளோ|வளவு) (?:ஆகு|காசு|பணம்|செலவு)/i],
  ["time", /\bhow (?:long|soon)\b|\bwhen (?:will|can|are)\b.*\b(?:come|reach|arrive|here|coming)\b|\beppo (?:varu\w*|vandh\w*|reach\w*)|\bevlo (?:neram|time)\b|எப்போ\S* (?:வரு|வந்)|எவ்(?:ளோ|வளவு) நேரம்/i],
  ["repeat", ONLY(String.raw`repeat|say (?:that|it) again|come again|pardon|what did you say|what|enna|enna sonneenga|(?:thirumba|marubadi|thirumbi)(?: sollu\w*)?|(?:திரும்ப|மறுபடி|மறுபடியும்)(?: சொல்லு\S*)?|என்ன|என்ன சொன்னீங்க`)],
  ["cancel", ONLY(String.raw`cancel|stop|quit|exit|close|leave it|never ?mind|vittudu\w*|niruth?u\w*|கேன்சல்|நிறுத்து\S*|விடுங்க`)],
  ["wait", ONLY(String.raw`wait|wait (?:a|one) (?:minute|second|sec|moment)|hold on|(?:just )?(?:a|one) (?:minute|second|sec|moment)|oru nimisham|konjam (?:iru\w*|wait)|irunga|iru|ஒரு நிமிஷம்|(?:கொஞ்சம் )?இருங்க`)],
];

/** What the customer wants to know or do instead of answering, or null when it may be an answer. */
export function asideIn(text: string): Aside | null {
  const words = text.trim();
  return RULES.find(([, re]) => re.test(words))?.[0] ?? null;
}

/** What Thozhan says to it. Repeating is the question itself, asked again. */
export const ASIDE_LINES: Record<Exclude<Aside, "repeat">, LineKey> = { cost: "aboutCost", time: "aboutTime", cancel: "notSent", wait: "takeTime" };
/** After these Thozhan stops listening until the customer is ready. */
export const PAUSES: Aside[] = ["cancel", "wait"];
