import { afterEach, describe, expect, it, vi } from "vitest";
import { followClip, followMicrophone, loudnessMeter, loudnessOf, syllables, voiceEnds, voiceLevel, voiceStarts, wordsHeard } from "./level";

const tone = (size: number, length: number) => Float32Array.from({ length }, (_, i) => Math.sin(i / 3) * size);
const joined = (...parts: Float32Array[]) => Float32Array.from(parts.flatMap((part) => [...part]));

describe("how loud the voice is", () => {
  afterEach(() => { voiceStarts(); vi.unstubAllGlobals(); });

  it("reads a clip against its own loud parts, so a quiet recording moves him as much as a strong one", () => {
    const strong = loudnessOf(joined(tone(0, 1600), tone(0.8, 1600)), 16000);
    const quiet = loudnessOf(joined(tone(0, 1600), tone(0.05, 1600)), 16000);
    expect(strong[0]).toBe(0);
    expect(strong.at(-1)).toBeGreaterThan(0.9);
    expect(quiet.at(-1)).toBeCloseTo(strong.at(-1)!, 1);
    expect([...loudnessOf(tone(0, 1600), 16000)].every((value) => value === 0)).toBe(true);
  });

  it("on a phone, follows the words as they arrive and stops soon after the last one", () => {
    voiceStarts();
    expect(voiceLevel(1000)).toBeNull();
    wordsHeard(0, 1000);
    expect(voiceLevel(1001)).toBeNull();
    wordsHeard(2, 1000);
    expect(voiceLevel(1100)).toBeGreaterThanOrEqual(0.25);
    expect(voiceLevel(1500)).toBeNull();
  });

  it("is silent once nobody speaks, and always between 0 and 1", () => {
    voiceEnds();
    expect(voiceLevel()).toBe(0);
    for (let t = 0; t < 20; t += 0.05) { expect(syllables(t)).toBeGreaterThanOrEqual(0); expect(syllables(t)).toBeLessThanOrEqual(1); }
  });

  it("hears a voice above the noise of the road, not the road", () => {
    const level = loudnessMeter();
    let road = 0;
    for (let i = 0; i < 3000; i++) road = level(tone(0.02, 160));
    expect(road).toBeLessThan(0.1);
    expect(level(tone(0.4, 160))).toBeGreaterThan(0.5);
  });

  it("never opens a second microphone on a phone, where it could stop Thozhan hearing", () => {
    const getUserMedia = vi.fn();
    vi.stubGlobal("MediaStreamTrackProcessor", class {});
    for (const userAgentData of [undefined, { mobile: true, platform: "Android" }, { mobile: false, platform: "Android" }]) {
      vi.stubGlobal("navigator", { userAgentData, mediaDevices: { getUserMedia } });
      followMicrophone()();
    }
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it("on a computer, lets go of the microphone even when it is granted after Thozhan stopped listening", async () => {
    const stop = vi.fn();
    let grant!: (stream: unknown) => void;
    vi.stubGlobal("MediaStreamTrackProcessor", class {});
    vi.stubGlobal("navigator", { userAgentData: { mobile: false, platform: "Windows" }, mediaDevices: { getUserMedia: () => new Promise((resolve) => { grant = resolve; }) } });
    followMicrophone()();
    grant({ getTracks: () => [{ stop }], getAudioTracks: () => [{}] });
    await vi.waitFor(() => expect(stop).toHaveBeenCalled());
  });

  it("follows the clip that is playing, and a slow old one never takes over from the next", async () => {
    const decoding: Array<(audio: unknown) => void> = [];
    vi.stubGlobal("OfflineAudioContext", class { decodeAudioData = () => new Promise((resolve) => { decoding.push(resolve); }); });
    const clip = { arrayBuffer: async () => new ArrayBuffer(8) } as Blob;
    const audio = (samples: Float32Array) => ({ sampleRate: 16000, getChannelData: () => samples });
    const first = followClip(clip, () => 0.15), second = followClip(clip, () => 0.15);
    await vi.waitFor(() => expect(decoding).toHaveLength(2));
    decoding[1](audio(joined(tone(0, 1600), tone(0.5, 1600))));
    await second;
    expect(voiceLevel()).toBeGreaterThan(0.8);
    decoding[0](audio(tone(0, 3200)));
    await first;
    expect(voiceLevel()).toBeGreaterThan(0.8);
  });
});
