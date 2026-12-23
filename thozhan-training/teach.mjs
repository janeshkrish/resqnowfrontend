// Turns the lessons into teaching sentences: fills in vehicles, adds the noise of a road and of the phone's recogniser,
// and writes them as numbers with the app's own code (featuresOf).
//   node thozhan-training/teach.mjs <out folder> [copies] [--real <lessons.jsonl from the server>]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { withApp } from "./load.mjs";
import { NOTHING, OPEN } from "./lessons-open.mjs";
import { NOT_LESSONS, numberLessons, OTHER_THINGS } from "./lessons-made.mjs";
import { ALIKE, DONT_KNOW, NOT_AN_ANSWER, REPLY } from "./lessons-reply.mjs";

const NONE = {};   // said to a question but fits none of its options
for (const more of [NOT_LESSONS, numberLessons()]) for (const [q, options] of Object.entries(more)) for (const [v, lines] of Object.entries(options)) {
  if (v) REPLY[q][v] = [...new Set([...REPLY[q][v], ...lines])];
  else NONE[q] = lines;
}

const out = process.argv[2];
const COPIES = Number(process.argv[3]) || 40;
const realFile = process.argv.includes("--real") ? process.argv[process.argv.indexOf("--real") + 1] : null;
if (!out) throw new Error("Where should the teaching sentences go?");
mkdirSync(out, { recursive: true });
let seed = 20261223;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rnd() * list.length)];
const chance = (p) => rnd() < p;

const TAMIL = /[஀-௿]/;
const ENGLISH = /\b(the|is|has|my|to|of|for|not|won't|can't|need|i|a|an|in|on|it|with|please|from|and|we|no|cannot|does|will|are|was|got|someone|take|send)\b/;
const VEHICLES = {
  bike: ["bike", "bike", "bike", "scooty", "scooter", "two wheeler", "motorcycle", "motor bike", "baik"],
  car: ["car", "car", "car", "car", "kaar", "four wheeler", "taxi car"],
  commercial: ["lorry", "lorry", "truck", "tempo", "van", "mini truck", "bus", "load van", "goods vehicle", "laari"],
  ev: ["electric scooter", "electric bike", "electric car", "ev", "ev car", "ev scooter", "ev bike", "e scooter"],
  "": ["vandi", "vandi", "vandi", "vehicle", "vaaganam"],
};
/** Tamil script: plain, "in", "for", "the ... (object)". */
const TA = {
  bike: [["பைக்", "பைக்ல", "பைக்குக்கு", "பைக்க"], ["ஸ்கூட்டி", "ஸ்கூட்டில", "ஸ்கூட்டிக்கு", "ஸ்கூட்டிய"], ["ஸ்கூட்டர்", "ஸ்கூட்டர்ல", "ஸ்கூட்டருக்கு", "ஸ்கூட்டர"], ["டூ வீலர்", "டூ வீலர்ல", "டூ வீலருக்கு", "டூ வீலர"]],
  car: [["கார்", "கார்ல", "காருக்கு", "கார"], ["காரு", "காருல", "காருக்கு", "காரை"]],
  commercial: [["லாரி", "லாரில", "லாரிக்கு", "லாரிய"], ["வேன்", "வேன்ல", "வேனுக்கு", "வேன"], ["டெம்போ", "டெம்போல", "டெம்போக்கு", "டெம்போவ"], ["டிரக்", "டிரக்ல", "டிரக்குக்கு", "டிரக்க"]],
  ev: [["எலக்ட்ரிக் ஸ்கூட்டர்", "எலக்ட்ரிக் ஸ்கூட்டர்ல", "எலக்ட்ரிக் ஸ்கூட்டருக்கு", "எலக்ட்ரிக் ஸ்கூட்டர"], ["எலக்ட்ரிக் பைக்", "எலக்ட்ரிக் பைக்ல", "எலக்ட்ரிக் பைக்குக்கு", "எலக்ட்ரிக் பைக்க"], ["எலக்ட்ரிக் கார்", "எலக்ட்ரிக் கார்ல", "எலக்ட்ரிக் காருக்கு", "எலக்ட்ரிக் கார"]],
  "": [["வண்டி", "வண்டில", "வண்டிக்கு", "வண்டிய"], ["வாகனம்", "வாகனத்துல", "வாகனத்துக்கு", "வாகனத்த"]],
};
const TA_END = { "": 0, la: 1, ku: 2, a: 3 };
const TG_END = { la: [" la", " la", "-la", "la", " le"], ku: [" ku", " ku", "-ku", "ku", "ukku"], a: [" ah", "-a", "ya", " a"] };
const FRONT = { tg: ["anna ", "sir ", "hello ", "hello sir ", "hello anna ", "bro ", "akka ", "ayyo ", "sir sir ", "anna anna ", "hmm ", "aah ", "seekiram ", "hey resqnow ", "oru nimisham "], en: ["hello ", "hi ", "sir ", "please help ", "excuse me ", "hello sir ", "um ", "so ", "listen ", "hey "], ta: ["அண்ணா ", "சார் ", "ஹலோ ", "ஐயோ "] };
const BACK = { tg: [" anna", " sir", " bro", " seekiram vaanga", " help pannunga", " highway la", " road la", " udane vaanga", " konjam paarunga", " ippo", " inga", " enna panradhu", " signal kitta", " nu nenaikiren"], en: [" please", " sir", " please help", " please come fast", " on the highway", " near the signal", " right now", " can you help", " i think"], ta: [" அண்ணா", " சார்", " சீக்கிரம் வாங்க", " கொஞ்சம் வாங்க"] };
const STORY = { tg: "office ku poitu irundhen|veetuku poitu irundhen|temple ku vandhen|family oda poitu iruken|oorukku poitu irukom|naanga ooty ku poitu irukom|ippo dhaan paathen|kaalai la irundhu ippadi dhaan|kalyanathuku poitu iruken|kovil kitta iruken|naan salem pakkam iruken|bypass la iruken|veetu munnadi iruku|parking la iruku".split("|"), en: "i was going to work and|we are on the way home and|i am travelling with my family and|i just noticed that|we are near salem and|i am on the bypass and|it is parked at home and|since this morning|i came out of the temple and".split("|"), ta: "ஆபீஸுக்கு போயிட்டு இருந்தேன்|வீட்டுக்கு போயிட்டு இருந்தேன்|குடும்பத்தோட போறேன்|ஊருக்கு போயிட்டு இருக்கோம்|கோவில் கிட்ட இருக்கேன்".split("|") };
const SWAPS = [["aa", "a"], ["a", "aa"], ["ee", "i"], ["i", "ee"], ["oo", "u"], ["u", "oo"], ["th", "t"], ["t", "th"], ["dh", "d"], ["d", "dh"], ["zh", "l"], ["v", "w"], ["k", "kk"], ["kk", "k"], ["ch", "s"], ["uch", "ich"], ["iru", "iri"], ["ai", "e"], ["gu", "ku"], ["iduchu", "iruchu"], ["iruchu", "idichu"], ["maatu", "matte"], ["ur", "r"]];

/** One spelling slip, the way people type Tanglish or a recogniser mishears a word. */
function slip(word) {
  if (word.length < 4 || TAMIL.test(word)) return word;
  if (chance(0.75)) {
    const [from, to] = pick(SWAPS);
    const at = word.indexOf(from, 1);
    return at > 0 ? word.slice(0, at) + to + word.slice(at + from.length) : word;
  }
  const at = 1 + Math.floor(rnd() * (word.length - 1));
  const letter = "aeiounrlktdmpsv"[Math.floor(rnd() * 15)];
  return chance(0.4) ? word.slice(0, at) + word.slice(at + 1) : chance(0.5) ? word.slice(0, at) + letter + word.slice(at) : word.slice(0, at) + letter + word.slice(at + 1);
}
function road(text, lang, { short = false } = {}) {
  let words = text.split(" ").map((word) => (chance(0.13) ? slip(word) : word));
  if (words.length > 4 && chance(0.1)) words.splice(Math.floor(rnd() * words.length), 1);
  if (words.length > 3 && chance(0.05)) { const i = Math.floor(rnd() * (words.length - 1)); [words[i], words[i + 1]] = [words[i + 1], words[i]]; }
  let line = words.join(" ");
  if (!short && chance(0.14)) line = `${pick(STORY[lang])} ${line}`;
  if (chance(short ? 0.12 : 0.28)) line = pick(FRONT[lang]) + line;
  if (chance(short ? 0.12 : 0.28)) line += pick(BACK[lang]);
  return line;
}

await withApp(async (load) => {
  const { featuresOf, BUCKETS, ABOUT_WHAT_HAPPENED } = await load("/src/lib/voice/understanding.ts");
  const engine = await load("/src/lib/voice/engine.ts");
  const { VEHICLE_CATALOG } = await load("/src/data/indianVehicles.ts");
  const { normalize } = await load("/src/lib/voice/words.ts");
  const { optionsFor } = await load("/src/lib/requestForm.ts");
  for (const model of VEHICLE_CATALOG.filter((m) => m.popular && /^[a-z][a-z0-9 ]{3,}$/i.test(m.model))) {
    const family = model.evClass ? "ev" : model.family;
    if (VEHICLES[family] && !/^(ace|punch|super|classic|city|dream|access|magic)/i.test(model.model)) (VEHICLES[`${family}+`] ??= []).push(model.model.toLowerCase());
  }

  const SERVICES = engine.VOICE_SERVICES.filter((k) => OPEN[k]);
  const heads = [{ name: "service", options: ["", ...SERVICES] }, { name: "family", options: ["", ...engine.FAMILIES] }];
  const contexts = [""];
  for (const [name, options] of Object.entries(REPLY)) {
    const [service, id] = name.split(".");
    const q = engine.questionOf(service, id);
    if (!q || q.first) throw new Error(`The form has no question ${name} the model may answer`);
    const real = new Set([...engine.FAMILIES.flatMap((family) => optionsFor(q, { family, classId: null })), ...(q.extra ? [q.extra] : [])].map((o) => o.v));
    for (const v of Object.keys(options)) if (!real.has(v)) throw new Error(`${name} has no answer "${v}"`);
    for (const v of real) if (!options[v]) throw new Error(`No lesson for ${name} = "${v}"`);
    heads.push({ name, options: ["", ...Object.keys(options)] });
    contexts.push(name);
  }

  // The exam must never be taught: anything that is nearly one of its sentences is left out.
  const exam = JSON.parse(readFileSync(new URL("./exam.json", import.meta.url), "utf8"));
  const EVERYDAY = /^(bike|car|lorry|scooty|scooter|vandi|en|my|the|a|is|la|ku|ah|anna|sir|and|in|on|of|it|i|paik|kaar|kar|vanti|laari|skuutti|skuuttar)$/;
  const core = (text) => new Set(normalize(text).split(" ").filter((w) => w && !EVERYDAY.test(w)));
  const examCores = [...exam.open.map(([said]) => ["open", core(said)]), ...exam.reply.map(([service, , id, said]) => [`${service}.${id}`, core(said)])];
  let leftOut = 0;
  const tooClose = (where, text) => {
    const mine = core(text.replace(/\{[^}]*\}/g, " "));
    const hit = mine.size > 0 && examCores.some(([place, theirs]) => {
      if (place !== where || theirs.size < 2) return false;
      const both = [...mine].filter((w) => theirs.has(w)).length;
      return both / (mine.size + theirs.size - both) >= 0.7;
    });
    if (hit) leftOut++;
    return hit;
  };

  const fill = (line) => {
    let family = "";
    const slot = /\{([vVeE])(?:\.(\w+))?\}/g;
    const has = [...line.matchAll(slot)];
    if (has.length) {
      const electric = /[eE]/.test(has[0][1]);
      const r = rnd();
      family = electric ? "ev" : r < 0.33 ? "bike" : r < 0.66 ? "car" : r < 0.78 ? "commercial" : r < 0.82 ? "ev" : "";
    }
    const english = ENGLISH.test(line);
    const words = VEHICLES[`${family}+`] && chance(0.22) ? VEHICLES[`${family}+`] : VEHICLES[family];
    const word = pick(words), form = pick(TA[family]);
    const owner = english ? pick(["my ", "my ", "my ", "the ", "our ", ""]) : pick(["", "", "en ", "en ", "ennoda ", "enga ", "namma "]);
    const text = line.replace(slot, (_, kind, end = "") => (/[VE]/.test(kind) ? (chance(0.3) ? "என் " : "") + form[TA_END[end]] : `${owner}${word}${end ? pick(TG_END[end]) : ""}`));
    return { text: text.replace(/\s+/g, " ").trim(), family, lang: TAMIL.test(line) ? "ta" : english ? "en" : "tg" };
  };

  const rows = [];   // [text, context, service label, family label, reply label, lesson number]
  const add = (text, context, labels, lesson) => rows.push([text, context, ...labels, lesson]);
  let lessons = 0;
  for (const [service, list] of [...Object.entries(OPEN), ["", NOTHING]]) {
    const label = service ? SERVICES.indexOf(service) + 1 : 0;
    const copies = Math.round((service ? COPIES * 85 : COPIES * 260) / list.length);
    for (const line of list) {
      if (tooClose("open", line)) continue;
      const lesson = lessons++;
      for (let i = 0; i < copies; i++) {
        const { text, family, lang } = fill(line);
        // "charge theernduchu" alone: the form makes it an EV by itself, so nothing is taught about the vehicle.
        const fam = service === "ev-charging" && !family ? -1 : ["", ...engine.FAMILIES].indexOf(family);
        add(road(text, lang), 0, [label, fam, -1], lesson);
      }
    }
  }
  // Everyday trouble with things that are not vehicles. A whole thing is one lesson, so it is kept back as a whole.
  const rare = [];
  for (const [, list] of OTHER_THINGS) {
    const lesson = lessons++;
    rare.push(lesson);
    for (const line of list) if (!tooClose("open", line)) for (let i = 0; i < Math.round(COPIES / 8); i++) add(road(line, ENGLISH.test(line) ? "en" : "tg"), 0, [0, 0, -1], lesson);
  }
  const alike = (a, b) => a === b || ALIKE.some((group) => group.includes(a) && group.includes(b));
  for (const [name, options] of Object.entries(REPLY)) {
    const context = contexts.indexOf(name);
    Object.keys(options).forEach((v, o) => {
      const copies = Math.max(4, Math.round(COPIES * 10 / options[v].length));
      for (const line of options[v]) {
        if (tooClose(name, line)) continue;
        const lesson = lessons++;
        const lang = TAMIL.test(line) ? "ta" : ENGLISH.test(line) ? "en" : "tg";
        for (let i = 0; i < copies; i++) add(road(line, lang, { short: true }), context, [-1, -1, o + 1], lesson);
      }
    });
    for (const line of NONE[name] ?? []) { const lesson = lessons++; for (let i = 0; i < COPIES / 12; i++) add(road(line, TAMIL.test(line) ? "ta" : "tg", { short: true }), context, [-1, -1, 0], lesson); }
    const others = Object.entries(REPLY).filter(([other]) => !alike(name, other)).flatMap(([, opts]) => Object.values(opts).flat()).filter((line) => line.split(" ").length > 1 && !DONT_KNOW.has(line));
    // Another problem altogether, said while this question is open, is no answer to it either.
    if (!ABOUT_WHAT_HAPPENED.includes(name)) for (const [other, list] of Object.entries(OPEN)) {
      if (other === name.split(".")[0] || other === "sos") continue;
      if (other === "towing" && ["ev-charging.plan", "mechanical.help"].includes(name)) continue;   // "take it to the garage" is an answer there
      const lesson = lessons++;
      for (let i = 0; i < COPIES / 3; i++) { const { text, lang } = fill(pick(list)); add(road(text, lang), context, [-1, -1, 0], lesson); }
    }
    for (const line of NOT_AN_ANSWER) { const lesson = lessons++; for (let i = 0; i < COPIES / 12; i++) add(road(line, TAMIL.test(line) ? "ta" : "tg", { short: true }), context, [-1, -1, 0], lesson); }
    for (let i = 0; i < COPIES * 5; i++) add(road(pick(others), "tg", { short: true }), context, [-1, -1, 0], lessons++);
  }

  // What customers really said ("Help Thozhan learn"). One conversation is one lesson, so it is kept back as a whole.
  // Lessons that Thozhan got wrong or missed are only used after a person has checked them and set ready to true.
  if (realFile) {
    const real = readFileSync(realFile, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
    const numbers = new Map();
    let used = 0;
    for (const { talk, asked, said, answer, ready } of real) {
      const at = asked ? contexts.indexOf(asked) : 0;
      const label = asked ? heads.find((h) => h.name === asked)?.options.indexOf(answer) ?? -1 : SERVICES.indexOf(answer) + 1;
      if (!ready || at < 0 || label < 1 || tooClose(asked || "open", said)) continue;
      if (!numbers.has(talk)) numbers.set(talk, lessons++);
      const lang = TAMIL.test(said) ? "ta" : ENGLISH.test(said) ? "en" : "tg";
      // The vehicle is left out: people often name it later, so the sentence itself may not say it.
      for (let i = 0; i < 8; i++) add(i ? road(said, lang, { short: true }) : said, at, asked ? [-1, -1, label] : [label, -1, -1], numbers.get(talk));
      used++;
    }
    console.log(`${used} of ${real.length} real sentences used; ${real.filter((l) => !l.ready).length} wait for a person to check them`);
  }

  const started = Date.now();
  const cache = new Map();
  const lists = rows.map(([text]) => { let f = cache.get(text); if (!f) cache.set(text, f = featuresOf(text)); return f; });
  const total = lists.reduce((n, f) => n + f.length, 0);
  const flat = new Uint16Array(total), starts = new Uint32Array(rows.length + 1), labels = new Int16Array(rows.length * 5);
  let at = 0;
  lists.forEach((f, i) => { starts[i] = at; flat.set(f, at); at += f.length; labels.set(rows[i].slice(1), i * 5); });
  starts[rows.length] = at;
  writeFileSync(join(out, "features.u16"), flat);
  writeFileSync(join(out, "starts.u32"), starts);
  writeFileSync(join(out, "labels.i16"), labels);
  writeFileSync(join(out, "sentences.txt"), rows.map((r) => `${r[1]}\t${r[2]}\t${r[3]}\t${r[4]}\t${r[5]}\t${r[0]}`).join("\n"));
  writeFileSync(join(out, "heads.json"), JSON.stringify({ buckets: BUCKETS, heads, contexts, rare }));
  console.log(`${lessons} lessons (${leftOut} left out: too close to the exam) → ${rows.length} sentences, ${cache.size} different, read in ${((Date.now() - started) / 1000).toFixed(1)}s`);
});
