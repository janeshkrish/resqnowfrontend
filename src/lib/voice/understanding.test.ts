import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ServiceKey } from "@/config/requestQuestions";
import type { VehicleFamily } from "@/lib/vehicleClasses";
import { emptyDraft, hear, mergeAiWithFeedback, mergeHeard, questionOf, understandReply } from "./engine";
import { ALL } from "./hearing.corpus";
import { parseModel, readOpening, readReply, weigh } from "./understanding";

const file = readFileSync("src/lib/voice/understanding.bin");
const bytes = () => new Uint8Array(file).buffer;
const model = parseModel(bytes());
const exam = JSON.parse(readFileSync("thozhan-training/exam.json", "utf8")) as { open: Array<[string, string | null, string | null]>; reply: Array<[ServiceKey, VehicleFamily, string, string, unknown]> };
const same = (a: unknown, b: unknown) => JSON.stringify([a ?? null].flat().sort()) === JSON.stringify([b ?? null].flat().sort());

// A new model goes live only if it is at least this good. Raise the numbers when a better one is put in; never lower them.
describe("the fixed exam: word rules first, then our own model", { timeout: 30_000 }, () => {
  it("knows what happened and which vehicle", () => {
    let service = 0, family = 0;
    const invented: string[] = [];
    for (const [said, wantService, wantFamily] of exam.open) {
      const heard = hear(said, emptyDraft(), []);
      const rules = mergeHeard(emptyDraft(), heard, "typed").draft;
      const { draft } = mergeAiWithFeedback(rules, readOpening(model, said, rules), [], heard.deniedServices, heard.ambiguousFamily);
      if (same(draft.service, wantService)) service++;
      else if (draft.service && !rules.service) invented.push(`${said} → ${draft.service}`);
      if (same(draft.family, wantFamily)) family++;
      else if (draft.family && !rules.family) invented.push(`${said} → ${draft.family}`);
    }
    expect(invented).toEqual([]);
    expect(service).toBeGreaterThanOrEqual(100);
    expect(family).toBeGreaterThanOrEqual(117);
  });

  it("reads the answers to its questions", () => {
    let right = 0;
    const invented: string[] = [];
    for (const [service, family, id, said, want] of exam.reply) {
      const draft = { ...emptyDraft(), service, family };
      const rules = understandReply({ kind: "question", id }, draft, said, [])?.value ?? null;
      const got = rules ?? readReply(model, said, draft, id, hear(said, draft, []).service);
      if (same(got, want)) right++;
      else if (rules === null && got !== null) invented.push(`${said} → ${got}`);
    }
    expect(right).toBeGreaterThanOrEqual(82);
    expect(invented.length).toBeLessThanOrEqual(1);
  });
});

it("reads the older test sentences without a single wrong one, all by itself", { timeout: 30_000 }, () => {
  const wrong = ALL.flatMap(([, lines]) => lines).filter(([text, service]) => { const got = readOpening(model, text, emptyDraft()).service; return got && got !== service; });
  expect(wrong).toEqual([]);
});

describe("when it must say nothing", () => {
  it.each(["hello", "how much will it cost", "evlo aagum", "vanakkam anna", "please come fast", "naan veetla iruken", "xyzzy qwrt plmk", "123", "", "???"])("%s", (said) => {
    expect(readOpening(model, said, emptyDraft())).toEqual({});
  });

  it("whether anyone is hurt or inside is never its answer", () => {
    for (const [service, id] of [["sos", "hurt"], ["winching", "hurt"], ["lockout", "inside"]] as Array<[ServiceKey, string]>) {
      expect(questionOf(service, id), `${service}.${id}`).toBeTruthy();
      expect(model.at.has(`${service}.${id}`)).toBe(false);
      for (const said of ["no", "illa", "nobody", "yaarum illa", "everyone is fine"]) expect(readReply(model, said, { ...emptyDraft(), service, family: "car" }, id)).toBeNull();
    }
  });

  it("a hint of somebody hurt is never turned into a tow or a lockout", () => {
    for (const said of ["people are trapped inside my car", "broken arm after the accident", "kaal odanjuruchu accident", "nenju valikudhu", "someone is stuck inside after the crash", "மூச்சு விட முடியல"]) {
      expect([undefined, "sos"], said).toContain(readOpening(model, said, emptyDraft()).service);
    }
  });

  it("another problem is not an answer to the question that is open", () => {
    const draft = { ...emptyDraft(), service: "flat-tire" as ServiceKey, family: "car" as VehicleFamily };
    expect(readReply(model, "battery pochu start aagala", draft, "tyretype", "battery")).toBeNull();
    expect(readReply(model, "evlo aagum", draft, "tyretype")).toBeNull();
  });
});

it("leaves alone what is already known, and answers only with the form's own options", () => {
  expect(readOpening(model, "bike puncture aayiduchu", { ...emptyDraft(), service: "battery", family: "car" })).toEqual({});
  const tyres = weigh(model, "flat-tire.tyre", "munnadi left", "flat-tire.tyre", new Set(["front", "rear"])).map((g) => g.v);
  expect(tyres.sort()).toEqual(["", "front", "rear"]);
});

describe("the model file", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
  it("a broken or cut file is refused", () => {
    expect(() => parseModel(new ArrayBuffer(4))).toThrow();
    expect(() => parseModel(new TextEncoder().encode("<!doctype html><html></html>").buffer as ArrayBuffer)).toThrow();
    expect(() => parseModel(bytes().slice(0, 200_000))).toThrow();
  });
  it("is fetched once; after a failure it is tried again", async () => {
    const fetched = vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 })).mockImplementation(async () => new Response(bytes()));
    vi.stubGlobal("fetch", fetched);
    vi.resetModules();
    const { ownModel } = await import("./understanding");
    expect(await ownModel()).toBeNull();
    const [a, b] = await Promise.all([ownModel(), ownModel()]);
    expect(a?.heads[0].name).toBe("service");
    expect(b).toBe(a);
    expect(fetched).toHaveBeenCalledTimes(2);
  });
});
