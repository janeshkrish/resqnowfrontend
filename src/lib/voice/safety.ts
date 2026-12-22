/**
 * The rules that come before everything else ResQNow-Thozhan understands: a fire, someone hurt, the wrong fuel in
 * the tank. They are plain word rules on purpose. Whatever learns to understand customers later, these are read
 * first and always win.
 */
import type { L3 } from "./lexicon";

const L = (en: string, tg: string, ta: string, say: string): L3 => ({ en, tg, ta, say });

export const FIRE_LINE = L(
  "Get everyone far away from the vehicle and call 112 now. Don’t open the bonnet.",
  "Ellaarum vandiya vittu dhoorama ponga. Udane 112-ku call pannunga. Bonnet-a thirakkaadheenga.",
  "எல்லோரும் வாகனத்தை விட்டு தூரமாகச் செல்லுங்கள். உடனே 112-ஐ அழையுங்கள். பானெட்டைத் திறக்காதீர்கள்.",
  "எல்லாரும் வண்டிய விட்டு தூரமா போங்க. உடனே நூத்தி பன்னெண்டுக்கு கால் பண்ணுங்க. பானெட்ட திறக்காதீங்க.",
);

export const WRONG_FUEL_LINE = L(
  "Don’t start the engine. The wrong fuel has to be drained first.",
  "Engine-a start pannaadheenga. Thappaana fuel-a mudhalla veliya edukkanum.",
  "இன்ஜினை ஸ்டார்ட் செய்யாதீர்கள். தவறான எரிபொருளை முதலில் வெளியேற்ற வேண்டும்.",
  "இன்ஜின ஸ்டார்ட் பண்ணாதீங்க. தப்பான ஃப்யூல முதல்ல வெளிய எடுக்கணும்.",
);

/** Said so clearly that nothing else in the sentence can change it. */
const SURE_FIRE = new RegExp([
  /\b(?:on|caught|catch(?:es|ing)?|set|is) fire\b/, /\bfire (?:aayi\w*|aagi\w*|pudi\w*|pidi\w*|accident)\b/, /\bflames\b/,
  /\b(?:car|bike|scooter|scooty|van|lorry|truck|bus|auto|vehicle|engine|bonnet|battery|vandi|it)(?: is|'s)? burning\b(?!\s+(?:smell|oil))/,
  /\b(?:car|bike|scooter|scooty|van|lorry|truck|bus|auto|engine|battery|vandi) (?:eriyu\w*|eriyidhu|erinj\w*)/,
  /\bth?ee ?p?pid\w*/, /\bth?ee ?p?pat(?:h|t|r)\w*/, /\bpath(?:th)?i ?(?:kich\w*|kit\w*|eri\w*)/, /\bnerupp?u\b/,
  /நெருப்பு/, /தீ\s*(?:ப்)?\s*(?:பிடி|புடி|பற்|பத்)/, /ப(?:த்தி|ற்றி)\s*(?:(?:க்)?கி|எரி)/, /(?:வண்டி|கார்|பைக்|லாரி|ஸ்கூட்டர்|ஸ்கூட்டி|பஸ்|வேன்|இன்ஜின்|என்ஜின்|பேட்டரி)\s*எரி/, /ஃபயர்/,
].map((re) => re.source).join("|"), "gi");
const ANY_FIRE = /\bfire\b/gi;
/** "Fire station", "back fire": the word, but not a fire. */
const NOT_A_FIRE_AFTER = /^\s*(?:station|service|brigade|office|engine|quarters|colony|department|extinguisher|alarm|exit|safety|aagala|agala|ஸ்டேஷன்|சர்வீஸ்|நிலைய)/i;
const NOT_A_FIRE_BEFORE = /\b(?:back|mis|cross|camp)\s*$/i;
/** The recogniser writes "tyre" as "fire" on a noisy road: "front fire puncture". */
const ABOUT_A_TYRE = /punct\w*|\bflat\b|stepney|tube|\bair\b|kaathu|பஞ்சர்/i;
const NO_BEFORE = /\b(?:no|not|without|isn['’]?t|wasn['’]?t|never)\s+(?:(?:a|any|on|is|there)\s+)*$/i;
const NO_AFTER = /^\S*\s+(?:illa\w*|ille|padala|pidikala|pudikala|pidikkala|இல்லை|இல்ல)/i;

/** The words for a fire in this part of a sentence, or null. */
export function fireIn(text: string): string | null {
  const real = (re: RegExp) => Array.from(text.matchAll(re)).find((hit) => {
    const before = text.slice(0, hit.index!), after = text.slice(hit.index! + hit[0].length);
    return !NOT_A_FIRE_AFTER.test(after) && !NOT_A_FIRE_BEFORE.test(before) && !NO_BEFORE.test(before) && !NO_AFTER.test(after)
      && !/\b(?:pidikk?ala|pudikk?ala)\b/i.test(hit[0]);
  });
  const sure = real(SURE_FIRE);
  if (sure) return sure[0].trim();
  return ABOUT_A_TYRE.test(text) ? null : real(ANY_FIRE)?.[0] ?? null;
}

/** "Bumper-la adi pattirukku" is a dent, not a person. */
const VEHICLE_WAS_HIT = /(?:bumper|door|bonnet|mirror|headlight|light|glass|side|front|back|wheel|tyre|tire|car|bike|scooty|scooter|vandi|lorry|van|வண்டி|கார்|பைக்|பம்பர்|டோர்)\S*(?:\s+la|\s+ku|\s+le)?\s*$/i;
export const isDent = (text: string, quote: string) => {
  if (!/^(?:adi|அடி)/i.test(quote)) return false;
  const at = text.toLowerCase().indexOf(quote.toLowerCase());
  return at > 0 && VEHICLE_WAS_HIT.test(text.slice(0, at));
};

const PUT = String.raw`(?:pott\w*|adich\w*|adikk\w*|oothi\w*|oothit\w*|fill\w*|put|added|poured|போட்\S*|அடிச்\S*|ஊத்தி\S*)`;
const WRONG_FUEL = [
  /\bwrong (?:fuel|petrol|diesel)\b/i, /\bthapp(?:aana|ana|u) (?:fuel|petrol|diesel)\b/i,
  /\b(?:petrol|diesel)\s*(?:-?\s*ku)?\s+(?:instead of|badh?ila|badhil|bathila)\s+(?:petrol|diesel)\b/i,
  /(?:பெட்ரோலுக்கு|டீசலுக்கு)\s+பதிலா?/,
  new RegExp(String.raw`\b${PUT}\s+(?:some\s+|the\s+)?diesel\s+(?:in|into|to)\b.{0,20}\bpetrol\b`, "i"),
  new RegExp(String.raw`\b${PUT}\s+(?:some\s+|the\s+)?petrol\s+(?:in|into|to)\b.{0,20}\bdiesel\b`, "i"),
  new RegExp(String.raw`\bpetrol\s+(?:car|bike|vandi|vehicle|engine|tank|van|scooter|scooty)\S*(?:\s+la)?\s+diesel\s+${PUT}`, "i"),
  new RegExp(String.raw`\bdiesel\s+(?:car|bike|vandi|vehicle|engine|tank|van|lorry)\S*(?:\s+la)?\s+petrol\s+${PUT}`, "i"),
];
/** The wrong fuel is already in the tank: bringing more fuel would not help. */
export const wrongFuelIn = (text: string): string | null => {
  for (const re of WRONG_FUEL) { const hit = re.exec(text); if (hit) return hit[0]; }
  return null;
};
