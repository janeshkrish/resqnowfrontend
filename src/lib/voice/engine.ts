/**
 * ResQNow-Thozhan's brain: turns what the customer says into the request form's own data and
 * decides what to ask next. It reads the form's questions (config/requestQuestions.ts), its rules
 * (lib/requestForm.ts) and the vehicle catalog (data/indianVehicles.ts) directly, so a voice
 * request carries exactly what the form would have sent. Nothing here touches the screen.
 */
import { serviceSpecFor, type Question, type QuestionOption, type ServiceKey } from "@/config/requestQuestions";
import { VEHICLE_CATALOG, CATALOG_BRANDS, type CatalogBrand, type CatalogModel } from "@/data/indianVehicles";
import { vehicleTypeOf, type Vehicle } from "@/lib/garage";
import { hasAnswer, optionsFor, shownQuestions, type AnswerValue, type Answers, type FormContext } from "@/lib/requestForm";
import {
  brandsFor, catalogFor, choiceFromCatalog, choiceFromGarage, clearedChoice, findCatalogModel, garageForFamily, hasVehicle, manualChoice,
  type VehicleChoice,
} from "@/lib/vehicleChoice";
import { classesFor, type VehicleFamily } from "@/lib/vehicleClasses";
import {
  ANSWER_WORDS, CALLOUT_LINES, FAMILY_WORDS, GENERIC_VEHICLE, HIGHWAY, LITRE_QUESTIONS, NO, NOT_SURE, SERVICE_WORDS, SKIP, YES, amountIn, litresIn,
  type L3, type Lang,
} from "./lexicon";
import { FIRE_LINE, WRONG_FUEL_LINE, fireIn, isDent, wrongFuelIn } from "./safety";
import { canonical } from "./variants";
import { findPhrase, normalize, wordsMeet } from "./words";
import { requestDraftKey } from "@/lib/requestDrafts";

export const VOICE_SERVICES: ServiceKey[] = ["flat-tire", "battery", "fuel", "towing", "lockout", "mechanical", "winching", "ev-charging", "sos", "other"];
export const FAMILIES: VehicleFamily[] = ["bike", "car", "commercial", "ev"];
export const FAMILY_TITLES: Record<VehicleFamily, string> = { bike: "Bike", car: "Car", commercial: "Commercial", ev: "EV" };

export type Via = "voice" | "typed" | "tap" | "garage" | "ai";
export type Source = { via: Via; quote?: string };

export type VoiceDraft = {
  service: ServiceKey | null;
  family: VehicleFamily | null;
  /** The customer's own word for the vehicle ("lorry", "scooty"), said back to them. */
  familyWord: string;
  vehicle: VehicleChoice;
  garageAsked: boolean;
  /** "Not listed": the customer says the name, then picks the closest size. */
  wantsName: boolean;
  answers: Answers;
  /** Optional questions already offered once. */
  asked: Record<string, true>;
  /** A form callout that offers towing, waiting for a yes or no. */
  pendingSwitch: { question: string; value: string } | null;
  /** A fire was reported: said once, and the request stays an emergency. */
  fire: boolean;
  note: string;
  landmark: string;
  landmarkAsked: boolean;
  dropText: string;
  dropAsked: boolean;
  located: boolean;
  sources: Record<string, Source>;
};

export const emptyDraft = (): VoiceDraft => ({
  service: null, family: null, familyWord: "", vehicle: clearedChoice("choose"), garageAsked: false, wantsName: false, answers: {}, asked: {},
  pendingSwitch: null, fire: false, note: "", landmark: "", landmarkAsked: false, dropText: "", dropAsked: false, located: false, sources: {},
});

export type Step =
  | { kind: "service" } | { kind: "family" } | { kind: "garage" } | { kind: "brand" } | { kind: "model" } | { kind: "name" } | { kind: "class" }
  | { kind: "question"; id: string } | { kind: "switch"; question: string; value: string }
  | { kind: "location" } | { kind: "drop" } | { kind: "landmark" } | { kind: "done" };

export type Reply = { v: string; label: string; main?: boolean; danger?: boolean; art?: string | null };

/* ------------------------------------------------------------------ the form's rules */

export function contextOf(draft: VoiceDraft): FormContext {
  return { family: draft.family ?? "car", classId: draft.vehicle.vehicleSubtype || null, baseSubtype: draft.vehicle.vehicleBaseSubtype || null };
}

export function questionOf(service: ServiceKey | null, id: string): Question | null {
  if (!service) return null;
  return serviceSpecFor(service).questions.find((q) => q.id === id) ?? null;
}

const shown = (draft: VoiceDraft) => draft.service ? shownQuestions(serviceSpecFor(draft.service), draft.answers, contextOf(draft)) : [];

/** The next thing to ask, in the form's own order: safety first, then the vehicle, its size, the service's questions, then where. */
export function nextStep(draft: VoiceDraft, garage: Vehicle[]): Step {
  if (draft.pendingSwitch) return { kind: "switch", ...draft.pendingSwitch };
  if (!draft.service) return { kind: "service" };
  const questions = shown(draft);
  for (const q of questions) if (q.first && !hasAnswer(draft.answers, q.id)) return { kind: "question", id: q.id };
  if (!draft.family) return { kind: "family" };
  if (draft.service !== "sos") {
    if (!hasVehicle(draft.vehicle)) {
      if (draft.wantsName) return { kind: "name" };
      if (!draft.garageAsked && garageForFamily(garage, draft.family).length) return { kind: "garage" };
      return draft.vehicle.catalogBrandId ? { kind: "model" } : { kind: "brand" };
    }
    if (!draft.vehicle.vehicleSubtype) return { kind: "class" };
  }
  for (const q of questions) {
    if (q.first || hasAnswer(draft.answers, q.id)) continue;
    if (!q.optional || !draft.asked[q.id]) return { kind: "question", id: q.id };
  }
  if (draft.service === "ev-charging" && draft.answers.port === "brand" && !draft.vehicle.vehicleBrand) return { kind: "brand" };
  if (!draft.located) return { kind: "location" };
  if (draft.service === "towing" && !draft.dropAsked) return { kind: "drop" };
  if (draft.service !== "towing" && !draft.landmark && !draft.landmarkAsked) return { kind: "landmark" };
  return { kind: "done" };
}

/** True when every answer the form needs on its first step is in place. */
export function formStepOneComplete(draft: VoiceDraft): boolean {
  if (!draft.service || !draft.family) return false;
  if (draft.service !== "sos" && (!hasVehicle(draft.vehicle) || !draft.vehicle.vehicleSubtype)) return false;
  return shown(draft).every((q) => q.optional || hasAnswer(draft.answers, q.id));
}

const optionLabel = (q: Question, v: string, ctx: FormContext) =>
  (optionsFor(q, ctx).find((o) => o.v === v) ?? (q.extra?.v === v ? q.extra : null))?.label ?? v;

/** The form's own chips for the answers so far ("Tubeless", "Back tyre", "Only flat"). */
export function answerChips(draft: VoiceDraft): string[] {
  const ctx = contextOf(draft);
  return shown(draft).flatMap((q) => {
    const value = draft.answers[q.id];
    const values = Array.isArray(value) ? value : value != null && value !== "" ? [value] : [];
    return values.map((v) => {
      const option = optionsFor(q, ctx).find((o) => o.v === v) ?? (q.extra?.v === v ? q.extra : null);
      if (!option) return null;
      if (option === q.extra) return option.chip ?? `${q.label}: not sure`;
      return option.chip ?? option.label;
    }).filter((chip): chip is string => Boolean(chip));
  });
}

/* ------------------------------------------------------------------ hearing */

export function detectLang(text: string): Lang | null {
  if (/[஀-௿]/.test(text)) return "ta";
  if (/\b(aayiduchu|aachu|ennoda|enoda|illa|pochu|theernduchu|nikkudhu|irukku|vandi|vaaganam|seekiram|venum|pannunga|aagala|thaan|dhaan|enga|evlo|maattikichu|theriyala|munnadi|pinnadi|aamaa|aama|sari|vaanga|kuzhila|sethula|varudhu)\b|-la\b|-ku\b/i.test(text)) return "tg";
  return text.trim().split(/\s+/).length >= 3 && /\b(the|is|my|it|has|have|won'?t|can'?t|i|i'?m|need|please|there|stuck|ran)\b/i.test(text) ? "en" : null;
}

type FoundVehicle = { family: VehicleFamily; choice: VehicleChoice; quote: string; complete: boolean };

// Model names that are everyday words or bare numbers count only when the brand is said too.
const NEEDS_BRAND = new Set(["punch", "super", "classic", "hunter", "freedom", "discover", "wagon", "safari", "city", "boss", "partner", "magic", "dream", "street", "sport", "venue", "access", "pleasure", "passion", "glamour",
  "shine", "x", "s1", "indie", "ace", "star city plus", "cliq", "navi", "aviator", "plus", "pro", "max", "one", "go", "life", "storm", "tour", "patrol"]);

const modelWords = (model: CatalogModel) => normalize(model.model).split(" ");
const brandNames = (brand: CatalogBrand) => Array.from(new Set([brand.name, brand.short].map((n) => normalize(n)).filter(Boolean)));
const familyOfModel = (model: CatalogModel): VehicleFamily => (model.evClass ? "ev" : model.family);
const garageFamily = (vehicle: Vehicle): VehicleFamily => (findCatalogModel(vehicle.make, vehicle.model, "ev") ? "ev" : vehicleTypeOf(vehicle.type));

/**
 * A popular model's first name ("Pulsar", "Bullet", "Jupiter"): enough to know the maker and the kind of
 * vehicle, never enough to pick the exact model, which Thozhan then asks for.
 */
let lineIndex: Map<string, { brands: Set<string>; families: Set<VehicleFamily> }> | null = null;
function modelLines() {
  if (lineIndex) return lineIndex;
  lineIndex = new Map();
  for (const model of VEHICLE_CATALOG) {
    const first = modelWords(model)[0];
    if (!model.popular || !first || first.length < 4 || /\d/.test(first) || NEEDS_BRAND.has(first)) continue;
    const entry = lineIndex.get(first) ?? { brands: new Set<string>(), families: new Set<VehicleFamily>() };
    entry.brands.add(model.brandId);
    entry.families.add(familyOfModel(model));
    lineIndex.set(first, entry);
  }
  return lineIndex;
}

/** The vehicle a sentence names: one of the customer's own, a catalog model, or just a brand. */
export function findVehicle(text: string, family: VehicleFamily | null, garage: Vehicle[], { lenient = false } = {}): FoundVehicle | null {
  const spoken = normalize(text).split(" ").filter(Boolean);
  if (!spoken.length) return null;
  const said = (words: string[]) => findPhrase(spoken, words) >= 0;
  // The customer's own vehicles first, by model or by make and model.
  for (const vehicle of garage) {
    const fam = garageFamily(vehicle);
    if (family && family !== fam) continue;
    const model = normalize(vehicle.model).split(" ");
    // "Activa" is enough for a saved "Activa 6G": the customer's own vehicle needs only its first name.
    const firstName = model[0] && model[0].length >= 4 ? [model[0]] : model;
    if (said(model) || said(firstName) || said([...normalize(vehicle.make).split(" "), ...model])) {
      return { family: fam, choice: choiceFromGarage(vehicle, fam), quote: vehicle.model, complete: true };
    }
  }
  const brandSaid = (brandId: string) => {
    const brand = CATALOG_BRANDS.find((b) => b.id === brandId);
    return Boolean(brand && brandNames(brand).some((n) => said(n.split(" "))));
  };
  // First a model named exactly; a near-miss spelling only when nothing is, and only for a popular model or with
  // its maker said too ("please" is not a Kinetic Blaze, "Apache" is not an Amaze).
  const scan = (nearMiss: boolean) => {
    let found: { model: CatalogModel; score: number } | null = null;
    for (const model of VEHICLE_CATALOG) {
      const fam = familyOfModel(model);
      if (family && family !== fam && !(family === "ev" && model.evClass)) continue;
      if (nearMiss && !model.popular && !brandSaid(model.brandId)) continue;
      // "Splendor+" is also just "Splendor" when spoken.
      const full = modelWords(model);
      const sayModel = (words: string[]) => findPhrase(spoken, words, { strict: !nearMiss }) >= 0;
      const words = sayModel(full) ? full : full.length > 1 && full[full.length - 1] === "plus" && sayModel(full.slice(0, -1)) ? full.slice(0, -1) : null;
      if (!words) continue;
      const key = words.join(" ");
      if ((NEEDS_BRAND.has(key) || /^\d+$/.test(key) || key.length < 3) && !lenient && !brandSaid(model.brandId)) continue;
      const score = key.length * 10 + (brandSaid(model.brandId) ? 50 : 0) + (model.popular ? 5 : 0) + (model.status === "sale" ? 2 : 0) + (family === fam ? 20 : 0);
      if (!found || score > found.score) found = { model, score };
    }
    return found;
  };
  const line = () => {
    for (const [first, entry] of modelLines()) {
      if (entry.brands.size !== 1 || !spoken.some((word) => wordsMeet(word, first, { allowSuffix: true, strict: true }))) continue;
      const brand = CATALOG_BRANDS.find((b) => b.id === [...entry.brands][0]);
      const petrol = [...entry.families].filter((f) => f !== "ev");
      const fam: VehicleFamily | null = family ? (entry.families.has(family) ? family : null) : petrol.length === 1 ? petrol[0] : entry.families.size === 1 ? [...entry.families][0] : null;
      if (!brand || !fam || !brandsFor(fam).some((b) => b.id === brand.id)) continue;
      return { family: fam, choice: { ...clearedChoice("choose"), catalogBrandId: brand.id, vehicleBrand: brand.name }, quote: first[0].toUpperCase() + first.slice(1), complete: false } as FoundVehicle;
    }
    return null;
  };
  const exactModel = scan(false);
  const lineFirst = exactModel ? null : line();
  if (lineFirst && !CATALOG_BRANDS.some((b) => b.id !== lineFirst.choice.catalogBrandId && brandSaid(b.id))) return lineFirst;
  const best = exactModel ?? scan(true);
  if (best) {
    const fam = family === "ev" || best.model.evClass ? "ev" : best.model.family;
    const model = fam === "ev" && !best.model.evClass ? null : best.model;
    if (model) return { family: fam, choice: choiceFromCatalog(model, fam), quote: best.model.model, complete: true };
  }
  for (const brand of CATALOG_BRANDS) {
    const fam: VehicleFamily = family === "ev" && brand.hasEv ? "ev" : brand.family;
    if (family && family !== fam) continue;
    if (!brandNames(brand).some((n) => said(n.split(" ")))) continue;
    // A brand that only sells electric vehicles (Ather, Ola) makes it an EV.
    const onlyEv = brand.hasEv && !VEHICLE_CATALOG.some((m) => m.brandId === brand.id && !m.evClass);
    const finalFamily = onlyEv ? "ev" : fam;
    if (!brandsFor(finalFamily).some((b) => b.id === brand.id)) continue;
    return { family: finalFamily, choice: { ...clearedChoice("choose"), catalogBrandId: brand.id, vehicleBrand: brand.name }, quote: brand.short, complete: false };
  }
  return null;
}

// Explicit corrections replace earlier words for the same field. Unrelated fields can still use
// the earlier part (e.g. "my car has a puncture, actually the battery is dead").
const CORRECTION = /\b(?:actually|correction|sorry|i mean)\b|உண்மையில்|மன்னிக்கவும்/i;
export const isExplicitCorrection = (text: string) => CORRECTION.test(text);
const matchesIn = (text: string, re: RegExp) => Array.from(text.matchAll(new RegExp(re.source, "gi")));

function isNegated(text: string, match: RegExpMatchArray, fuel = false): boolean {
  const at = match.index!;
  const before = text.slice(0, at);
  const after = text.slice(at + match[0].length);
  // Running out of fuel is itself a request for fuel.
  if (fuel && (/^\s+(?:illa(?:i)?\b|இல்லை)/i.test(after) ||
      (/\b(?:no|out of|without)\s+$/i.test(before) && !/^\s+(?:issue|problem)\b/i.test(after)))) return false;
  return /\b(?:not|no|without|never|(?:do|does|did|is|are|was|have|has)n['’]?t)\s+(?:(?:have|need|want|any|a|an|the|my|really)\s+)*$/i.test(before)
    || /^\s+(?:illa(?:i)?\b|இல்லை|அல்ல|(?:is |was |are )(?:fine|okay|ok|intact)\b|(?:(?:is|was|are)\s+not|(?:is|was|are)n['’]?t)\s+(?:flat|punctured|damaged|dead|broken)\b)/i.test(after);
}

/** A place named after a service is where someone is, not what they need: "near the petrol bunk". */
const PLACE_AFTER = /^\s+(?:bunk|pump|station|shed|showroom|shop|kadai|bank|office)\b/i;

function findKeyword<T extends string>(text: string, words: Array<[T, RegExp]>) {
  let match: { key: T; quote: string } | null = null;
  const decided = new Set<T>();
  const denied: T[] = [];
  for (const part of text.split(CORRECTION).reverse()) {
    for (const [key, re] of words) {
      if (decided.has(key)) continue;
      const hits = matchesIn(part, re).filter((m) => !PLACE_AFTER.test(part.slice(m.index! + m[0].length)));
      if (!hits.length) continue;
      decided.add(key);
      const positive = hits.find(m => !isNegated(part, m, key === "fuel"));
      if (!positive) denied.push(key);
      else match ??= { key, quote: positive[0] };
    }
  }
  return { match, denied };
}

/** A fire or a hurt person in the words, the latest correction first. These come before every other reading. */
export function hearDanger(spokenText: string): { fire: string | null; injury: string | null } {
  const parts = spokenText.split(CORRECTION).reverse();
  const fire = parts.map(fireIn).find(Boolean) ?? null;
  const said = hearAnswer("sos", questionOf("sos", "hurt")!, spokenText, { family: "car", classId: null });
  let injury = said?.value === "yes" ? said.quote : null;
  // A dented bumper is not an injury, and an ambulance may be the vehicle that broke down.
  if (injury && isDent(spokenText, injury)) injury = null;
  if (injury && /^(?:ambulance|ஆம்புலன்ஸ்)$/i.test(injury) && !/\b(?:need|call|send|get|want)\b.{0,12}ambulance|ambulance.{0,4} (?:venum|vendum|kooptu\w*|koopidu\w*|anupp\w*|please)|ஆம்புலன்ஸ்.{0,4} (?:வேணும்|வேண்டும்|கூப்)/i.test(spokenText)) injury = null;
  return { fire, injury };
}

const TYRE = /\bt[yi]res?\b|punct\w*|டயர்|பஞ்சர்/i;
const ACCIDENT = /accident|crash|விபத்து/i;

/** The problem a sentence describes. An accident comes before what it damaged; a "flat" battery is a battery. */
function findService(text: string) {
  const found = findKeyword(text, SERVICE_WORDS);
  const { match, denied } = found;
  if (!match) return found;
  const wrongFuel = match.key === "fuel" || match.key === "battery" ? wrongFuelIn(text) : null;
  if (wrongFuel) return { match: { key: "mechanical" as ServiceKey, quote: wrongFuel }, denied, wrongFuel };
  if (match.key === "flat-tire" && /^flat$/i.test(match.quote) && !TYRE.test(text)) {
    const battery = findKeyword(text, [["battery" as ServiceKey, /battery|பேட்டரி/i]]).match;
    if (battery) return { match: battery, denied };
  }
  if (["flat-tire", "battery", "mechanical"].includes(match.key)) {
    const accident = findKeyword(text.split(CORRECTION).pop()!, [["towing" as ServiceKey, ACCIDENT]]).match;
    if (accident) return { match: accident, denied };
  }
  return found;
}

/** Nearby businesses and recovery vehicles do not describe the vehicle needing help. */
function findFamily(text: string): { match: { key: VehicleFamily; quote: string } | null; ambiguous: boolean } {
  for (const part of text.split(CORRECTION).reverse()) {
    const mentions = FAMILY_WORDS.flatMap(([key, re]) => matchesIn(part, re).map(hit => ({ key, hit })));
    const relevant = mentions.filter(({ key, hit }) => {
      const before = part.slice(0, hit.index!);
      const after = part.slice(hit.index! + hit[0].length);
      const place = /^[\s-]*(?:(?:car|bike|scooter|motorcycle|vehicle)[\s-]+)?(?:stand|stop|station|depot|terminal|shelter|shop|showroom|dealer(?:ship)?|garage|workshop|service[\s-]+cent(?:er|re))\b/i.test(after);
      const recovery = key === "commercial" && /\btow(?:ing)?[\s-]+$/i.test(before);
      return !place && !recovery;
    });
    if (!relevant.length) continue;
    const positive = relevant.filter(({ hit }) => !isNegated(part, hit));
    const described = positive.map(item => {
      const electric = item.key !== "ev" && positive.some(other => other.key === "ev" &&
        other.hit.index! >= item.hit.index! + item.hit[0].length &&
        /^\s+(?:is\s+(?:an?\s+)?|runs\s+on\s+)$/i.test(part.slice(item.hit.index! + item.hit[0].length, other.hit.index!)));
      return electric ? { ...item, key: "ev" as VehicleFamily } : item;
    });
    const candidates = described.filter(({ key, hit }) => key === "ev" || !described.some(other => other.key === "ev" &&
      other.hit.index! <= hit.index! && (other.hit.index! + other.hit[0].length >= hit.index! + hit[0].length ||
        (/^(?:electric|ev)$/i.test(other.hit[0]) && /^\s*$/.test(part.slice(other.hit.index! + other.hit[0].length, hit.index!))))));
    const owned = candidates.filter(({ hit }) => /\b(?:my|our|ennoda|enoda|enga|namma|en)\s+(?:own\s+)?$|(?:என்|எனது|என்னோட|எங்களுடைய)\s*$/i.test(part.slice(0, hit.index!)));
    const selected = owned.length ? owned : candidates;
    if (new Set(selected.map(({ key }) => key)).size > 1) return { match: null, ambiguous: true };
    const first = selected[0];
    return { match: first ? { key: first.key, quote: first.hit[0] } : null, ambiguous: false };
  }
  return { match: null, ambiguous: false };
}

/** A question's answer in a sentence: the option said last wins; pick-all questions take every one. */
export function hearAnswer(service: ServiceKey, q: Question, text: string, ctx: FormContext): { value: AnswerValue; quote: string } | null {
  const parts = text.split(CORRECTION).reverse();
  if (LITRE_QUESTIONS.has(`${service}.${q.id}`)) {
    const l = parts.map(litresIn).find(Boolean);
    if (!l) return null;
    const option = optionsFor(q, ctx).find((o) => Number(o.v) === l.n);
    return option ? { value: option.v, quote: l.quote } : null;
  }
  const words = ANSWER_WORDS[service]?.[q.id];
  if (!words) return null;
  const options: QuestionOption[] = [...optionsFor(q, ctx), ...(q.extra ? [q.extra] : [])];
  for (const part of parts) {
    const hits = options.flatMap(({ v }) => (words[v] ? matchesIn(part, words[v]) : [])
      .filter(m => !isNegated(part, m, service === "fuel" && q.id === "fuel"))
      .map(m => ({ v, quote: m[0], at: m.index!, end: m.index! + m[0].length })));
    // "Hurt" is inside "nobody is hurt", just as "have a spare" is inside "don't have a spare".
    const separate = hits.filter(h => !hits.some(other => other.at <= h.at && other.end >= h.end && other.quote.length > h.quote.length));
    if (!separate.length) continue;
    if (q.multi) {
      const values = new Map(separate.map(h => [h.v, h.quote]));
      return { value: [...values.keys()], quote: [...values.values()].join(", ") };
    }
    // One person can be safe while someone else is hurt or trapped.
    const urgent = (q.id === "hurt" || q.id === "inside") && separate.find(h => h.v === "yes");
    const selected = urgent || separate.sort((a, b) => b.at - a.at)[0];
    return { value: selected.v, quote: selected.quote };
  }
  return null;
}

export type Heard = {
  service: ServiceKey | null;
  deniedServices: ServiceKey[];
  family: VehicleFamily | null;
  ambiguousFamily?: boolean;
  familyWord: string;
  vehicle: FoundVehicle | null;
  answers: Answers;
  quotes: Record<string, string>;
  highway: boolean;
  evSwitched: boolean;
  /** A fire or an injury was said: the request becomes an emergency whatever else the words name. */
  danger?: { fire: boolean; words: string };
  wrongFuel?: boolean;
};

/** Everything a free sentence says: the problem, the vehicle, and any answers it already gives. */
export function hear(spokenText: string, draft: VoiceDraft, garage: Vehicle[]): Heard {
  // Read in the words Thozhan knows ("punjar" → "puncture"), but quote the customer's own words back.
  const words = canonical(spokenText);
  const text = words.text;
  const quotes: Record<string, string> = {};
  const danger = hearDanger(spokenText);
  const read = findService(text);
  const deniedServices = read.denied;
  const dangerQuote = danger.fire ?? danger.injury;
  const serviceMatch = dangerQuote ? { key: "sos" as ServiceKey, quote: dangerQuote } : read.match;
  let service = serviceMatch?.key ?? null;
  if (serviceMatch) quotes.service = serviceMatch.quote;
  const { match: familyMatch, ambiguous: ambiguousFamily } = findFamily(text);
  let family = familyMatch?.key ?? null;
  const familyWord = familyMatch?.quote ?? "";
  if (familyMatch) quotes.family = familyWord;
  if (!family && GENERIC_VEHICLE.test(text)) quotes.family = (GENERIC_VEHICLE.exec(text) ?? [""])[0];
  const vehicle = ambiguousFamily ? null : findVehicle(text, family ?? draft.family, garage) ?? (family ? null : findVehicle(text, null, garage));
  if (vehicle) { family = vehicle.family; quotes.vehicle = vehicle.quote; }
  // "Bike battery charge illa, start aagala": a petrol bike's battery, not an electric vehicle's charge.
  if (service === "ev-charging" && family && family !== "ev" && /battery|won'?t start|start aagala|not starting|பேட்டரி/i.test(text)) {
    service = "battery";
    quotes.service = (/battery|won'?t start|start aagala|not starting|பேட்டரி/i.exec(text) ?? [""])[0];
  }
  const svc = service ?? (draft.service && !deniedServices.includes(draft.service) ? draft.service : null);
  let evSwitched = false;
  if (svc === "ev-charging" && !ambiguousFamily) family = "ev";
  if (svc === "fuel" && !ambiguousFamily && (family ?? draft.family) === "ev") { service = "ev-charging"; evSwitched = true; }
  const answers: Answers = {};
  const finalService = service ?? svc;
  if (finalService) {
    const ctx: FormContext = { family: family ?? draft.family ?? "car", classId: vehicle?.choice.vehicleSubtype || draft.vehicle.vehicleSubtype || null };
    for (const q of shownQuestions(serviceSpecFor(finalService), {}, ctx)) {
      const found = hearAnswer(finalService, q, text, ctx);
      if (found) { answers[q.id] = found.value; quotes[q.id] = found.quote; }
    }
  }
  for (const key of Object.keys(quotes)) quotes[key] = words.said(quotes[key]);
  return { service, deniedServices, family, ambiguousFamily, familyWord: familyWord && !GENERIC_VEHICLE.test(familyWord) ? familyWord : "", vehicle, answers, quotes, highway: HIGHWAY.test(text), evSwitched,
    ...(dangerQuote ? { danger: { fire: Boolean(danger.fire), words: spokenText.trim() } } : {}),
    ...(!dangerQuote && "wrongFuel" in read ? { wrongFuel: true } : {}) };
}

/**
 * The recogniser's guesses, best first: which one makes sense for this request? On a noisy road "punch her in the
 * bike" may come first and "puncture in the bike" second. Each guess earns points for what Thozhan understands in
 * it (an answer to the question asked, a problem, a vehicle, answers); a later guess wins only with more points,
 * so when they make equal sense the recogniser's own first choice stands.
 */
export function bestReading(guesses: string[], draft: VoiceDraft, step: Step | null, garage: Vehicle[]): { text: string; index: number } {
  const texts = guesses.map((guess) => guess.trim());
  const sense = (text: string) => {
    if (!text) return -1;
    const heard = hear(text, draft, garage);
    let points = 0;
    if (step && understandReply(step, draft, text, garage)) points += 4;
    if (heard.service) points += 3;
    if (heard.family) points += 2;
    if (heard.vehicle) points += 1;
    points += Math.min(2, Object.keys(heard.answers).length);
    if (heard.ambiguousFamily) points -= 1;
    return points;
  };
  let index = 0;
  let best = sense(texts[0] ?? "");
  for (let i = 1; i < texts.length; i++) {
    const points = sense(texts[i]);
    if (points > best) { best = points; index = i; }
  }
  return { text: texts[index] ?? "", index };
}

export type Said = { line: L3 | "understood" | "evSwitch" | "safetyHighway"; urgent?: boolean; call?: string };

/** Adds what was heard to the draft. Returns the draft and what Thozhan should say about it. */
export function mergeHeard(draft: VoiceDraft, heard: Heard, via: Via): { draft: VoiceDraft; said: Said[] } {
  const next: VoiceDraft = { ...draft, answers: { ...draft.answers }, asked: { ...draft.asked }, sources: { ...draft.sources } };
  const said: Said[] = [];
  if ((heard.service && heard.service !== next.service) || (next.service && heard.deniedServices.includes(next.service))) {
    for (const id of Object.keys(next.answers)) delete next.sources[id];
    next.service = heard.service; next.answers = {}; next.asked = {}; next.pendingSwitch = null;
    if (heard.service) next.sources.service = { via, quote: heard.quotes.service };
    else delete next.sources.service;
  }
  if (heard.ambiguousFamily) {
    next.family = null; next.familyWord = ""; next.vehicle = clearedChoice("choose"); next.garageAsked = false; next.wantsName = false;
    delete next.sources.vehicle;
  } else if (heard.family && heard.family !== next.family) {
    next.family = heard.family; next.vehicle = clearedChoice("choose"); next.garageAsked = false; next.wantsName = false;
    next.sources.vehicle = { via, quote: heard.quotes.family };
  }
  if (heard.familyWord) next.familyWord = heard.familyWord;
  if (heard.vehicle) {
    next.vehicle = heard.vehicle.choice; next.garageAsked = true;
    next.sources.vehicle = { via: heard.vehicle.choice.vehicleSource === "garage" ? "garage" : via, quote: heard.vehicle.quote };
  }
  for (const [id, value] of Object.entries(heard.answers)) {
    next.answers[id] = value; next.sources[id] = { via, quote: heard.quotes[id] };
  }
  if (heard.danger) {
    // The technician reads the customer's own words, even when the danger came up later in the talk.
    if (!next.note.includes(heard.danger.words)) {
      const words = heard.danger.words.slice(0, 300);
      next.note = [next.note.slice(0, 498 - words.length), words].filter(Boolean).join(". ");
    }
    if (heard.danger.fire && !next.fire) { next.fire = true; said.push({ line: FIRE_LINE, urgent: true, call: "112" }); }
  }
  if (heard.service || heard.vehicle) said.push({ line: "understood" });
  if (heard.wrongFuel) said.push({ line: WRONG_FUEL_LINE });
  if (heard.evSwitched) said.push({ line: "evSwitch" });
  if (heard.highway) said.push({ line: "safetyHighway" });
  for (const [id, value] of Object.entries(heard.answers)) {
    const result = calloutFor(next, id, value);
    if (next.pendingSwitch?.question === id && !result?.switchTo) next.pendingSwitch = null;
    if (result?.switchTo) next.pendingSwitch = next.pendingSwitch ?? { question: id, value: Array.isArray(value) ? value[0] : value };
    else if (result) said.push({ line: result.line, urgent: result.urgent, call: result.call });
  }
  // "Call 112" is said before anything else.
  said.sort((a, b) => Number(Boolean(b.urgent)) - Number(Boolean(a.urgent)));
  return { draft: next, said };
}

/** The form's callout for an answer, as Thozhan says it, and whether it offers towing. */
export function calloutFor(draft: VoiceDraft, id: string, value: AnswerValue): { line: L3; switchTo?: "towing"; urgent: boolean; call?: string } | null {
  const q = questionOf(draft.service, id);
  if (!q?.callouts || !draft.service) return null;
  const values = Array.isArray(value) ? value : [value];
  const callout = q.callouts.find((c) => values.includes(c.when));
  if (!callout) return null;
  const line = CALLOUT_LINES[`${draft.service}.${id}.${callout.when}`] ?? { en: callout.text, tg: callout.text, ta: callout.text };
  return { line, switchTo: callout.switchTo, urgent: callout.tone === "red", call: callout.call };
}

/* ------------------------------------------------------------------ answering */

/** The buttons for a step; every label is the form's own. */
export function repliesFor(step: Step, draft: VoiceDraft, garage: Vehicle[], ui: { [key: string]: L3 }, lang: Lang): Reply[] {
  const family = draft.family;
  switch (step.kind) {
    case "service": return VOICE_SERVICES.map((k) => ({ v: k, label: serviceSpecFor(k).title, art: serviceSpecFor(k).art }));
    case "family": return FAMILIES.map((f) => ({ v: f, label: FAMILY_TITLES[f] }));
    case "garage": return [...garageForFamily(garage, family!).slice(0, 3).map((v, i) => ({ v: String(v.id), label: `${v.make} ${v.model}`, main: i === 0 })), { v: "other", label: ui.differentOne[lang] }];
    case "brand": return [...brandsFor(family!).filter((b) => b.popular).slice(0, 7).map((b) => ({ v: b.id, label: b.short })), { v: "other", label: ui.notListed[lang] }];
    case "model": {
      const models = catalogFor(family!).filter((m) => m.brandId === draft.vehicle.catalogBrandId);
      const top = [...models.filter((m) => m.popular), ...models.filter((m) => !m.popular && m.status === "sale")].slice(0, 7);
      return [...top.map((m) => ({ v: m.id, label: m.model })), { v: "other", label: ui.otherModel[lang] }];
    }
    case "class": return classesFor(family!).map((c) => ({ v: c.id, label: c.label }));
    case "question": {
      const q = questionOf(draft.service, step.id)!;
      const ctx = contextOf(draft);
      const options = optionsFor(q, ctx).map((o, i) => ({ v: o.v, label: o.label, danger: o.danger, main: !q.multi && i === 0 && !o.danger }));
      if (q.extra) options.push({ v: q.extra.v, label: q.extra.label, danger: false, main: false });
      if (q.optional && !q.multi) options.push({ v: "__skip", label: ui.skip[lang], danger: false, main: false });
      return options;
    }
    case "switch": return [{ v: "yes", label: ui.switchYes[lang], main: true }, { v: "no", label: ui.switchNo[lang] }];
    case "location": return [{ v: "yes", label: ui.yesHere[lang], main: true }, { v: "map", label: ui.onMap[lang] }];
    case "drop": return [{ v: "map", label: ui.onMap[lang], main: true }];
    case "landmark": return [{ v: "none", label: ui.noLandmark[lang] }];
    default: return [];
  }
}

export const isMulti = (step: Step, draft: VoiceDraft) => step.kind === "question" && Boolean(questionOf(draft.service, step.id)?.multi);

export type Applied = { draft: VoiceDraft; said: Said[]; switched?: boolean };

/** A tapped or recognised answer, applied the way the form would apply it. */
export function applyReply(draft: VoiceDraft, step: Step, value: AnswerValue, garage: Vehicle[], via: Via, quote?: string): Applied {
  const next: VoiceDraft = { ...draft, answers: { ...draft.answers }, asked: { ...draft.asked }, sources: { ...draft.sources } };
  const one = Array.isArray(value) ? value[0] : value;
  switch (step.kind) {
    case "service":
      next.service = one as ServiceKey; next.answers = {}; next.asked = {}; next.sources.service = { via, quote };
      if (one === "ev-charging" && next.family !== "ev") { next.family = "ev"; next.vehicle = clearedChoice("choose"); next.garageAsked = false; }
      return { draft: next, said: [] };
    case "family":
      next.family = one as VehicleFamily; next.vehicle = clearedChoice("choose"); next.garageAsked = false; next.wantsName = false; next.familyWord = "";
      if (next.service === "fuel" && one === "ev") { next.service = "ev-charging"; next.answers = {}; return { draft: next, said: [{ line: "evSwitch" }] }; }
      return { draft: next, said: [] };
    case "garage": {
      next.garageAsked = true;
      if (one.startsWith("model:") || one.startsWith("brand:")) return applyReply(next, { kind: one.startsWith("model:") ? "model" : "brand" }, one.slice(6), garage, via, quote);
      const vehicle = garage.find((v) => String(v.id) === one);
      if (vehicle) { next.vehicle = choiceFromGarage(vehicle, next.family!); next.sources.vehicle = { via: "garage" }; }
      return { draft: next, said: [] };
    }
    case "brand": {
      if (one === "other") { next.wantsName = true; return { draft: next, said: [] }; }
      const brand = CATALOG_BRANDS.find((b) => b.id === one);
      if (brand) { next.vehicle = { ...clearedChoice("choose"), catalogBrandId: brand.id, vehicleBrand: brand.name }; next.sources.vehicle = { via, quote }; }
      return { draft: next, said: [] };
    }
    case "model": {
      if (one === "other") { next.wantsName = true; return { draft: next, said: [] }; }
      const model = VEHICLE_CATALOG.find((m) => m.id === one);
      if (model) { next.vehicle = choiceFromCatalog(model, next.family!); next.sources.vehicle = { via, quote }; }
      return { draft: next, said: [] };
    }
    case "name":
      next.vehicle = manualChoice(String(one), next.vehicle.vehicleBrand || ""); next.wantsName = false; next.sources.vehicle = { via, quote: String(one) };
      return { draft: next, said: [] };
    case "class":
      next.vehicle = { ...next.vehicle, vehicleSubtype: one };
      return { draft: next, said: [] };
    case "switch": {
      next.pendingSwitch = null;
      if (one === "yes") { next.service = "towing"; next.answers = {}; next.asked = {}; next.sources.service = { via }; return { draft: next, said: [], switched: true }; }
      delete next.answers[step.question];
      return { draft: next, said: [] };
    }
    case "question": {
      if (one === "__skip") { next.asked[step.id] = true; return { draft: next, said: [] }; }
      const q = questionOf(next.service, step.id);
      next.answers[step.id] = q?.multi ? (Array.isArray(value) ? value : [one]) : one;
      next.asked[step.id] = true;
      next.sources[step.id] = { via, quote };
      const result = calloutFor(next, step.id, next.answers[step.id]);
      if (result?.switchTo) { next.pendingSwitch = { question: step.id, value: one }; return { draft: next, said: [] }; }
      return { draft: next, said: result ? [{ line: result.line, urgent: result.urgent, call: result.call }] : [] };
    }
    case "location":
      if (one === "yes") next.located = true;
      return { draft: next, said: [] };
    case "drop":
      next.dropAsked = true; if (one !== "map") next.dropText = String(one);
      return { draft: next, said: [] };
    case "landmark":
      next.landmarkAsked = true; if (one !== "none") next.landmark = String(one).slice(0, 120);
      return { draft: next, said: [] };
    default:
      return { draft: next, said: [] };
  }
}

/** Little words before the answer: "hmm yes", "that's right". */
const FILLER = /^(?:(?:h+m+|u+m+|uh+|ah+|oh|well|that['’]?s|that is|it['’]?s|it is|athu|adhu)[\s,.]+)+/i;
const NOT_HERE = /\b(?:not|wrong|incorrect|illa\w*|ille|thappu|isn['’]?t|vera (?:edam|idam|place))\b|இல்ல|தப்பு/i;

const NOBODY = /^(?:(?:no|nope|illa)[\s,.]+)?(?:(?:nobody|no ?one|none)(?:\s+(?:is|was|are|got|hurt|injured|inside|here|there|else|at all|of us|sir|anna|bro))*|yaar(?:um|ukkum) ?(?:adi ?|kaayam ?|onnum ?)?(?:illa\w*|ille))[\s.!]*$|யார(?:ும்|ுக்கும்)\s+(?:\S+\s+)?இல்ல/i;
const ALL_WELL = /^(?:(?:no|nope|illa)[\s,.]+)?(?:every(?:one|body)|all(?: of us)?|we|i|i['’]?m|we['’]?re|ellaarum|ellarum|naanga|naan)(?:['’]?(?:s|re)|\s+(?:is|am|are|all|both|of us|feeling|quite|just|perfectly|totally))*\s+(?:ok|okay|fine|safe|alright|all right|nalla\w*)(?:\s+(?:here|now|sir|anna|bro|irukk\w*|dhaan|thanks|thank you))*[\s.!]*$|எல்லா\S*\s+(?:நல்லா|பத்திரமா|சேஃப்)/i;
const NOT_ALL = /\bnot\b|n['’]t\b|\bbut\b|\bexcept\b|\baana\b|ஆனா/i;
/** "Everyone is okay", "yes, my wife": who is hurt or stuck inside. Only a clear "no" is taken as no. */
function peopleReply(text: string, hurt: boolean): "yes" | "no" | null {
  if (NOT_SURE.test(text) || NOT_ALL.test(text)) return null;
  if (NOBODY.test(text) || (hurt && ALL_WELL.test(text))) return "no";
  if (/^(?:no|nope|illa|illai|இல்ல|இல்லை)(?:[\s,.!]+(?:no|illa|sir|anna|bro|thanks|thank you|இல்ல|இல்லை|சார்|அண்ணா))*[\s.!]*$/i.test(text)) return "no";
  return YES.test(text) ? "yes" : null;
}

/** "Both", "all four", "both front": the tyres named together. "Both" of a car's four tyres is not clear. */
function severalTyres(text: string, tyres: string[]): string[] | null {
  const both = /\bboth\b|\b(?:rendum|rendu(?:m| tyre(?:um)?)|irandum)\b|ரெண்டும்|இரண்டும்|ரெண்டு/i.test(text);
  if (/\b(?:all|four|ellaam\w*|naalum|naalu)\b|எல்லா|நாலு/i.test(text)) return tyres;
  if (!both) return null;
  if (tyres.length === 2) return tyres;
  const side = /front|munna|முன்/i.test(text) ? "f" : /back|rear|pinna|பின்/i.test(text) ? "r" : null;
  return side ? tyres.filter((v) => v.startsWith(side)) : null;
}

/** When the amount asked for isn't one we bring, what we can bring. */
export function amountsLine(step: Step | null, draft: VoiceDraft, text: string): L3 | null {
  if (step?.kind !== "question" || !LITRE_QUESTIONS.has(`${draft.service}.${step.id}`)) return null;
  if (!/\d|\bfull\b|tank|rupee|rubai|roova|litre|liter|ஃபுல்|ரூபா|லிட்டர்/i.test(text) && amountIn(text) == null) return null;
  const list = optionsFor(questionOf(draft.service, step.id)!, contextOf(draft)).map((o) => o.v);
  const join = (or: string) => list.length > 1 ? `${list.slice(0, -1).join(", ")} ${or} ${list[list.length - 1]}` : list[0];
  return { en: `We can bring ${join("or")} litres.`, tg: `${join("illa")} litre kondu varalaam.`, ta: `${join("அல்லது")} லிட்டர் கொண்டு வரலாம்.`, say: `${join("இல்ல")} லிட்டர் கொண்டு வரலாம்.` };
}

/** A spoken or typed answer to the current step, if the words make it clear. */
export function understandReply(step: Step, draft: VoiceDraft, text: string, garage: Vehicle[]): { value: AnswerValue; quote?: string } | null {
  const raw = text.trim();
  if (!raw) return null;
  // Answers are read in the words Thozhan knows; names, places and landmarks are kept exactly as said.
  const words = canonical(raw);
  const keepAsSaid = step.kind === "name" || step.kind === "drop" || step.kind === "landmark" || step.kind === "brand" || step.kind === "model";
  const t = keepAsSaid ? raw : words.text;
  switch (step.kind) {
    case "service": case "family": {
      const { match: m } = step.kind === "service" ? findService(t) : findFamily(t);
      return m ? { value: m.key, quote: words.said(m.quote) } : null;
    }
    case "garage": {
      const mine = garageForFamily(garage, draft.family!);
      if (YES.test(t) && mine[0]) return { value: String(mine[0].id) };
      const named = findVehicle(t, draft.family, mine, { lenient: true });
      if (named?.choice.vehicleSource === "garage") return { value: String(named.choice.garageVehicleId) };
      // "No, Honda Shine": a different vehicle, named straight away.
      const other = findVehicle(t, draft.family, [], { lenient: true });
      if (other?.choice.catalogModelId) return { value: `model:${other.choice.catalogModelId}`, quote: t };
      if (other?.choice.catalogBrandId) return { value: `brand:${other.choice.catalogBrandId}`, quote: t };
      return NO.test(t) ? { value: "other" } : null;
    }
    case "brand": case "model": {
      const found = findVehicle(t, draft.family, [], { lenient: true });
      if (!found) return null;
      if (step.kind === "brand") return { value: found.choice.catalogBrandId || "", quote: t };
      return found.choice.catalogModelId ? { value: found.choice.catalogModelId, quote: t } : null;
    }
    case "name": return { value: t.slice(0, 80), quote: t };
    case "class": {
      const c = classesFor(draft.family!).find((entry) => new RegExp(`\\b${entry.label.split(/[ /]/)[0]}`, "i").test(t));
      return c ? { value: c.id, quote: t } : null;
    }
    case "switch": return YES.test(t) ? { value: "yes" } : NO.test(t) ? { value: "no" } : null;
    case "question": {
      const q = questionOf(draft.service, step.id);
      if (!q || !draft.service) return null;
      const found = hearAnswer(draft.service, q, t, contextOf(draft));
      if (found) return { value: found.value, quote: words.said(found.quote) };
      if ((q.id === "hurt" || q.id === "inside") && /^[^\s,.!?]+[,.!?]*$/u.test(t)) {
        if (YES.test(t)) return { value: "yes", quote: t };
        if (NO.test(t)) return { value: "no", quote: t };
      }
      if (q.id === "hurt" || q.id === "inside") {
        const value = peopleReply(t, q.id === "hurt");
        if (value) return { value, quote: raw };
      }
      if (LITRE_QUESTIONS.has(`${draft.service}.${q.id}`)) {
        const n = amountIn(raw);
        const option = n == null ? null : optionsFor(q, contextOf(draft)).find((o) => Number(o.v) === n);
        if (option) return { value: option.v, quote: raw };
      }
      if (q.kind === "tyres") {
        const several = severalTyres(raw, optionsFor(q, contextOf(draft)).map((o) => o.v));
        if (several) return { value: several, quote: raw };
      }
      const byLabel = [...optionsFor(q, contextOf(draft)), ...(q.extra ? [q.extra] : [])].find((o) => o.label.toLowerCase() === t.toLowerCase());
      if (byLabel) return { value: q.multi ? [byLabel.v] : byLabel.v, quote: t };
      if (q.optional && SKIP.test(t)) return { value: "__skip" };
      return null;
    }
    case "location": {
      const plain = t.replace(FILLER, "");
      if (YES.test(plain) || /^(?:inga|here|இங்க\S*)(?=$|[\s,.!?])/i.test(plain)) return { value: "yes" };
      return NO.test(plain) || NOT_HERE.test(plain) ? { value: "map" } : null;
    }
    // "I don't know": the map helps them choose.
    case "drop": return NOT_SURE.test(t) ? { value: "map" } : { value: t.slice(0, 160), quote: t };
    case "landmark": {
      if (SKIP.test(t) || NOT_SURE.test(t)) return { value: "none" };
      const place = t.replace(/^(?:yes|yeah|ok(?:ay)?|aamaa?|ஆமா(?:ம்)?)[\s,.]+(?:there(?:['’]s| is)\s+)?/i, "").trim();
      return place && !YES.test(place) ? { value: place.slice(0, 120), quote: place } : null;
    }
    default: return null;
  }
}

/* ------------------------------------------------------------------ the AI step */

/** What the server-side model may return; every value is checked against the form before use. */
export type AiResult = { service?: string; family?: string; brand?: string; model?: string; answers?: Record<string, unknown>; landmark?: string; drop?: string };

/** The questions the AI may answer, with the form's own options, for the server to constrain the model. */
export function aiContext(draft: VoiceDraft, service: ServiceKey | null) {
  const svc = service ?? draft.service;
  const ctx = contextOf(draft);
  return {
    services: VOICE_SERVICES.map((k) => ({ id: k, title: serviceSpecFor(k).title })),
    families: FAMILIES,
    service: svc,
    family: draft.family,
    questions: svc ? serviceSpecFor(svc).questions.filter((q) => q.kind !== "fuelcalc").map((q) => ({
      id: q.id, label: q.label, multi: Boolean(q.multi), options: [...optionsFor(q, ctx), ...(q.extra ? [q.extra] : [])].map((o) => ({ v: o.v, label: o.label })),
    })) : [],
  };
}

/** Folds a checked AI reading into the draft, only where the words alone left a gap. */
export function mergeAiWithFeedback(draft: VoiceDraft, ai: AiResult, garage: Vehicle[], deniedServices: ServiceKey[] = [], ambiguousFamily = false): { draft: VoiceDraft; said: Said[] } {
  const heard: Heard = { service: null, deniedServices: [], family: null, familyWord: "", vehicle: null, answers: {}, quotes: {}, highway: false, evSwitched: false };
  if (!draft.service && ai.service && (VOICE_SERVICES as string[]).includes(ai.service) && !deniedServices.includes(ai.service as ServiceKey)) heard.service = ai.service as ServiceKey;
  if (!ambiguousFamily && !draft.family && ai.family && (FAMILIES as string[]).includes(ai.family)) heard.family = ai.family as VehicleFamily;
  if (!ambiguousFamily && !hasVehicle(draft.vehicle) && (ai.brand || ai.model)) {
    const found = findVehicle(`${ai.brand ?? ""} ${ai.model ?? ""}`, heard.family ?? draft.family, garage, { lenient: true });
    if (found) { heard.vehicle = found; heard.family = found.family; }
  }
  const service = heard.service ?? draft.service;
  if (service && ai.answers && typeof ai.answers === "object") {
    const ctx: FormContext = { family: heard.family ?? draft.family ?? "car", classId: heard.vehicle?.choice.vehicleSubtype || draft.vehicle.vehicleSubtype || null };
    for (const q of shownQuestions(serviceSpecFor(service), draft.answers, ctx)) {
      if (hasAnswer(draft.answers, q.id)) continue;
      const raw = ai.answers[q.id];
      const allowed = new Set([...optionsFor(q, ctx), ...(q.extra ? [q.extra] : [])].map((o) => o.v));
      if (q.multi && Array.isArray(raw)) { const values = raw.map(String).filter((v) => allowed.has(v)); if (values.length) heard.answers[q.id] = values; }
      else if (!q.multi && typeof raw === "string" && allowed.has(raw)) heard.answers[q.id] = raw;
    }
  }
  const merged = mergeHeard(draft, heard, "ai");
  let next = merged.draft;
  if (!next.landmark && typeof ai.landmark === "string" && ai.landmark.trim()) next = { ...next, landmark: ai.landmark.trim().slice(0, 120) };
  if (!next.dropText && typeof ai.drop === "string" && ai.drop.trim()) next = { ...next, dropText: ai.drop.trim().slice(0, 160) };
  return { draft: next, said: merged.said };
}

export function mergeAi(draft: VoiceDraft, ai: AiResult, garage: Vehicle[]): VoiceDraft {
  return mergeAiWithFeedback(draft, ai, garage).draft;
}

/* ------------------------------------------------------------------ handing over to the form */

export type Place = { address: string; lat: number; lng: number; placeId?: string | null };

/**
 * The request form's own saved state, filled in: the form opens on its Confirm step (or its
 * location step for towing, or when no location was found) and sends the request as it always does.
 */
/** The request form's saved state for this draft. accountId: the signed-in customer (no customer, no saved draft). */
export function formHandoff(draft: VoiceDraft, place: Place | null, { atLocation = false, accountId = null as string | number | null } = {}) {
  const service = draft.service!;
  const family = draft.family!;
  const v = draft.vehicle;
  const formData = {
    vehicleType: family, vehicleSubtype: v.vehicleSubtype || "", vehicleBaseSubtype: v.vehicleBaseSubtype || "", vehicleModel: v.vehicleModel || "",
    vehicleBrand: v.vehicleBrand || "", vehicleTab: v.vehicleTab || (v.vehicleSource === "garage" ? "garage" : "choose"), vehicleSource: v.vehicleSource || "",
    garageVehicleId: v.garageVehicleId ?? null, catalogBrandId: v.catalogBrandId ?? null, catalogModelId: v.catalogModelId ?? null, manualName: v.manualName || "",
    plate: v.plate || "", saveToGarage: true,
    location: place?.address ?? "", locationLat: place?.lat, locationLng: place?.lng,
    locationCoordinates: place ? { lat: place.lat, lng: place.lng } : undefined,
    locationPlaceId: place?.placeId ?? null,
    locationPlace: place ? { address: place.address, formatted_address: place.address, lat: place.lat, lng: place.lng, placeId: place.placeId ?? null } : null,
    dropLocation: draft.dropText || "",
    name: "", phone: "", email: "", details: "", selectedTechnicianId: null,
    answers: draft.answers, landmark: draft.landmark, note: draft.note, attachments: [], channel: "voice",
  };
  const currentStep = atLocation || service === "towing" || !place ? 2 : 3;
  return {
    path: `/request-service/${service}/${family}`,
    storageKey: requestDraftKey(accountId, service, family),
    saved: { formData, currentStep },
  };
}
