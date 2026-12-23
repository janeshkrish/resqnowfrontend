/**
 * Thozhan's own understanding model: ResQNow's, trained in thozhan-training/, small enough to run on the customer's
 * phone. It reads what the word rules (engine.ts) could not: what happened, which vehicle, and the answer to the
 * question just asked. Nothing leaves the phone for it.
 *
 *   - The word rules and the safety rules (safety.ts) are read first and always win; the model only fills their gaps.
 *   - It answers only when it is sure, and otherwise says nothing, so Thozhan asks again.
 *   - It has no say in "is anyone hurt?" or "is someone inside?": those questions are not in it.
 */
import type { ServiceKey } from "@/config/requestQuestions";
import { optionsFor, type AnswerValue } from "@/lib/requestForm";
import type { VehicleFamily } from "@/lib/vehicleClasses";
import { contextOf, questionOf, type VoiceDraft } from "./engine";
import { canonical } from "./variants";
import modelUrl from "./understanding.bin?url";
import { normalize, soundKey } from "./words";

/** How many places the pieces of words are sorted into. Training reads this too, so the two can't drift apart. */
export const BUCKETS = 16384;
const MAX_WORDS = 40;
const SOS_HINT = 0.08;
/** Questions about what happened: naming another problem there ("start aagala") is an answer, not a change of subject. */
export const ABOUT_WHAT_HAPPENED = ["towing.why", "sos.what", "mechanical.issue", "battery.symptom", "winching.where"];

function bucket(piece: string): number {
  let h = 2166136261;
  for (let i = 0; i < piece.length; i++) h = Math.imul(h ^ piece.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  return (Math.imul(h, 2246822519) >>> 0) % BUCKETS;
}

/** A sentence as the model sees it: its words by sound, pieces of those words, and words that stand together. */
export function featuresOf(text: string): number[] {
  const words = normalize(canonical(text).text).split(" ").filter(Boolean).slice(0, MAX_WORDS)
    .map((word) => (/^\d+$/.test(word) ? `#${word.length > 3 ? "long" : word}` : soundKey(word) || word));
  const out: number[] = [];
  words.forEach((word, i) => {
    out.push(bucket(`w${word}`));
    const edged = `<${word}>`;
    for (let n = 3; n <= 5; n++) for (let at = 0; at + n <= edged.length; at++) out.push(bucket(edged.slice(at, at + n)));
    if (i + 1 < words.length) out.push(bucket(`b${word} ${words[i + 1]}`));
    if (i + 2 < words.length) out.push(bucket(`s${word} ${words[i + 2]}`));
  });
  return out;
}

type Head = { name: string; options: string[] };
type Header = { version: string; dim: number; hidden: number; scale: number; heads: Head[]; contexts: string[]; heat: number;
  /** How likely an answer must be before it counts, for each question. Above 1: this question is left to the word rules. */
  sure: Record<string, number> };
export type OwnModel = Header & { words: Int8Array; context: Float32Array; inW: Float32Array; inB: Float32Array; outW: Float32Array; outB: Float32Array; at: Map<string, number> };

/** Reads the model file: a line of JSON about it, then its numbers. Throws when the file is not whole. */
export function parseModel(buffer: ArrayBuffer): OwnModel {
  const view = new DataView(buffer);
  if (buffer.byteLength < 8 || view.getUint32(0, true) !== 0x315a4854) throw new Error("Not a Thozhan model.");
  const size = view.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size))) as Header;
  const outputs = header.heads.reduce((n, head) => n + head.options.length, 0);
  let offset = 8 + size;
  const floats = (n: number) => { const part = new Float32Array(buffer, offset, n); offset += n * 4; return part; };
  const context = floats(header.contexts.length * header.dim), inW = floats(header.hidden * header.dim), inB = floats(header.hidden), outW = floats(outputs * header.hidden), outB = floats(outputs);
  const words = new Int8Array(buffer, offset, BUCKETS * header.dim);
  const at = new Map<string, number>();
  let start = 0;
  for (const head of header.heads) { at.set(head.name, start); start += head.options.length; }
  return { ...header, words, context, inW, inB, outW, outB, at };
}

/** How likely each option of one question is, most likely first. "" stands for "it was not said". */
export function weigh(model: OwnModel, name: string, text: string, asked = "", allowed?: Set<string>): Array<{ v: string; p: number }> {
  const head = model.heads.find((h) => h.name === name);
  const features = featuresOf(text);
  const from = Math.max(0, model.contexts.indexOf(asked));
  if (!head || !features.length) return [];
  const { dim, hidden, words, scale } = model;
  const x = new Float32Array(dim);
  for (const f of features) for (let d = 0; d < dim; d++) x[d] += words[f * dim + d];
  const shrink = scale / Math.sqrt(features.length);
  for (let d = 0; d < dim; d++) x[d] = x[d] * shrink + model.context[from * dim + d];
  const start = model.at.get(name)!;
  const scores = new Float64Array(head.options.length);
  for (let h = 0; h < hidden; h++) {
    let sum = model.inB[h];
    for (let d = 0; d < dim; d++) sum += model.inW[h * dim + d] * x[d];
    if (sum > 0) for (let o = 0; o < scores.length; o++) scores[o] += model.outW[(start + o) * hidden + h] * sum;
  }
  const kept = head.options.map((v, o) => ({ v, s: (scores[o] + model.outB[start + o]) / model.heat })).filter(({ v }) => v === "" || !allowed || allowed.has(v));
  const top = Math.max(...kept.map((k) => k.s));
  const total = kept.reduce((n, k) => n + Math.exp(k.s - top), 0);
  return kept.map(({ v, s }) => ({ v, p: Math.exp(s - top) / total })).sort((a, b) => b.p - a.p);
}

const sure = (guesses: Array<{ v: string; p: number }>, least: number) => (guesses[0]?.v && guesses[0].p >= least ? guesses[0].v : null);

/** What the first words say happened, and to which vehicle; only what is still missing, and only when sure. */
export function readOpening(model: OwnModel, text: string, draft: VoiceDraft): { service?: ServiceKey; family?: VehicleFamily } {
  const guesses = draft.service ? [] : weigh(model, "service", text);
  // Even a hint that somebody may be hurt: don't settle on a tow or a lockout. Thozhan asks instead.
  const hint = guesses[0]?.v !== "sos" && guesses.some((g) => g.v === "sos" && g.p >= SOS_HINT);
  const service = hint ? null : sure(guesses, model.sure.service);
  const family = draft.family ? null : sure(weigh(model, "family", text), model.sure.family);
  return { ...(service ? { service: service as ServiceKey } : {}), ...(family ? { family: family as VehicleFamily } : {}) };
}

/**
 * The answer to the question Thozhan has just asked, or null when the words don't clearly give one.
 * `heard` is the service the word rules found in the same words: another problem altogether is not an answer.
 */
export function readReply(model: OwnModel, text: string, draft: VoiceDraft, id: string, heard: ServiceKey | null = null): AnswerValue | null {
  const q = questionOf(draft.service, id);
  if (!q || q.first || (heard && heard !== draft.service && !ABOUT_WHAT_HAPPENED.includes(`${draft.service}.${id}`))) return null;
  const allowed = new Set([...optionsFor(q, contextOf(draft)), ...(q.extra ? [q.extra] : [])].map((o) => o.v));
  const name = `${draft.service}.${id}`;
  const value = sure(weigh(model, name, text, name, allowed), model.sure[name] ?? 2);
  return value === null ? null : q.multi ? [value] : value;
}

let loading: Promise<OwnModel | null> | null = null;
/** The model file, fetched once (0.6 MB). Null when it can't be had: Thozhan then goes on with the word rules and asks. */
export function ownModel(): Promise<OwnModel | null> {
  loading ??= fetch(modelUrl, { signal: AbortSignal.timeout(20_000) })
    .then(async (res) => { if (!res.ok) throw new Error(String(res.status)); return parseModel(await res.arrayBuffer()); })
    .catch(() => { loading = null; return null; });
  return loading;
}
