import { describe, expect, it } from "vitest";
import { bestReading, emptyDraft, hear, understandReply, type Step } from "./engine";
import { ALL, type Utterance } from "./hearing.corpus";

/** What Thozhan reads from one sentence, compared with what a person would. */
function check([text, service, family]: Utterance) {
  const heard = hear(text, emptyDraft(), []);
  const problems: string[] = [];
  if (heard.service !== service) problems.push(`service ${heard.service} (wanted ${service})`);
  if (family !== undefined && heard.family !== family) problems.push(`vehicle ${heard.family} (wanted ${family})`);
  if (family === undefined && heard.family) problems.push(`vehicle ${heard.family} (none said)`);
  return problems.length ? `"${text}": ${problems.join(", ")}` : null;
}

describe("how customers really say it", () => {
  for (const [name, lines] of ALL) {
    it(`${name}: every way of saying it is understood`, () => {
      const misses = lines.map(check).filter(Boolean);
      if (process.env.HEARING_REPORT) console.log(`${name}: ${lines.length - misses.length}/${lines.length}\n  ${misses.join("\n  ")}`);
      expect(misses).toEqual([]);
    });
  }
});

describe("short answers to Thozhan's questions, said every which way", () => {
  const draft = (service: string, family = "bike") => ({ ...emptyDraft(), service: service as never, family: family as never });
  const cases: Array<[string, Step, string, string | string[]]> = [
    ["flat-tire", { kind: "question", id: "tyretype" }, "tubles", "tubeless"],
    ["flat-tire", { kind: "question", id: "tyretype" }, "tubeless tayar", "tubeless"],
    ["flat-tire", { kind: "question", id: "tyretype" }, "tube tyre dhaan", "tube"],
    ["flat-tire", { kind: "question", id: "spare" }, "stepny irukku", "spare"],
    ["flat-tire", { kind: "question", id: "spare" }, "stepni illa", "repair"],
    ["flat-tire", { kind: "question", id: "tyre" }, "pinnadi tyre", ["rear"]],
    ["fuel", { kind: "question", id: "fuel" }, "patrol", "petrol"],
    ["fuel", { kind: "question", id: "fuel" }, "deasel", "diesel"],
    ["flat-tire", { kind: "location" }, "aamam inga dhaan", "yes"],
    ["flat-tire", { kind: "location" }, "haan sir", "yes"],
    ["flat-tire", { kind: "location" }, "aama sir", "yes"],
    ["flat-tire", { kind: "location" }, "illa sir", "map"],
    ["flat-tire", { kind: "location" }, "ille vera edam", "map"],
    ["towing", { kind: "switch", question: "why", value: "x" }, "vendaam", "no"],
    ["towing", { kind: "switch", question: "why", value: "x" }, "sari pannunga", "yes"],
    ["flat-tire", { kind: "family" }, "baik", "bike"],
    ["flat-tire", { kind: "family" }, "laari", "commercial"],
    ["flat-tire", { kind: "family" }, "four wheeler", "car"],
    [ "battery", { kind: "service" }, "battary", "battery"],
  ];
  for (const [service, step, said, want] of cases) {
    it(`"${said}" answers ${step.kind === "question" ? step.id : step.kind}`, () => {
      const d = step.kind === "family" ? { ...emptyDraft(), service: service as never } : step.kind === "service" ? emptyDraft() : draft(service);
      expect(understandReply(step, d, said, [])?.value).toEqual(want);
    });
  }
});

describe("picking among the recogniser's guesses on a noisy road", () => {
  const asking = (service: string, id: string) => ({ draft: { ...emptyDraft(), service: service as never, family: "bike" as never }, step: { kind: "question", id } as Step });
  it("takes the guess that names a problem over one that doesn't", () => {
    expect(bestReading(["my bike has a pension", "my bike has a puncture"], emptyDraft(), null, []).index).toBe(1);
    expect(bestReading(["bike start ago la", "bike start aagala"], emptyDraft(), null, []).text).toBe("bike start aagala");
  });
  it("takes the guess that answers the question Thozhan asked", () => {
    const { draft, step } = asking("flat-tire", "tyretype");
    expect(bestReading(["you bless", "tubeless"], draft, step, []).text).toBe("tubeless");
    const fuel = asking("fuel", "fuel");
    expect(bestReading(["pay troll", "petrol"], fuel.draft, fuel.step, []).text).toBe("petrol");
  });
  it("keeps the recogniser's first choice when the guesses make equal sense", () => {
    expect(bestReading(["my car needs towing", "my car need towing"], emptyDraft(), null, []).index).toBe(0);
    expect(bestReading(["hello", "hallo"], emptyDraft(), null, []).index).toBe(0);
    expect(bestReading(["my bike has a puncture", "my bike and car has a puncture"], emptyDraft(), null, []).index).toBe(0);
  });
});
