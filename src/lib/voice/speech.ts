/**
 * Android and browser speech services provide transcription. Their processing and connectivity
 * depend on the installed recognizer. The app retains text for the request and supports typing
 * when recognition is unavailable. Spoken replies use server audio or the device voice.
 */
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { fetchVoiceAudio } from "./api";
import { followClip, voiceEnds, voiceStarts } from "./level";
import type { Lang } from "./lexicon";

type NativeVoice = {
  available(options: { lang: string }): Promise<{ listen: boolean; speak: boolean }>;
  listen(options: { lang: string; sessionId: string; phrases?: string[] }): Promise<void>;
  stop(options: { sessionId: string; discard?: boolean }): Promise<void>;
  speak(options: { text: string; lang: string }): Promise<void>;
  silence(): Promise<void>;
  addListener(event: "ready" | "partial" | "final" | "error" | "end", listener: (data: { text?: string; error?: string; confidence?: number; sessionId?: string; alternatives?: string[] }) => void): Promise<PluginListenerHandle>;
};

const NativeVoice = registerPlugin<NativeVoice>("VoiceThozhan");
const isNative = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

/**
 * Indian English is the initial recognizer for Tanglish and English; Tamil starts with ta-IN.
 * Mixed-language transcription depends on the installed speech service. Both scripts are accepted
 * by the request parser, and an unavailable language gets one fallback attempt.
 */
export const recogniserLang = (lang: Lang) => (lang === "ta" ? "ta-IN" : "en-IN");
/** Tanglish is read from its Tamil-script form (talk.ts), so Tamil and Tanglish both use a Tamil voice. */
export const voiceLang = (lang: Lang) => (lang === "en" ? "en-IN" : "ta-IN");

type WebRecognition = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onstart: (() => void) | null;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; length?: number } & ArrayLike<{ transcript: string; confidence?: number }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const webRecognition = (): (new () => WebRecognition) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => WebRecognition; webkitSpeechRecognition?: new () => WebRecognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/**
 * `onFinal`: the recogniser's best guess, how sure it is, and, when it offers them, its other guesses. On a noisy
 * road the right words are often the second or third guess; Thozhan picks the one that makes sense (engine.bestReading).
 */
export type ListenHandlers = { onReady?: () => void; onPartial: (text: string) => void; onFinal: (text: string, confidence?: number, alternatives?: string[]) => void; onError: (code: string) => void; onEnd: () => void };
const otherGuesses = (best: string, all: Array<string | undefined> | undefined) =>
  Array.from(new Set((all ?? []).map((text) => (text ?? "").trim()).filter((text) => text && text !== best))).slice(0, 4);
/** The words to listen for, given to Android's recogniser (it takes up to 32): the problems, the vehicles and our name. */
export const LISTEN_FOR = [
  "ResQNow", "puncture", "பஞ்சர்", "tyre", "tubeless", "stepney", "battery", "பேட்டரி", "self start", "jump start",
  "petrol", "பெட்ரோல்", "diesel", "டீசல்", "towing", "tow", "breakdown", "crane", "key", "saavi", "சாவி",
  "engine", "clutch", "chain", "bike", "பைக்", "scooty", "car", "கார்", "lorry", "லாரி", "electric vehicle",
];
export type Listening = { stop: () => void; abort?: () => void };

/** Whether this device can listen at all; when it can't, the screen opens on typing. */
export async function canListen(lang: Lang): Promise<boolean> {
  if (isNative()) {
    try { return (await NativeVoice.available({ lang: recogniserLang(lang) })).listen; } catch { return false; }
  }
  return Boolean(webRecognition());
}

/** Starts listening; words arrive as they are said. A language the browser can't hear falls back to the other one once. */
export async function listen(lang: Lang, handlers: ListenHandlers): Promise<Listening> {
  let attempt: Listening | null = null;
  let controller: AbortController | undefined;
  let generation = 0;
  let stopped = false;
  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    controller?.abort();
    handlers.onEnd();
  };
  const start = async (code: string, retry: boolean) => {
    if (stopped || ended) return;
    controller?.abort();
    const current = controller = new AbortController();
    const id = ++generation;
    const active = () => !ended && !current.signal.aborted && id === generation;
    attempt = null;
    let unsupported = false;
    let failed = false;
    try {
      const session = await listenIn(code, {
        onReady: () => { if (active() && !stopped) handlers.onReady?.(); },
        onFinal: (text, score, others) => {
          if (!active() || failed) return;
          if (others?.length) handlers.onFinal(text, score, others);
          else if (score === undefined) handlers.onFinal(text);
          else handlers.onFinal(text, score);
        },
        onPartial: text => { if (active() && !failed) handlers.onPartial(text); },
        onError: error => {
          if (!active()) return;
          failed = true;
          unsupported = retry && (error === "language" || error === "language-not-supported");
          if (!unsupported) handlers.onError(error);
        },
        onEnd: () => {
          if (!active()) return;
          if (unsupported && !stopped) void start(code === "en-IN" ? "ta-IN" : "en-IN", false);
          else finish();
        },
      }, current.signal);
      if (!active()) session.abort?.();
      else attempt = session;
    } catch {
      if (active()) { handlers.onError("unavailable"); finish(); }
    }
  };
  void start(recogniserLang(lang), true);
  return {
    stop: () => { stopped = true; if (attempt) attempt.stop(); else finish(); },
    abort: () => { stopped = true; finish(); },
  };
}

async function listenIn(code: string, handlers: ListenHandlers, signal: AbortSignal): Promise<Listening> {
  if (isNative()) {
    const sessionId = crypto.randomUUID();
    let active = true;
    let requested = false;
    const subs: PluginListenerHandle[] = [];
    const cleanup = () => {
      active = false;
      signal.removeEventListener("abort", abort);
      subs.splice(0).forEach(s => { void s.remove().catch(() => {}); });
    };
    const abort = () => {
      if (!active) return;
      cleanup();
      if (requested) void NativeVoice.stop({ sessionId, discard: true }).catch(() => {});
    };
    const relevant = (id?: string) => active && id === sessionId;
    const subscribe = async (event: Parameters<NativeVoice["addListener"]>[0], listener: Parameters<NativeVoice["addListener"]>[1]) => {
      if (!active) return;
      const subscription = await NativeVoice.addListener(event, listener);
      if (active) subs.push(subscription);
      else await subscription.remove();
    };
    signal.addEventListener("abort", abort, { once: true });
    try {
      await subscribe("ready", d => { if (relevant(d.sessionId)) handlers.onReady?.(); });
      await subscribe("partial", d => { if (relevant(d.sessionId)) handlers.onPartial(d.text ?? ""); });
      await subscribe("final", d => {
        if (!relevant(d.sessionId)) return;
        const text = d.text ?? "", others = otherGuesses(text.trim(), d.alternatives);
        if (others.length) handlers.onFinal(text, d.confidence, others);
        else handlers.onFinal(text, d.confidence);
      });
      await subscribe("error", d => { if (relevant(d.sessionId)) handlers.onError(d.error ?? "error"); });
      await subscribe("end", d => { if (relevant(d.sessionId)) { cleanup(); handlers.onEnd(); } });
      if (active) {
        requested = true;
        void NativeVoice.listen({ lang: code, sessionId, phrases: LISTEN_FOR }).catch(error => {
          if (active) { cleanup(); handlers.onError(error?.code || "unavailable"); handlers.onEnd(); }
        });
      }
    } catch (error) { cleanup(); throw error; }
    return {
      stop: () => { if (active) void NativeVoice.stop({ sessionId }).catch(() => { cleanup(); handlers.onEnd(); }); },
      abort,
    };
  }
  const Recognition = webRecognition();
  if (!Recognition) {
    handlers.onError("unavailable");
    handlers.onEnd();
    return { stop: () => {} };
  }
  const rec = new Recognition();
  rec.lang = code;
  rec.continuous = false;
  rec.interimResults = true;
  rec.maxAlternatives = 5;
  let final = "";
  let others: string[] = [];
  let confidence: number | undefined;
  let ended = false;
  const cleanup = () => {
    ended = true;
    signal.removeEventListener("abort", abort);
    rec.onend = null; rec.onerror = null; rec.onresult = null; rec.onstart = null;
  };
  const abort = () => {
    if (ended) return;
    cleanup();
    try { rec.abort(); } catch { /* already stopped */ }
  };
  signal.addEventListener("abort", abort, { once: true });
  rec.onstart = () => handlers.onReady?.();
  rec.onresult = (event) => {
    const results = Array.from(event.results);
    const complete = results.filter((r) => r.isFinal);
    final = complete.map((r) => r[0].transcript.trim()).join(" ").trim();
    // The other guesses, for a sentence heard in one piece (a sentence in pieces keeps the best guess of each piece).
    others = complete.length === 1 ? otherGuesses(final, Array.from({ length: complete[0].length ?? 1 }, (_, i) => complete[0][i]?.transcript)) : [];
    const scores = complete.map((r) => r[0].confidence).filter((score): score is number => score !== undefined && Number.isFinite(score) && score >= 0);
    confidence = scores.length ? Math.min(...scores) : undefined;
    handlers.onPartial(results.map((r) => r[0].transcript.trim()).join(" ").trim());
  };
  rec.onerror = (event) => {
    handlers.onError(event.error);
  };
  rec.onend = () => {
    if (ended) return;
    cleanup();
    // Unfinalized words remain available for review in the hook.
    if (final) {
      if (others.length) handlers.onFinal(final, confidence, others);
      else if (confidence === undefined) handlers.onFinal(final);
      else handlers.onFinal(final, confidence);
    }
    handlers.onEnd();
  };
  try { rec.start(); } catch { cleanup(); handlers.onError("busy"); handlers.onEnd(); }
  return {
    stop: () => { try { rec.stop(); } catch { /* already stopped */ } },
    abort,
  };
}

/** Why listening failed, in words the customer can act on: blocked, no microphone, offline, unsupported, or nothing heard. */
export type MicProblem = "blocked" | "nomic" | "offline" | "unsupported" | "unheard";

export async function explainMicError(code: string): Promise<MicProblem> {
  if (code === "network") return "offline";
  if (code === "audio-capture" || code === "audio") return "nomic";
  if (code === "unavailable" || code === "language" || code === "language-not-supported" || code === "client") return "unsupported";
  if (code === "not-allowed" || code === "service-not-allowed" || code === "permission") {
    // Blocked microphone, or a browser that won't run speech recognition? Asking for the microphone tells them apart.
    if (isNative() || !navigator.mediaDevices?.getUserMedia) return "blocked";
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      return "unsupported";
    } catch (error) {
      const name = (error as { name?: string })?.name;
      return name === "NotFoundError" || name === "OverconstrainedError" ? "nomic" : "blocked";
    }
  }
  return "unheard";
}

/** The browser's voices, which some browsers load a moment after the page. */
async function browserVoices(): Promise<SpeechSynthesisVoice[]> {
  const now = window.speechSynthesis.getVoices();
  if (now.length) return now;
  await new Promise<void>((resolve) => {
    const done = () => { window.speechSynthesis.removeEventListener?.("voiceschanged", done); resolve(); };
    window.speechSynthesis.addEventListener?.("voiceschanged", done);
    setTimeout(done, 1200);
  });
  return window.speechSynthesis.getVoices();
}

/** Natural (neural) voices first: Edge's "Natural" and "Online" ones, then Google's, then the rest. */
const voiceQuality = (v: SpeechSynthesisVoice) => (/natural|neural/i.test(v.name) ? 3 : /online/i.test(v.name) ? 2 : /google/i.test(v.name) ? 1 : 0);

/** The phone's best voice for the language: the exact one (ta-IN, en-IN), else any of that language; none means stay quiet. */
export function pickVoice(voices: SpeechSynthesisVoice[], code: string): SpeechSynthesisVoice | null {
  const wanted = code.toLowerCase().replace("_", "-");
  const base = wanted.split("-")[0];
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");
  const best = (list: SpeechSynthesisVoice[]) => list.reduce<SpeechSynthesisVoice | null>((top, v) => (!top || voiceQuality(v) > voiceQuality(top) ? v : top), null);
  return best(voices.filter((v) => norm(v) === wanted)) ?? best(voices.filter((v) => norm(v).split("-")[0] === base));
}

/* The natural voice: each line is made on the server (Sarvam or Google) and played here. */
let naturalVoice = false;
const clips = new Map<string, Promise<Blob | null>>();
const MAX_CLIPS = 40;
const clipKey = (text: string, lang: Lang) => `${voiceLang(lang)}|${text}`;
const pause = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));
let player: HTMLAudioElement | null = null;
let stopPlayer: (() => void) | null = null;
let speechGeneration = 0;
let stopDeviceSpeech: (() => void) | null = null;
let unlocked = false;
// A moment of silence, played on the customer's first tap so phones (iPhones most of all) let the voice play later.
const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
const audioPlayer = () => (player ??= new Audio());
const canPlay = () => naturalVoice && typeof Audio !== "undefined";

/** Whether the server's natural voice is used (from /api/voice/status). */
export function setNaturalVoice(on: boolean) {
  naturalVoice = on;
  if (!on) clips.clear();
}

/** Starts making a line's audio now, so it is ready when Thozhan says it. */
export function prepareSpeech(text: string, lang: Lang) {
  if (!canPlay() || !text) return;
  const key = clipKey(text, lang);
  if (clips.has(key)) return;
  clips.set(key, fetchVoiceAudio(text, voiceLang(lang)).then((clip) => { if (!clip) clips.delete(key); return clip; }));
  while (clips.size > MAX_CLIPS) clips.delete(clips.keys().next().value as string);
}

/** Waits (up to `ms`) for a prepared line, so the words appear as the voice starts rather than before it. */
export async function speechReady(text: string, lang: Lang, ms: number): Promise<void> {
  const pending = canPlay() && text ? clips.get(clipKey(text, lang)) : undefined;
  if (pending) await Promise.race([pending, pause(ms)]);
}

/** Lets later lines play aloud: call on the customer's tap. */
export function unlockAudio() {
  if (!canPlay() || unlocked) return;
  unlocked = true;
  const audio = audioPlayer();
  audio.src = SILENT_WAV;
  audio.play().then(() => audio.pause(), () => { unlocked = false; });
}

/** Plays a line in the natural voice; false when it can't, and the phone's own voice reads it instead. */
async function playNatural(text: string, lang: Lang, generation: number): Promise<boolean> {
  prepareSpeech(text, lang);
  const pending = clips.get(clipKey(text, lang));
  const clip = pending ? await Promise.race([pending, pause(8000)]) : null;
  if (generation !== speechGeneration) return true;
  if (!clip) return false;
  const audio = audioPlayer();
  const url = URL.createObjectURL(clip);
  try {
    return await new Promise<boolean>((resolve) => {
      let started = false;
      let finished = false;
      const finish = (played: boolean) => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        audio.onended = null;
        audio.onerror = null;
        if (stopPlayer === stop) stopPlayer = null;
        resolve(played);
      };
      const timer = window.setTimeout(() => { audio.pause(); finish(started); }, 30000);
      audio.onended = () => finish(true);
      audio.onerror = () => finish(started);
      // Silenced (the customer tapped the mic): done, and the phone's voice must not take over.
      const stop = () => { audio.pause(); finish(true); };
      stopPlayer = stop;
      audio.src = url;
      void followClip(clip, () => audio.currentTime);
      audio.play().then(() => { started = true; }, () => finish(false));
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Says a line aloud with the phone's own voice; resolves when done, or at once when it can't.
 * A line is only spoken by a voice of its own language: rather a quiet screen than English reading Tamil.
 */
export async function speak(text: string, lang: Lang): Promise<void> {
  if (!text) return;
  const generation = speechGeneration;
  voiceStarts();
  try { await sayAloud(text, lang, generation); }
  finally { if (generation === speechGeneration) voiceEnds(); }
}

async function sayAloud(text: string, lang: Lang, generation: number): Promise<void> {
  if (canPlay() && (await playNatural(text, lang, generation))) return;
  if (generation !== speechGeneration) return;
  if (isNative()) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        NativeVoice.speak({ text, lang: voiceLang(lang) }),
        new Promise<void>(resolve => {
          timer = setTimeout(() => {
            if (generation === speechGeneration) void NativeVoice.silence().catch(() => {});
            resolve();
          }, 12000);
        }),
      ]);
    } catch { /* the words remain on screen */ }
    finally { clearTimeout(timer); }
    return;
  }
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const code = voiceLang(lang);
  const voice = pickVoice(await browserVoices(), code);
  if (!voice || generation !== speechGeneration) return;
  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(() => {
      if (generation === speechGeneration) window.speechSynthesis.cancel();
      finish();
    }, 12000);
    const finish = () => {
      window.clearTimeout(timer);
      if (stopDeviceSpeech === finish) stopDeviceSpeech = null;
      resolve();
    };
    stopDeviceSpeech = finish;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice.lang || code;
    utterance.voice = voice;
    // A touch slower than the default reads Tamil more clearly.
    utterance.rate = 0.95;
    utterance.onend = finish;
    utterance.onerror = finish;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  });
}

export function silence() {
  speechGeneration++;
  voiceEnds();
  stopPlayer?.();
  stopDeviceSpeech?.();
  if (isNative()) { void NativeVoice.silence().catch(() => {}); return; }
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}
