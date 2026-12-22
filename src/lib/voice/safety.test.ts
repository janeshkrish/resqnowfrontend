import { describe, expect, it } from "vitest";
import { asideIn } from "./asides";
import { amountsLine, applyReply, bestReading, emptyDraft, hear, mergeHeard, nextStep, understandReply, type Step, type VoiceDraft } from "./engine";

const read = (text: string, draft: VoiceDraft = emptyDraft()) => mergeHeard({ ...draft, note: draft.note || text }, hear(text, draft, []), "voice");
const at = (service: string, family: string, extra: Partial<VoiceDraft> = {}): VoiceDraft => ({ ...emptyDraft(), service: service as never, family: family as never, ...extra });
const reply = (step: Step, text: string, draft = at("flat-tire", "bike")) => understandReply(step, draft, text, [])?.value ?? null;

describe("a fire comes before everything", () => {
  it.each([
    "My car is on fire", "Car-la irundhu theepidichiruchu", "car thee pidichiruchu", "Car caught fire", "Engine fire aayiduchu", "Fire in my car", "There are flames under the bonnet",
    "The bike is burning", "vandi eriyudhu", "Bike pathikichu", "vandi pathi eriyudhu", "car la neruppu", "EV battery caught fire", "scooter battery fire",
    "My battery is dead and the car is on fire", "Tyre puncture, now the car is on fire", "Accident, car on fire", "petrol leak and fire",
    "வண்டி தீப்பிடிச்சிருச்சு", "கார் தீ பிடிச்சிடுச்சு", "வண்டி எரியுது", "வண்டி பத்தி எரியுது", "பைக் பத்திக்கிச்சு", "கார்ல நெருப்பு",
    "Nobody is hurt but the car is on fire", "No smoke, sorry, the car is on fire",
  ])("%s", (text) => {
    const { draft, said } = read(text);
    expect(draft.service).toBe("sos");
    expect(draft.fire).toBe(true);
    expect(said[0]).toMatchObject({ urgent: true, call: "112" });
    expect(draft.note).toContain(text);
  });
  it.each([
    "Bike puncture near the fire station", "car front fire puncture", "bike fire flat aayiduchu", "Engine is backfiring", "back fire sound from the bike", "engine misfire aagudhu",
    "Smoke is coming from my car bonnet", "burning smell from the clutch", "Car warning light eriyudhu", "headlight eriyala", "no fire, only smoke from the engine", "Engine smoke, fire illa",
    "TVS Flame puncture", "thee kadai pakkathula puncture", "pathu litre petrol", "பத்து லிட்டர் பெட்ரோல்", "Actually no fire, just a puncture",
  ])("not a fire: %s", (text) => {
    const { draft } = read(text);
    expect(draft.fire).toBe(false);
    expect(draft.service).not.toBe("sos");
  });
});

describe("a hurt person comes before the vehicle", () => {
  it.each([
    "We met with an accident, my friend is bleeding", "Accident, one person is hurt", "Bike slipped and I fell, my leg is injured", "bike accident adi pattirukku",
    "accident aayiduchu, yaarukko adi pattuduchu", "My father is unconscious in the car", "driver mayangi vizhundhutaaru", "Someone fainted, car stopped", "ratham varudhu, bike accident",
    "விபத்து ஆயிடுச்சு, அடிபட்டிருக்கு", "ரத்தம் வருது", "Need an ambulance, bike accident", "ambulance venum", "Tyre burst and my wife is hurt", "broken leg, bike fell in a ditch", "chest pain, I cannot drive",
  ])("%s", (text) => {
    const { draft, said } = read(text);
    expect(draft.service).toBe("sos");
    expect(draft.answers.hurt).toBe("yes");
    expect(said[0]).toMatchObject({ urgent: true, call: "108" });
  });
  it.each([
    ["Accident, no one is hurt", "towing"], ["Car accident, everyone is safe", "towing"], ["accident aayiduchu, yaarukkum adi illa", "towing"], ["விபத்து, யாருக்கும் காயம் இல்லை", "towing"],
    ["car bumper-la adi pattirukku, engine noise varudhu", "mechanical"], ["Puncture near the blood bank", "flat-tire"], ["puncture near ambulance stand", "flat-tire"],
    ["Ambulance vandi puncture aayiduchu", "flat-tire"], ["konjam adi thalli puncture aayiduchu", "flat-tire"],
  ])("not an injury: %s", (text, service) => expect(read(text).draft.service).toBe(service));

  it("said later in the talk, it turns the request into an emergency and keeps the words", () => {
    const before = read("Honda Shine puncture aayiduchu").draft;
    const { draft, said } = mergeHeard(before, hear("my friend is bleeding", before, []), "voice");
    expect(draft).toMatchObject({ service: "sos", family: "bike", answers: { hurt: "yes" } });
    expect(draft.note).toBe("Honda Shine puncture aayiduchu. my friend is bleeding");
    expect(said[0].call).toBe("108");
    expect(draft.vehicle.vehicleModel).toMatch(/Shine/);
  });
  it("a long story still leaves room for the danger in the technician's note", () => {
    const before = { ...read("Honda Shine puncture").draft, note: "x".repeat(500) };
    const { note } = mergeHeard(before, hear("my friend is bleeding", before, []), "voice").draft;
    expect(note).toHaveLength(500);
    expect(note.endsWith(". my friend is bleeding")).toBe(true);
  });
  it("asks if anyone is hurt first after a fire, and says the fire warning once", () => {
    const first = read("My car is on fire").draft;
    expect(nextStep(first, [])).toEqual({ kind: "question", id: "hurt" });
    expect(mergeHeard(first, hear("the car is on fire", first, []), "voice").said.some((s) => s.urgent)).toBe(false);
  });
  it("lets the customer take it back", () => {
    const first = read("My car is on fire").draft;
    expect(mergeHeard(first, hear("Actually no fire, the battery is dead", first, []), "voice").draft.service).toBe("battery");
  });
});

describe("sentences that used to be booked as something else", () => {
  it.each([
    ["My battery went flat", "battery"], ["My car battery is flat", "battery"], ["battery flat aayiduchu", "battery"], ["My tyre is flat and battery is fine", "flat-tire"], ["flat tyre", "flat-tire"],
    ["I put diesel in my petrol car", "mechanical"], ["petrol car-la diesel pottutten", "mechanical"], ["petrol vandila diesel adichitten", "mechanical"], ["wrong fuel in my car", "mechanical"],
    ["petrol-ku badhila diesel pottutaanga", "mechanical"], ["diesel car-la petrol adichitanga", "mechanical"],
    ["My petrol car needs petrol", "fuel"], ["petrol podanum", "fuel"], ["diesel car, diesel illa", "fuel"], ["I need petrol, diesel, sorry petrol", "fuel"],
    ["Car door lock aayiduchu", "lockout"], ["car lock aayiduchu", "lockout"], ["Ather 450X charge 5%", "ev-charging"], ["my EV has 5 percent charge", "ev-charging"],
    ["Accident aayiduchu, tyre burst aayiduchu", "towing"], ["No accident, just a puncture", "flat-tire"], ["Accident? Actually it is a puncture", "flat-tire"],
  ])("%s → %s", (text, service) => expect(read(text).draft.service).toBe(service));

  it("tells them not to start the engine after the wrong fuel", () => {
    expect(read("I put diesel in my petrol car").said.some((s) => typeof s.line === "object" && /Don’t start/.test(s.line.en))).toBe(true);
  });
  it("still picks the recogniser's guess that makes sense", () => {
    expect(bestReading(["my bike has a flat fire", "my bike has a flat tyre"], emptyDraft(), null, []).index).toBe(0);
    expect(hear("my bike has a flat fire", emptyDraft(), []).service).toBe("flat-tire");
  });
});

describe("everyday replies", () => {
  const fuel = (family = "bike") => at("fuel", family, { answers: { fuel: "petrol" } });
  it.each([["2", "2"], ["rendu", "2"], ["Rendu podhum", "2"], ["just one", "1"], ["2 litres", "2"], ["ரெண்டு", "2"], ["5", null], ["two hundred rupees", null], ["full tank", null]])(
    "fuel for a bike: %s", (text, want) => expect(reply({ kind: "question", id: "qty" }, text, fuel())).toBe(want));
  it("says what we can bring when the amount isn't one of ours", () => {
    const step: Step = { kind: "question", id: "qty" };
    expect(amountsLine(step, fuel(), "5 litres")?.en).toBe("We can bring 1 or 2 litres.");
    expect(amountsLine(step, fuel("car"), "two hundred rupees")?.en).toBe("We can bring 2, 3 or 5 litres.");
    expect(amountsLine(step, fuel(), "hello")).toBeNull();
  });
  it.each([["both", ["front", "rear"]], ["rendum", ["front", "rear"]], ["rendu tyre-um", ["front", "rear"]], ["ரெண்டும்", ["front", "rear"]]])(
    "tyres of a bike: %s", (text, want) => expect((reply({ kind: "question", id: "tyre" }, text) as string[]).slice().sort()).toEqual(want));
  it("both of a car's four tyres needs a side", () => {
    const car = at("flat-tire", "car");
    expect(reply({ kind: "question", id: "tyre" }, "both", car)).toBeNull();
    expect((reply({ kind: "question", id: "tyre" }, "all four", car) as string[]).length).toBe(4);
  });
  it.each([
    ["everyone is okay", "no"], ["all safe", "no"], ["I am fine", "no"], ["we are all fine", "no"], ["illa yaarukkum illa", "no"], ["no one", "no"], ["no no", "no"], ["illa sir", "no"], ["யாருக்கும் இல்லை", "no"], ["ellaarum nalla irukkom", "no"],
    ["yes my wife", "yes"], ["aama, en friend", "yes"], ["konjam adi", "yes"],
    ["no idea", null], ["not sure", null], ["I'm fine but my friend is not", null], ["not everyone is okay", null], ["no he is in pain", null], ["no one is helping us", null], ["nobody can reach him", null], ["I hope he is ok", null], ["I am ok, he is in pain", null],
    ["no one is hurt", "no"], ["no, everyone is safe", "no"], ["we're fine", "no"],
  ])("is anyone hurt? %s → %s", (text, want) => expect(reply({ kind: "question", id: "hurt" }, text, at("sos", "car"))).toBe(want));
  it.each([["Yes", "yes"], ["That's right", "yes"], ["hmm yes", "yes"], ["correct dhaan", "yes"], ["inga dhaan", "yes"], ["No I am in Peelamedu", "map"], ["I am not there", "map"], ["athu illa, Saibaba colony", "map"], ["that's wrong", "map"], ["hello", null]])(
    "is this where you are? %s → %s", (text, want) => expect(reply({ kind: "location" }, text)).toBe(want));
  it.each([["Yes near Gandhipuram bus stand", "near Gandhipuram bus stand"], ["Nothing", "none"], ["no idea", "none"], ["இல்லை", "none"], ["onnum illa", "none"], ["No 5, Gandhi street", "No 5, Gandhi street"], ["Fair Price Shop", "Fair Price Shop"], ["yes", null]])(
    "landmark: %s", (text, want) => expect(reply({ kind: "landmark" }, text)).toBe(want));
  it("not knowing where to tow it opens the map", () => {
    expect(reply({ kind: "drop" }, "I don't know")).toBe("map");
    expect(applyReply(at("towing", "car"), { kind: "drop" }, "map", [], "voice").draft).toMatchObject({ dropAsked: true, dropText: "" });
  });
});

describe("questions to Thozhan are not answers", () => {
  it.each([
    ["How much will it cost?", "cost"], ["evlo aagum", "cost"], ["எவ்ளோ ஆகும்", "cost"], ["price enna", "cost"], ["eppo varuvaanga?", "time"], ["how long will it take", "time"], ["Repeat", "repeat"], ["enna?", "repeat"],
    ["Cancel", "cancel"], ["cancel pannunga", "cancel"], ["wait a minute", "wait"], ["oru nimisham", "wait"],
  ])("%s", (text, want) => expect(asideIn(text)).toBe(want));
  it.each(["Fair Price Shop", "Bus Stop", "Stop near the temple", "near Waiting Hall", "charge illa", "5 percent charge", "evlo charge irukku", "stopped on the road", "What Fit gym", "close to the petrol bunk", "Exit road", "enna problem nu theriyala"])(
    "may be an answer: %s", (text) => expect(asideIn(text)).toBeNull());
});
