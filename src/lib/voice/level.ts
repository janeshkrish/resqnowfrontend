/**
 * How loud the voice is right now, 0 to 1. It moves the red light, the microphone's ring and Thozhan's mouth.
 * Only the loudness is measured, on the device; no sound is kept or sent from here.
 *
 * The customer: a computer can hear the microphone beside the browser's own recogniser, so the true loudness is used.
 * A phone gives the microphone to one listener at a time, and Thozhan's hearing comes first: there the words set the
 * beat as they arrive. Thozhan: the loudness of the clip being played; the phone's own voice tells us none (null).
 */
import type { AudioFrame, TrackProcessor } from "./wake";

type Source = () => number;
const silent: Source = () => 0;
let source: Source | null = null;
let turn = 0;
let beatsUntil = 0;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** The rhythm of speech: syllables that rise fast and fall slowly. */
export function syllables(seconds: number): number {
  const beat = Math.abs(Math.sin(seconds * 6.1 + Math.sin(seconds * 1.7) * 1.6));
  return Math.pow(beat, 1.5) * (0.62 + 0.38 * Math.sin(seconds * 2.3 + 0.8));
}

/** The loudness now, or null when a voice is going but nothing can be measured. */
export function voiceLevel(now = performance.now()): number | null {
  if (source) return clamp(source());
  return now < beatsUntil ? clamp(0.25 + 0.75 * syllables(now / 1000)) : null;
}

/** Words just arrived from the recogniser. */
export function wordsHeard(count: number, now = performance.now()) {
  if (count > 0) beatsUntil = Math.max(beatsUntil, now + Math.min(count, 4) * 210);
}

/** Thozhan starts a line whose loudness isn't known yet. */
export function voiceStarts() { turn++; source = null; beatsUntil = 0; }
/** Nobody is speaking. */
export function voiceEnds() { turn++; source = silent; beatsUntil = 0; }

const STEP = 0.04;
/** A clip's loudness every 40 ms, against its own loud parts, so a quiet recording moves him as much as a strong one. */
export function loudnessOf(samples: Float32Array, rate: number): Float32Array {
  const size = Math.max(1, Math.round(rate * STEP));
  const out = new Float32Array(Math.ceil(samples.length / size));
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    const from = i * size, to = Math.min(samples.length, from + size);
    for (let j = from; j < to; j++) sum += samples[j] * samples[j];
    out[i] = Math.sqrt(sum / Math.max(1, to - from));
  }
  const loud = Float32Array.from(out).sort()[Math.floor(out.length * 0.92)] || 0;
  if (loud < 1e-4) return out.fill(0);
  return out.map((value) => clamp(value / loud));
}

/** While a clip plays, its own loudness moves Thozhan's mouth. The clip plays exactly as it did: it is only read. */
export async function followClip(clip: Blob, seconds: () => number): Promise<void> {
  voiceStarts();
  const mine = turn;
  if (typeof OfflineAudioContext === "undefined") return;
  try {
    const audio = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await clip.arrayBuffer());
    const shape = loudnessOf(audio.getChannelData(0), audio.sampleRate);
    if (mine === turn) source = () => shape[Math.floor(seconds() / STEP)] ?? 0;
  } catch { /* it keeps the natural rhythm */ }
}

/** Only Chrome and Edge on a computer let the page hear the microphone while their recogniser is using it. */
export function hearsBesideRecogniser(): boolean {
  const agent = (navigator as Navigator & { userAgentData?: { mobile: boolean; platform: string } }).userAgentData;
  return Boolean(agent && !agent.mobile && agent.platform !== "Android" && "MediaStreamTrackProcessor" in window && navigator.mediaDevices?.getUserMedia);
}

/** Loudness in decibels against a floor that follows the noise of the place. */
export function loudnessMeter() {
  let floor = -55;
  return (samples: Float32Array) => {
    let sum = 0;
    for (const sample of samples) sum += sample * sample;
    const db = 20 * Math.log10(Math.sqrt(sum / Math.max(1, samples.length)) + 1e-6);
    floor = Math.max(-70, db < floor ? db : floor + 0.02);
    return clamp((db - floor - 8) / 28);
  };
}

/** Follows the customer's voice until the returned function is called. Does nothing where it could disturb the recogniser. */
export function followMicrophone(): () => void {
  turn++;
  source = null;
  if (!hearsBesideRecogniser()) return () => {};
  const mine = turn;
  let stopped = false;
  let stream: MediaStream | undefined;
  let frames: ReadableStreamDefaultReader<AudioFrame> | undefined;
  const release = () => {
    stopped = true;
    if (mine === turn) source = null;
    void frames?.cancel().catch(() => {});
    stream?.getTracks().forEach((track) => track.stop());
  };
  void (async () => {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (stopped) { release(); return; }
    const Processor = (window as unknown as { MediaStreamTrackProcessor: TrackProcessor }).MediaStreamTrackProcessor;
    frames = new Processor({ track: stream.getAudioTracks()[0] }).readable.getReader();
    const meter = loudnessMeter();
    let level = 0;
    if (mine === turn) source = () => level;
    while (!stopped) {
      const { value, done } = await frames.read();
      if (done) break;
      try {
        const samples = new Float32Array(value.numberOfFrames);
        value.copyTo(samples, { planeIndex: 0, format: "f32-planar" });
        level = meter(samples);
      } finally { value.close(); }
    }
  })().catch(() => {}).finally(release);
  return release;
}
