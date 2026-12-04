/**
 * The many ways customers say the same thing, and the way the phone's recogniser writes them down.
 *
 * `canonical()` rewrites a sentence into the words Thozhan's rules know ("bike punjar aayiruchu" →
 * "bike puncture aayiruchu", "patrol illa" → "petrol illa", "self edukala" → "won't start"), and keeps a map
 * back to what was really said, so the customer still sees their own words. Words it does not recognise are
 * left exactly as they were, Tamil script included.
 *
 * A word is recognised when it is one of the listed spellings; when it carries a Tamil ending ("laari-la",
 * "காருக்கு"); or when it sounds the same. A sound-alike must be at least five letters and start with the same
 * sound, so short everyday words ("care", "back", "please") are never mistaken for a service or a vehicle.
 * A sound-alike needs six letters or more on both sides, and a vehicle's own name ("Pulsar", "Activa") is
 * never rewritten into anything else.
 */
import { CATALOG_BRANDS, VEHICLE_CATALOG } from "@/data/indianVehicles";
import { editDistance, normalize, soundKey, tamilToLatin } from "./words";

/** Every spelling heard for a word, in English letters and Tamil script. The first is the word the rules know. */
const WORDS: string[][] = [
  // the problem
  ["puncture", "punchar", "pancher", "panchar", "puncher", "puncherr", "punjar", "panjar", "punctur", "punture", "pancture", "puncharu", "pancharu", "punchure", "punctured", "பஞ்சர்", "பஞ்ச்சர்", "பன்சர்", "பன்ச்சர்", "பஞ்சரு"],
  ["tyre", "tire", "tayar", "tyar", "tyer", "tayer", "tair", "tyres", "tires", "tyru", "டயர்", "டயரு", "டையர்"],
  ["stepney", "stepny", "stepni", "steppany", "ஸ்டெப்னி"],
  ["tubeless", "tubless", "tubeles", "tublesh", "டியூப்லெஸ்"],
  ["battery", "battary", "bettery", "batri", "battri", "battry", "batery", "baattery", "battari", "batteri", "baatri", "பேட்டரி", "பேட்ரி", "பாட்டரி", "பேட்டரி"],
  ["petrol", "patrol", "pettrol", "petrole", "petral", "petrool", "pettrole", "petroll", "petrolu", "பெட்ரோல்", "பெட்ரோலு", "பெட்ரோல"],
  ["diesel", "deasel", "diesal", "deisel", "disel", "dieselu", "deesal", "டீசல்", "டீசலு"],
  ["breakdown", "brakedown", "breakdownu", "பிரேக்டவுன்"],
  ["brake", "பிரேக்"],
  ["down", "டவுன்"],
  ["towing", "toeing", "toing", "towin", "டோயிங்", "டோவிங்"],
  ["crane", "kraan", "crain", "கிரேன்"],
  ["accident", "aksident", "accedent", "accidant", "aksidend", "ஆக்சிடென்ட்", "ஆக்ஸிடென்ட்"],
  ["saavi", "savi", "chaavi", "chavi", "saavy", "சாவி", "சாவிய"],
  ["engine", "enjin", "injin", "engin", "enjine", "இன்ஜின்", "என்ஜின்", "இஞ்சின்"],
  ["clutch", "clutchu", "klatch", "kilach", "கிளட்ச்"],
  ["chain", "chainu", "செயின்"],
  ["accelerator", "accelarator", "aksilaretar", "accilator", "ஆக்சிலேட்டர்"],
  ["radiator", "radiater", "rediator", "ரேடியேட்டர்"],
  ["mechanic", "mekanic", "mecanic", "mechanik", "மெக்கானிக்"],
  ["overheat", "overheating", "overheet"],
  ["emergency", "emergancy", "emerjency", "எமர்ஜென்சி"],
  // the vehicle
  ["bike", "baik", "byke", "bayk", "baiku", "bikku", "biku", "பைக்", "பைக்கு"],
  ["scooty", "scootie", "skooty", "scotty", "scooti", "skooti", "ஸ்கூட்டி"],
  ["scooter", "skooter", "scootar", "scuter", "ஸ்கூட்டர்"],
  ["car", "kaar", "caar", "kaaru", "caru", "காரு", "கார்"],
  ["lorry", "lori", "laari", "lari", "lorri", "laurie", "lowry", "லாரி", "லாரியு"],
  ["tempo", "tempu", "dempo", "டெம்போ"],
  ["truck", "trak", "truk", "டிரக்", "ட்ரக்"],
];

/** Endings Tamil adds to a word ("laari-la", "car-ku", "பைக்குக்கு"), longest first. */
const ENDINGS = ["ukkku", "ukku", "kkku", "kku", "ku", "ula", "la", "le", "ile", "il", "oda", "odu", "ai", "aa", "ah", "um", "u"];

/** Phrases that mean something only together. Each matches whole words of the sentence in English letters. */
const PHRASES: Array<[RegExp, string | ((m: RegExpExecArray) => string)]> = [
  // "puncture" heard as two English words
  [/\bpunch (?:her|are|ar|er|ur|cher)\b/, "puncture"],
  // a breakdown, not a brake problem
  [/\b(?:brake|break|pireek) ?(?:down|tavun)\b/, "breakdown"],
  [/\btoe (truck|van|vandi|venum|pannanum|panna)\b/, (m) => `tow ${m[1]}`],
  // won't start: the starter is "self" in Indian English
  [/\bself (?:start |motor )?(?:aagala|agala|aagale|edukala|edukkala|edukkale|varala|varale|illa|ille|not working|work aagala|problem)\b/, "won't start"],
  [/\bstart (?:aaga|aga|aagu|agu)? ?(?:maatengudhu|maattengudhu|maatudhu|maattudhu|matengudhu|maatenguthu|maatten\w*)\b/, "won't start"],
  [/\bkick (?:adichaalum|adichalum|adichum|potta) start (?:aagala|agala)\b/, "won't start"],
  // out of fuel
  [/\btank (?:kaali|kali|kaaliyaa|kaliya|empty|kaalli)\b/, "out of fuel"],
  // a flat tyre in plain words
  [/\b(?:kaathu|kathu|kaatru|kaththu|kaaththu|kaaththu|air) (?:illa\w*|ille|irangi\w*|eranghi\w*|poyi\w*|pochu|kammi|leak\w*|vittu\w*)\b/, "flat tyre"],
  [/\b(?:tyre|tire) (?:vedi\w*|burst\w*|blast\w*)\b/, "flat tyre"],
];
/** Words that look like one of ours but mean something else here. */
const KEEP: RegExp[] = [/\bpatrol (?:police|vehicle|officer|van|car)\b/, /\bpolice patrol\b/, /\bkey ?board\b/];

type Entry = { canon: string; key: string };
const exact = new Map<string, string>();
const sounds: Entry[] = [];
for (const [canon, ...rest] of WORDS) {
  for (const spelling of [canon, ...rest]) {
    exact.set(spelling.toLowerCase(), canon);
    const latin = normalize(spelling);
    if (!latin.includes(" ")) {
      exact.set(latin, canon);
      if (latin.length >= 6) sounds.push({ canon, key: soundKey(latin) });
    }
  }
}

/** Every word of every brand and model in the catalog: a vehicle's name is never read as something else. */
let names: Set<string> | null = null;
const vehicleNames = () => names ??= new Set([...VEHICLE_CATALOG.map((m) => m.model), ...CATALOG_BRANDS.flatMap((b) => [b.name, b.short])]
  .flatMap((name) => normalize(name).split(" ")).filter((word) => word.length >= 4 && !exact.has(word)));

/** The word a single spoken word is, if it is one of ours. */
export function wordFor(token: string): string | null {
  const raw = token.toLowerCase();
  const direct = exact.get(raw);
  if (direct) return direct;
  const latin = normalize(tamilToLatin(token)).replace(/\s+/g, "");
  if (!latin) return null;
  const sure = exact.get(latin);
  if (sure) return sure;
  // A Tamil ending on a word we know: "laarila", "carku", "kaarukku".
  for (const ending of ENDINGS) {
    if (!latin.endsWith(ending) || latin.length - ending.length < 3) continue;
    const stem = exact.get(latin.slice(0, -ending.length));
    if (stem) return stem;
  }
  if (vehicleNames().has(latin)) return null;
  return soundsLike(latin);
}

/** The same word by its sound: five letters or more, the same first sound, at most one slip (two in a long word). */
function soundsLike(latin: string): string | null {
  if (latin.length < 6) return null;
  const key = soundKey(latin);
  let best: { canon: string; distance: number } | null = null;
  for (const entry of sounds) {
    if (entry.key[0] !== key[0]) continue;
    const distance = entry.key === key ? 0 : editDistance(entry.key, key);
    const allowed = Math.min(entry.key.length, key.length) >= 8 ? 2 : 1;
    if (distance <= allowed && (!best || distance < best.distance)) best = { canon: entry.canon, distance };
  }
  return best?.canon ?? null;
}

export type Canonical = {
  /** The sentence in the words Thozhan's rules know. */
  text: string;
  /** What the customer really said for a part of `text`: "puncture" → "punjar". */
  said: (part: string) => string;
};

type Piece = { from: number; to: number; text: string; changed: boolean };

/** A sentence rewritten into the words Thozhan knows, with a way back to the customer's own words. */
export function canonical(original: string): Canonical {
  const tokens = Array.from(original.matchAll(/[\p{L}\p{M}\p{N}'’+]+/gu)).map((m) => ({ from: m.index!, to: m.index! + m[0].length, raw: m[0] }));
  const latin = tokens.map((t) => normalize(tamilToLatin(t.raw)).replace(/\s+/g, "") || t.raw.toLowerCase());
  // Where each token starts in the joined English-letters sentence, for the phrase rules.
  const joined: string[] = [];
  const starts: number[] = [];
  let at = 0;
  latin.forEach((word) => { starts.push(at); joined.push(word); at += word.length + 1; });
  const line = joined.join(" ");
  const tokenAt = (offset: number) => starts.findIndex((s, i) => offset >= s && offset < s + latin[i].length + 1);
  const replaced = new Map<number, { last: number; text: string }>();
  const kept = new Set<number>();
  const taken = new Set<number>();
  for (const re of KEEP) for (const m of line.matchAll(new RegExp(re.source, "g"))) {
    const first = tokenAt(m.index!), last = tokenAt(m.index! + m[0].length - 1);
    for (let i = first; i <= last; i++) kept.add(i);
  }
  for (const [re, to] of PHRASES) {
    for (const m of line.matchAll(new RegExp(re.source, "g"))) {
      const first = tokenAt(m.index!), last = tokenAt(m.index! + m[0].length - 1);
      if (first < 0 || last < first) continue;
      const span = Array.from({ length: last - first + 1 }, (_, k) => first + k);
      if (span.some((i) => kept.has(i) || taken.has(i))) continue;
      span.forEach((i) => taken.add(i));
      replaced.set(first, { last, text: typeof to === "string" ? to : to(m as RegExpExecArray) });
    }
  }
  const pieces: Piece[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const phrase = replaced.get(i);
    if (phrase) {
      pieces.push({ from: tokens[i].from, to: tokens[phrase.last].to, text: phrase.text, changed: true });
      i = phrase.last;
      continue;
    }
    const word = kept.has(i) ? null : wordFor(tokens[i].raw);
    const changed = Boolean(word && word !== tokens[i].raw.toLowerCase());
    pieces.push({ from: tokens[i].from, to: tokens[i].to, text: changed ? word! : tokens[i].raw, changed });
  }
  // Build the new sentence, keeping every space and mark between words as it was.
  let text = "";
  let last = 0;
  const map: Array<{ start: number; end: number; piece: Piece }> = [];
  for (const piece of pieces) {
    text += original.slice(last, piece.from);
    const start = text.length;
    text += piece.text;
    map.push({ start, end: text.length, piece });
    last = piece.to;
  }
  text += original.slice(last);
  const said = (part: string) => {
    if (!part) return part;
    const start = text.toLowerCase().indexOf(part.toLowerCase());
    if (start < 0) return part;
    const end = start + part.length;
    const touched = map.filter((m) => m.end > start && m.start < end);
    if (!touched.some((m) => m.piece.changed)) return part;
    return original.slice(Math.min(...touched.map((m) => m.piece.from)), Math.max(...touched.map((m) => m.piece.to)));
  };
  return { text, said };
}
