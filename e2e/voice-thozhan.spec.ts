import { expect, test, type Page } from "@playwright/test";
import { onPhone } from "./fixtures/layout";
import { openInAndroidApp } from "./fixtures/technicianPortal";
import { serveTestMap, type TestPlace } from "./fixtures/testMap";
import { countLight, drawn } from "./heyResQNowHelpers";

// ResQNow-Thozhan: the customer talks, the request form fills itself, and the form sends it as always.
// The microphone and the phone's voice are stand-ins (below), so the tests hear exactly what they say.

// Place search answers from one real Coimbatore place, matched on the first word heard.
const PLACES: TestPlace[] = [
  { id: "P1", name: "Gandhipuram Bus Stand", label: "Gandhipuram Bus Stand, Coimbatore", address: "Gandhipuram Bus Stand, Coimbatore", lat: 11.0183, lng: 76.9725, category: "TRANSPORT" },
];
const SHOTS = process.env.VOICE_SHOTS_DIR;
const HOME = { latitude: 11.0168, longitude: 76.9558 };
const GARAGE = [
  { id: 7, type: "bike", make: "Honda", model: "Activa 6G", license_plate: "TN37AB1234", status: "ready", created_at: "2026-01-01T00:00:00Z" },
  { id: 8, type: "car", make: "Hyundai", model: "i20", license_plate: "TN37CK4521", status: "ready", created_at: "2026-01-01T00:00:00Z" },
];

/** A real, playable WAV: `ms` of silence, as the natural voice's stand-in. */
function silentWav(ms: number) {
  const rate = 8000;
  const samples = Math.round((rate * ms) / 1000);
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + samples, 4); wav.write("WAVE", 8);
  wav.write("fmt ", 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34);
  wav.write("data", 36); wav.writeUInt32LE(samples, 40);
  return wav;
}

type Options = {
  enabled?: boolean; ai?: boolean; heard?: string[]; noMic?: boolean; micBlocked?: boolean; tamilVoice?: boolean; confidence?: number;
  /** The server's natural voice is on; `voiceFails` makes every line fail, so the phone's voice must take over. */
  naturalVoice?: boolean; voiceFails?: boolean;
  /** "Help Thozhan learn", as the server keeps it (chosen: the customer tapped yes or no). Left out: the server doesn't offer it. */
  learning?: { on: boolean; chosen: boolean; saved: number; down?: boolean };
};

async function openVoice(page: Page, path: string, { enabled = true, ai = false, heard = [], noMic = false, micBlocked = false, tamilVoice = true, naturalVoice = false, voiceFails = false, confidence, learning }: Options = {}) {
  const posts: Array<{ path: string; body: Record<string, unknown> }> = [];
  const spokenLines: Array<{ text: string; lang: string }> = [];
  const errors: string[] = [];
  let sentRequest: Record<string, unknown> | null = null;
  page.on("pageerror", (error) => errors.push(error.message));

  await page.addInitScript(({ heard, noMic, micBlocked, tamilVoice, confidence }) => {
    localStorage.setItem("resqnow_user_token", "e2e-customer-token");
    const w = window as unknown as Record<string, unknown>;
    w.__heard = heard;
    w.__spoken = [];
    w.__played = [];
    // The natural voice's audio: note each clip the page plays (the tap's silent unlock is a data: address, not a clip).
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (this.src.startsWith("blob:")) (w.__played as string[]).push(this.src);
      return play.call(this);
    };
    // The microphone: each tap hears the next phrase, half of it first as the words come in.
    // "first guess || second guess" gives the recogniser's other guesses too, as a real one does on a noisy road.
    class FakeRecognition {
      lang = ""; continuous = false; interimResults = true; maxAlternatives = 1;
      onresult: ((e: unknown) => void) | null = null; onerror: ((e: unknown) => void) | null = null; onend: (() => void) | null = null;
      start() {
        const langs = (w.__langs as string[] | undefined) ?? [];
        langs.push(this.lang);
        w.__langs = langs;
        const [phrase, ...others] = ((w.__heard as string[]).shift() ?? "").split(" || ");
        setTimeout(() => {
          if (micBlocked) { this.onerror?.({ error: "not-allowed" }); this.onend?.(); return; }
          if (!phrase) { this.onerror?.({ error: "no-speech" }); this.onend?.(); return; }
          const words = phrase.split(" ");
          this.onresult?.({ results: { length: 1, 0: { isFinal: false, 0: { transcript: words.slice(0, Math.ceil(words.length / 2)).join(" ") } } } });
          const guesses = Object.fromEntries([phrase, ...others.slice(0, this.maxAlternatives - 1)].map((transcript, i) => [i, i ? { transcript } : { transcript, confidence }]));
          setTimeout(() => { this.onresult?.({ results: { length: 1, 0: { isFinal: true, length: Object.keys(guesses).length, ...guesses } } }); this.onend?.(); }, 350);
        }, 250);
      }
      stop() {}
      abort() {}
    }
    if (noMic) { delete w.SpeechRecognition; delete w.webkitSpeechRecognition; }
    else { w.SpeechRecognition = FakeRecognition; w.webkitSpeechRecognition = FakeRecognition; }
    // A blocked microphone: the browser refuses it outright.
    if (micBlocked) {
      Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: () => Promise.reject(new DOMException("Permission denied", "NotAllowedError")) } });
    }
    // The phone's voices (Indian English, and Tamil unless this phone has none): note what was said, in which voice, and finish straight away.
    const voices = [{ lang: "en-IN", name: "English (India)" }, ...(tamilVoice ? [{ lang: "ta-IN", name: "Tamil (India)" }] : [])];
    w.SpeechSynthesisUtterance = class {
      text: string; lang = ""; voice: { name: string } | null = null; rate = 1; onend: (() => void) | null = null; onerror: (() => void) | null = null;
      constructor(text: string) { this.text = text; }
    };
    window.speechSynthesis.getVoices = () => voices as unknown as SpeechSynthesisVoice[];
    window.speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
      (w.__spoken as Array<{ text: string; voice: string }>).push({ text: u.text, voice: u.voice?.name ?? "" });
      setTimeout(() => u.onend?.(new Event("end") as SpeechSynthesisEvent), 30);
    };
    window.speechSynthesis.cancel = () => {};
  }, { heard, noMic, micBlocked, tamilVoice, confidence });

  await page.route((url) => url.hostname === "api.e2e.test", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const reply = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const json = () => { try { return JSON.parse(request.postData() || "{}"); } catch { return {}; } };

    if (url.pathname === "/api/auth/me") return reply(200, { id: 41, name: "Asha", email: "asha@example.test", phone: "9876543210", isVerified: true });
    if (url.pathname === "/api/voice/status") return reply(200, { enabled, ai: enabled && ai, voice: enabled && naturalVoice });
    if (learning && url.pathname.startsWith("/api/voice/learning")) {
      if (method !== "GET") posts.push({ path: `${method} ${url.pathname.replace(/[0-9a-f-]{36}/, ":key")}`, body: json() });
      if (url.pathname.endsWith("/sent") || method === "POST") return reply(200, { saved: learning.on });
      if (method === "PUT" && learning.down) return reply(500, { error: "down" });
      if (method === "PUT") { learning.on = json().on === true; learning.chosen = true; if (!learning.on) learning.saved = 0; }
      if (method === "DELETE") learning.saved = 0;
      return reply(200, { available: true, on: learning.on, chosen: learning.chosen, saved: learning.saved });
    }
    if (url.pathname === "/api/voice/speak" && method === "POST") {
      spokenLines.push(json());
      if (voiceFails) return reply(502, { error: "The natural voice is unavailable." });
      return route.fulfill({ status: 200, contentType: "audio/wav", body: silentWav(250) });
    }
    if (url.pathname === "/api/voice/understand" && method === "POST") { posts.push({ path: url.pathname, body: json() }); return reply(200, { result: {} }); }
    if (url.pathname === "/api/users/me/settings") return reply(200, {});
    if (url.pathname === "/api/vehicles" && method === "GET") return reply(200, GARAGE);
    if (url.pathname === "/api/vehicles" && method === "POST") return reply(201, { id: 99 });
    if (url.pathname === "/api/public/vehicle-photo") return reply(200, { photo: null });
    if (url.pathname === "/api/public/reverse-geocode") return reply(200, { display_name: "21, Race Course Road, Coimbatore", address: { suburb: "Race Course", road: "Race Course Road", city: "Coimbatore" } });
    if (url.pathname === "/api/public/service-prices") {
      return reply(200, { vehicle: url.searchParams.get("vehicle"), currency: "INR", services: [
        { service: "flat-tire", startingPrice: 99, technicians: 3 }, { service: "towing", startingPrice: 599, technicians: 2 }, { service: "winching", startingPrice: 999, technicians: 1 },
      ] });
    }
    if (url.pathname === "/api/public/route") return reply(404, {});
    if (url.pathname === "/api/pricing/towing-estimate") return reply(404, {});
    if (url.pathname === "/api/service-requests" && method === "POST") {
      sentRequest = json();
      posts.push({ path: url.pathname, body: sentRequest! });
      return reply(201, { id: 5601 });
    }
    if (url.pathname === "/api/service-requests/5601" && method === "GET" && sentRequest) {
      return reply(200, { ...sentRequest, id: 5601, _id: "5601", user_id: 41, status: "pending", payment_status: "pending", technician: null, created_at: new Date().toISOString() });
    }
    if (url.pathname === "/api/technicians/nearby") return reply(200, []);
    return reply(404, {});
  });
  await serveTestMap(page, { places: PLACES, matches: (place, typed) => place.label.toLowerCase().includes(typed.split(" ")[0]) });

  await page.goto(path);
  return { posts, errors, spokenLines };
}

/**
 * Taps the microphone once the page has settled. The dev server runs React's StrictMode, which
 * stops and restarts the page as it opens and cancels a tap made in that moment (3 of 10 did);
 * the built app has no StrictMode and keeps it.
 */
async function tapMic(page: Page) {
  const mic = page.locator(".vt-mic");
  await expect(mic).toBeVisible();
  await page.waitForLoadState("load");
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 100)))));
  await mic.click();
}

// Lets entrance animations finish before a screenshot, but never waits longer than three seconds.
const settled = (page: Page) => page.evaluate(() => Promise.race([
  Promise.all(document.getAnimations()
    .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
    .map((animation) => animation.finished.catch(() => undefined))),
  new Promise((resolve) => setTimeout(resolve, 3000)),
]));
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await settled(page);
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
};
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const thozhan = (page: Page) => page.locator(".vt-say").last();
const reply = (page: Page, name: string | RegExp) => page.locator(".vt-rep").filter({ hasText: name }).first();
const typeToThozhan = async (page: Page, text: string) => {
  await page.getByRole("button", { name: "Type instead" }).click();
  await page.getByLabel("Type to ResQNow-Thozhan").fill(text);
  await page.getByRole("button", { name: "Send", exact: true }).click();
};

// The request form is the same on both: a phone has a bar along the bottom, a computer a summary beside the questions.
const summary = (page: Page) => page.getByRole("complementary", { name: "Your request" });
const atStep = (page: Page, phone: string, computer: string, step: number) => expect(page.getByText(`${onPhone() ? phone : computer} · Step ${step} of 3`)).toBeVisible();
async function expectAnswers(page: Page, answers: string[]) {
  if (onPhone()) await expect(page.locator(".rqf-sum-chip")).toHaveText(answers);
  else for (const answer of answers) await expect(summary(page).getByText(answer, { exact: true })).toBeVisible();
}

/** Sends it: the slide on a phone, the button on a computer. */
async function slide(page: Page) {
  if (!onPhone()) { await page.getByTestId("request-send").click(); return; }
  const knob = page.locator(".rqf-knob");
  const track = page.locator(".rqf-slide");
  const from = (await knob.boundingBox())!;
  const to = (await track.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width - 10, from.y + from.height / 2, { steps: 12 });
  await page.mouse.up();
}

test.use({ geolocation: HOME, permissions: ["geolocation"] });
test.describe.configure({ timeout: 150_000 });

test('hiding during the first reply cancels speech and a resumed description still fills the draft', async ({page}) => {
  const {errors} = await openVoice(page, '/thozhan');
  await page.getByRole('button', { name: 'Type instead' }).click();
  await page.getByLabel('Type to ResQNow-Thozhan').fill('My car battery is dead');
  // Sent and hidden in one step: on a slow computer he would have started to speak in between.
  await page.getByRole('button', { name: 'Send', exact: true }).evaluate((send: HTMLElement) => {
    send.click();
    Object.defineProperty(document, 'visibilityState', {configurable:true, value:'hidden'});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.vt-name')).toContainText('Here for you');
  // The 420ms reply delay must elapse while hidden to exercise the cancellation race.
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => (window as unknown as {__spoken:unknown[]}).__spoken)).toEqual([]);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {configurable:true, value:'visible'});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await typeToThozhan(page, 'Actually my bike has a puncture near the bus stop');
  await expect(page.locator('.vt-tok').first()).toContainText('Puncture');
  await expect(page.locator('.vt-tok').nth(1)).toContainText('Bike');
  expect(errors).toEqual([]);
});

test("a wake session accepts a follow-up after speaking without another mic tap", async ({ page }) => {
  const { errors } = await openVoice(page, "/thozhan?wake=1", {
    heard: ["My car has a puncture", "Hyundai i20"],
  });
  await expect(page.locator(".vt-you")).toHaveCount(2, { timeout: 30000 });
  await expect(page.locator(".vt-you").nth(1)).toContainText("Hyundai i20");
  await expect(page.locator(".vt-tok").nth(1)).toContainText("i20");
  expect(errors).toEqual([]);
});

test("an uncertain transcript can be corrected before it changes the request", async ({ page }) => {
  const { errors } = await openVoice(page, "/thozhan", {
    heard: ["My car has a puncture"], confidence: 0.3,
  });
  await tapMic(page);
  await expect(page.getByLabel("Type to ResQNow-Thozhan")).toHaveValue("My car has a puncture");
  await expect(page.locator(".vt-you")).toHaveCount(0);
  await page.getByLabel("Type to ResQNow-Thozhan").fill("My car does not have a puncture. The battery is dead.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator(".vt-tok").first()).toContainText("Battery");
  expect(errors).toEqual([]);
});

test("on a noisy road, the recogniser's second guess in slang is the one Thozhan books", async ({ page }) => {
  const { errors } = await openVoice(page, "/thozhan", { heard: ["my bike has a pension || baik la punjar aayiduchu"] });
  await tapMic(page);
  // The customer's own words, as the guess that made sense, not the noise.
  await expect(page.locator(".vt-you").first()).toContainText("baik la punjar aayiduchu");
  await expect(page.locator(".vt-tok").first()).toContainText("Puncture");
  await expect(page.locator(".vt-tok").nth(1)).toContainText("Bike");
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "noisy-second-guess");
  expect(errors).toEqual([]);
});

test("our own model reads what the words alone don't say, and a child inside is still an emergency", async ({ page }) => {
  const { posts, errors } = await openVoice(page, "/thozhan", { ai: true });
  await typeToThozhan(page, "The door will not open and I cannot reach my little one");
  // The model may say "locked out", but only the customer says whether someone is inside.
  await expect(page.locator(".vt-tok").first()).toContainText("Locked out");
  await expect(page.locator(".vt-call")).toHaveCount(0);
  await typeToThozhan(page, "yes, my baby is inside");
  await expect(page.locator(".vt-call")).toHaveAttribute("href", "tel:112");
  expect(posts.filter((post) => post.path === "/api/voice/understand")).toEqual([]);
  expect(errors).toEqual([]);
});

test("the owner's script: a bike puncture said aloud, every form answer asked, sent as the form sends it", async ({ page }) => {
  const { posts, errors } = await openVoice(page, "/thozhan", { heard: ["Ennoda bike puncture aayiduchu"] });

  await expect(page.locator(".vt-hi")).toContainText("ResQNow-Thozhan");
  await expect(page.locator(".vt-try button")).toHaveCount(4);
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "hello");

  await tapMic(page);
  await expect(page.locator(".vt-you").first()).toContainText("Ennoda bike puncture aayiduchu");
  await expect(page.locator(".vt-you .uw.is-key").first()).toBeVisible();
  // Thozhan reacts, reads back what it heard, then asks about the saved bike.
  await expect(page.locator(".vt-thread")).toContainText("Aiyo, puncture-aa!");
  await expect(thozhan(page)).toContainText("thaana?");
  await shot(page, "garage");
  await reply(page, "Honda Activa 6G").click();

  // The saved "Activa 6G" isn't a catalog name, so (like the form) Thozhan asks its type.
  await reply(page, "Scooter").click();
  await expect(thozhan(page)).toContainText("tubeless");
  await reply(page, /^Tubeless$/).click();
  await expect(thozhan(page)).toContainText("Endha tyre");
  await reply(page, "Back tyre").click();
  await expect(reply(page, "Back tyre")).toHaveClass(/is-on/);
  await shot(page, "pick-tyre");
  await reply(page, "Avlo dhaan").click();
  await reply(page, "Only flat").click();

  // Where: the device's location, named the way the form names it.
  await expect(page.locator(".vt-place")).toContainText("Race Course");
  await expect(page.locator(".vt-tok").nth(2)).toContainText("Tubeless · Back tyre · Only flat");
  await shot(page, "location");
  await reply(page, "Aamaa, inga dhaan").click();
  await expect(thozhan(page)).toContainText("landmark");
  await typeToThozhan(page, "Opposite the bus stop");

  // The request form opens on its Confirm step, already filled in.
  await expect(page).toHaveURL(/\/request-service\/flat-tire\/bike$/, { timeout: 20_000 });
  await atStep(page, "Bike", "Two-wheeler", 3);
  await expectAnswers(page, ["Tubeless", "Back tyre", "Only flat"]);
  await expect(page.getByText(/Activa 6G/).first()).toBeVisible();
  await shot(page, "confirm");
  expect(errors).toEqual([]);
  await slide(page);

  await expect(page).toHaveURL(/\/request-service-tracking\/5601$/);
  const request = posts.find((entry) => entry.path === "/api/service-requests")!.body;
  expect(request).toMatchObject({
    service_type: "bike-flat-tire",
    vehicle_type: "bike",
    vehicle_brand: "Honda",
    vehicle_model: "Honda Activa 6G",
    vehicle_subtype: "scooter",
    contact_phone: "9876543210",
    location_lat: HOME.latitude,
    location_lng: HOME.longitude,
    details: {
      answers: [
        { id: "tyretype", value: "tubeless", label: "Tubeless" },
        { id: "tyre", value: ["rear"], label: "Back tyre" },
        { id: "damage", value: "flat", label: "Only flat" },
      ].map((a) => expect.objectContaining(a)),
      landmark: "Opposite the bus stop",
      note: "Ennoda bike puncture aayiduchu",
      channel: "voice",
    },
  });
  // It heard Tanglish in Indian English (English letters, as the word lists expect), and read every
  // Tanglish line aloud in Tamil script with the Tamil voice.
  const locales = await page.evaluate(() => (window as unknown as { __langs: string[] }).__langs);
  expect(locales.length).toBeGreaterThan(0);
  expect(locales.every(locale => locale === "en-IN")).toBe(true);
  const spoken = await page.evaluate(() => (window as unknown as { __spoken: Array<{ text: string; voice: string }> }).__spoken);
  // (The typed English landmark turns the talk to English at the end, and English is read by the English voice.)
  expect(spoken.filter((line) => line.voice === "Tamil (India)").length).toBeGreaterThan(5);
  for (const line of spoken) {
    if (line.voice === "Tamil (India)") expect(line.text).toMatch(/[\u0B80-\u0BFF]/);
    else expect(line.text, line.voice).not.toMatch(/[\u0B80-\u0BFF]/);
  }
  expect(spoken.map((line) => line.text).join(" ")).not.toMatch(/thaana|pannitten|sollunga/);
});

test("answers already in the first sentence aren't asked again; a warning from the form is said; the map opens on request", async ({ page }) => {
  const { errors } = await openVoice(page, "/thozhan");
  await typeToThozhan(page, "My car puncture, front left, tubeless");

  await expect(page.locator(".vt-thread")).toContainText("Oh no, a puncture!");
  await reply(page, "Hyundai i20").click();
  // The i20 is in the catalog: its size fills in, so the next question is the four-wheeler one.
  await expect(thozhan(page)).toContainText("stepney");
  await reply(page, "No, repair it").click();
  await reply(page, "Torn or cut").click();
  await expect(page.locator(".vt-thread")).toContainText("A torn tyre can’t be repaired");
  await shot(page, "callout");
  await reply(page, "Pick on the map").click();

  await expect(page).toHaveURL(/\/request-service\/flat-tire\/car$/, { timeout: 20_000 });
  await atStep(page, "Car", "Car", 2);
  await (onPhone() ? page.locator(".rqf-cta") : page.getByTestId("request-next")).click();
  await atStep(page, "Car", "Car", 3);
  await expectAnswers(page, ["Tubeless", "Front left tyre", "Repair it", "Torn or cut"]);
  expect(errors).toEqual([]);
});

test("towing: a safety tip on the highway, brand and model asked, then the form's map for the drop point", async ({ page }) => {
  const { errors } = await openVoice(page, "/thozhan", { heard: ["Highway-la lorry breakdown aayiduchu, tow venum"] });
  await tapMic(page);

  await expect(page.locator(".vt-thread")).toContainText("hazard light");
  await expect(thozhan(page)).toContainText("Brand, model sollunga");
  await shot(page, "brand");
  await reply(page, /^Tata$/).click();
  await reply(page, /^Ace$/).click();
  await expect(thozhan(page)).toContainText("Nagarudhaa?");
  await reply(page, "Yes, it moves").click();
  await reply(page, "Aamaa, inga dhaan").click();
  await expect(thozhan(page)).toContainText("Enga kondu poganum?");
  await typeToThozhan(page, "Gandhipuram bus stand");

  await expect(page).toHaveURL(/\/request-service\/towing\/commercial$/, { timeout: 20_000 });
  await atStep(page, "Commercial vehicle", "Commercial", 2);
  await expect(page.getByLabel("Take it to")).toHaveValue("Gandhipuram bus stand");
  expect(errors).toEqual([]);
});

test("sentences the word rules can't read are read by our own model on the phone, and no words are sent out for it", async ({ page }) => {
  const { posts, errors } = await openVoice(page, "/thozhan", { ai: true });
  await typeToThozhan(page, "en bike back wheel la suthama kaathu nikkala");
  await expect(page.locator(".vt-tok").first()).toContainText(/puncture|tyre/i);
  await expect(page.locator(".vt-tok").nth(1)).toContainText("Bike");
  await expect(page.locator(".vt-rep").first()).toBeVisible();
  await shot(page, "own-model");
  expect(posts.filter((post) => post.path === "/api/voice/understand")).toEqual([]);
  expect(await noSideScroll(page)).toBe(true);
  expect(errors).toEqual([]);
});

test("without the model file Thozhan carries on with the word rules and asks", async ({ page }) => {
  let asked = 0;
  // The file itself, not the dev server's small module that knows its address.
  await page.route((url) => url.pathname.endsWith("understanding.bin") && !url.search, (route) => { asked++; return route.abort(); });
  const { errors } = await openVoice(page, "/thozhan");
  await typeToThozhan(page, "en bike back wheel la suthama kaathu nikkala");
  await expect(page.locator(".vt-rep").first()).toBeVisible();
  expect(asked).toBeGreaterThan(0);
  await page.locator(".vt-rep").filter({ hasText: /puncture|tyre/i }).first().click();
  await expect(page.locator(".vt-tok").first()).toContainText(/puncture|tyre/i);
  expect(errors).toEqual([]);
});

test("voice can be switched off from the server: no card, and the page sends the customer home", async ({ page }) => {
  await openVoice(page, "/thozhan", { enabled: false });
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator(".vt-home-card")).toHaveCount(0);
});

test("the home screen and the request form lead to ResQNow-Thozhan when it's on", async ({ page }, testInfo) => {
  if (testInfo.project.name === "phone") {
    await openVoice(page, "/");
    await expect(page.locator(".vt-home-card")).toBeVisible();
    await shot(page, "home-card");
    await page.locator(".vt-home-card").click();
    await expect(page).toHaveURL(/\/thozhan$/);
  }
  await openVoice(page, "/request-service/battery/car");
  const link = page.getByRole("link", { name: /Prefer to talk\? Tell ResQNow-Thozhan/ });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/thozhan\?service=battery&family=car$/);
});

test("a blocked microphone says how to allow it, and typing opens", async ({ page }) => {
  const { errors } = await openVoice(page, "/thozhan", { micBlocked: true });
  await tapMic(page);
  await expect(page.getByRole("status")).toHaveText("Microphone blocked. Tap the lock by the web address to allow it, or type here.");
  await expect(page.getByLabel("Type to ResQNow-Thozhan")).toBeVisible();
  // The reason sits above the typing box, not under it.
  const reason = (await page.getByRole("status").boundingBox())!;
  const box = (await page.locator(".vt-type").boundingBox())!;
  expect(reason.y + reason.height).toBeLessThanOrEqual(box.y + 1);
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "mic-blocked");
  expect(errors).toEqual([]);
});

test("with no Tamil voice on the phone, Tanglish is shown but not read out in an English voice", async ({ page }) => {
  const { errors } = await openVoice(page, "/thozhan", { heard: ["Ennoda bike puncture aayiduchu"], tamilVoice: false });
  await tapMic(page);
  await expect(page.locator(".vt-thread")).toContainText("Aiyo, puncture-aa!");
  await expect(thozhan(page)).toContainText("thaana?");
  expect(await page.evaluate(() => (window as unknown as { __spoken: unknown[] }).__spoken)).toEqual([]);
  expect(errors).toEqual([]);
});

test("on a phone that can't listen, typing opens instead", async ({ page }) => {
  await openVoice(page, "/thozhan", { noMic: true });
  await tapMic(page);
  await expect(page.getByLabel("Type to ResQNow-Thozhan")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible();
});

test("the natural voice reads every Tanglish line in Tamil script, and the phone's voice stays quiet", async ({ page }) => {
  const { errors, spokenLines } = await openVoice(page, "/thozhan", { heard: ["Ennoda bike puncture aayiduchu"], naturalVoice: true });
  await tapMic(page);
  await expect(page.locator(".vt-thread")).toContainText("Aiyo, puncture-aa!");
  await expect(thozhan(page)).toContainText("thaana?");
  await reply(page, "Honda Activa 6G").click();
  await reply(page, "Scooter").click();
  await expect(thozhan(page)).toContainText("tubeless");
  await expect.poll(() => page.evaluate(() => (window as unknown as { __played: string[] }).__played.length)).toBeGreaterThanOrEqual(4);

  // Each line went to the natural voice as Tamil script, in Tamil; nothing was read by the phone.
  expect(spokenLines.length).toBeGreaterThanOrEqual(4);
  for (const line of spokenLines) {
    expect(line.lang).toBe("ta-IN");
    expect(line.text).toMatch(/[\u0B80-\u0BFF]/);
    expect(line.text).not.toMatch(/pannitten|thaana|tubeless-aa/);
  }
  expect(spokenLines.map((line) => line.text).join(" ")).toContain("அய்யோ, பஞ்சரா!");
  expect(await page.evaluate(() => (window as unknown as { __spoken: unknown[] }).__spoken)).toEqual([]);
  expect(errors).toEqual([]);
});

test("English is read in the natural voice's Indian English", async ({ page }) => {
  const { spokenLines } = await openVoice(page, "/thozhan", { heard: ["My car battery is dead"], naturalVoice: true });
  await tapMic(page);
  await expect(page.locator(".vt-thread")).toContainText("Noted:");
  await expect.poll(() => spokenLines.length).toBeGreaterThanOrEqual(2);
  for (const line of spokenLines) {
    expect(line.lang).toBe("en-IN");
    expect(line.text).not.toMatch(/[\u0B80-\u0BFF]/);
  }
});

test("when the natural voice fails, the phone's Tamil voice reads the line instead", async ({ page }) => {
  const { errors, spokenLines } = await openVoice(page, "/thozhan", { heard: ["Ennoda bike puncture aayiduchu"], naturalVoice: true, voiceFails: true });
  await tapMic(page);
  await expect(thozhan(page)).toContainText("thaana?");
  expect(spokenLines.length).toBeGreaterThanOrEqual(2);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __spoken: unknown[] }).__spoken.length)).toBeGreaterThanOrEqual(2);
  const spoken = await page.evaluate(() => (window as unknown as { __spoken: Array<{ text: string; voice: string }> }).__spoken);
  for (const line of spoken) {
    expect(line.voice).toBe("Tamil (India)");
    expect(line.text).toMatch(/[\u0B80-\u0BFF]/);
  }
  expect(await page.evaluate(() => (window as unknown as { __played: string[] }).__played)).toEqual([]);
  expect(errors).toEqual([]);
});

// Every service, said in Tanglish and answered with a tap at each question, reaches the request form,
// with every line spoken in the natural voice in Tamil script.
const EVERY_SERVICE: Array<{ service: string; family: string; say: string; pick?: RegExp }> = [
  { service: "sos", family: "car", say: "Emergency, car accident aayiduchu" },
  { service: "towing", family: "car", say: "En car breakdown aayiduchu, tow pannanum" },
  { service: "flat-tire", family: "bike", say: "Ennoda bike puncture aayiduchu" },
  { service: "battery", family: "car", say: "Car battery down aayiduchu" },
  { service: "mechanical", family: "bike", say: "Bike engine-la irundhu smoke varudhu" },
  { service: "fuel", family: "bike", say: "Bike-la petrol theernduchu" },
  { service: "lockout", family: "car", say: "Car key ulla maattikichu" },
  { service: "winching", family: "car", say: "En car kuzhila maattikichu" },
  { service: "ev-charging", family: "ev", say: "En EV scooter charge theernduchu" },
  { service: "other", family: "bike", say: "En bike-la oru problem", pick: /Roadside help/ },
];

for (const { service, family, say, pick } of EVERY_SERVICE) {
  test(`every service in Tanglish, to the form: ${service}`, async ({ page }) => {
    const { errors, spokenLines } = await openVoice(page, "/thozhan", { heard: [say], naturalVoice: true });
    await tapMic(page);
    const onForm = () => /\/request-service\//.test(new URL(page.url()).pathname);
    for (let turn = 0; turn < 40 && !onForm(); turn++) {
      await page.waitForFunction(() => /\/request-service\//.test(location.pathname) || document.querySelector(".vt-rep:not([disabled])"), null, { timeout: 30_000 });
      if (onForm()) break;
      const lines = await page.locator(".vt-say").count();
      const replies = page.locator(".vt-rep:not([disabled])");
      const preferred = pick ? replies.filter({ hasText: pick }) : null;
      // A pick-all question has its own finishing button ("Skip" until something is picked); the caption may say "talking".
      if (await page.locator(".vt-rep.is-main").filter({ hasText: /^(Skip|Avlo dhaan)$/ }).count()) {
        // A pick-all question: pick the first, and "Avlo dhaan" appears once it shows as picked.
        const first = page.locator(".vt-rep:not(.is-main)").first();
        await first.click();
        await expect(first).toHaveClass(/is-on/);
        await reply(page, "Avlo dhaan").click();
      } else if (preferred && (await preferred.count())) {
        await preferred.first().click();
      } else {
        await replies.first().click();
      }
      await page.waitForFunction((seen) => /\/request-service\//.test(location.pathname) || document.querySelectorAll(".vt-say").length > seen, lines, { timeout: 30_000 });
    }
    // The form opens with what was said (switching to towing on the way is the form's own advice).
    await expect(page).toHaveURL(new RegExp(`/request-service/(${service}|towing)/${family}`));
    expect(spokenLines.length).toBeGreaterThanOrEqual(3);
    for (const line of spokenLines) {
      expect(line.lang, line.text).toBe("ta-IN");
      expect(line.text).toMatch(/[\u0B80-\u0BFF]/);
    }
    expect(await page.evaluate(() => (window as unknown as { __spoken: unknown[] }).__spoken)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("it stays smooth: everything that moves is moved by the graphics chip, and nothing redraws while nobody talks", async ({ page }) => {
  await countLight(page);
  const { errors } = await openVoice(page, "/thozhan", { heard: ["Ennoda bike puncture aayiduchu"] });
  await tapMic(page);
  await expect(page.locator(".vt-say").last()).toContainText("thaana?");
  // Blur, shadows, sizes, colours and custom properties animate on the main thread and made the old screen lag.
  const slow = await page.evaluate(() => document.getAnimations().flatMap((animation) => {
    const target = (animation.effect as KeyframeEffect | null)?.target as Element | null;
    // The eyes change shape with the mood: tiny, and only when the mood changes, never in a loop.
    if (!target?.closest(".vt") || target.matches(".thz-eye")) return [];
    const moved = new Set<string>();
    for (const frame of (animation.effect as KeyframeEffect).getKeyframes()) for (const key of Object.keys(frame)) if (!["offset", "computedOffset", "easing", "composite"].includes(key)) moved.add(key);
    if (animation instanceof CSSTransition) moved.add(animation.transitionProperty);
    const name = (animation as CSSAnimation).animationName ?? (animation as CSSTransition).transitionProperty;
    return [...moved].filter((key) => !["transform", "opacity", "translate", "scale", "rotate"].includes(key)).map((key) => `${name}: ${key}`);
  }));
  expect(slow).toEqual([]);
  // The red light is one picture made on the graphics chip. While nobody talks it isn't redrawn, so a waiting screen costs nothing.
  await expect(page.locator(".vt canvas")).toHaveCount(1);
  expect(await drawn(page)).toBeGreaterThan(20);
  await expect(page.locator(".vt-name")).toContainText("Here for you");
  await expect.poll(async () => { const before = await drawn(page); await page.waitForTimeout(1500); return (await drawn(page)) - before; }, { timeout: 20_000 }).toBe(0);
  expect(errors).toEqual([]);
});

test("a fire said while Thozhan is asking something else: call 112 first, and the request is an emergency", async ({ page }) => {
  const { errors } = await openVoice(page, "/thozhan");
  await typeToThozhan(page, "Honda Shine puncture aayiduchu");
  await expect(page.locator(".vt-rep").first()).toBeVisible();
  await typeToThozhan(page, "vandi thee pidichiruchu");
  const call = page.locator(".vt-call");
  await expect(call).toHaveAttribute("href", "tel:112");
  await expect(call).toBeInViewport();
  // Never squeezed by a long conversation: it is the button that matters most.
  expect((await call.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await expect(page.locator(".vt-tok").first()).toContainText("Emergency");
  await expect(reply(page, /^Yes/)).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "fire");
  expect(errors).toEqual([]);
});

test("a hurt person comes before the accident, and bare everyday replies are understood", async ({ page }) => {
  const { errors } = await openVoice(page, "/thozhan");
  await typeToThozhan(page, "We met with an accident, my friend is bleeding");
  await expect(page.locator(".vt-call")).toHaveAttribute("href", "tel:108");
  await expect(page.locator(".vt-tok").first()).toContainText("Emergency");
  await shot(page, "hurt");

  await page.goto("/thozhan");
  await typeToThozhan(page, "Honda Shine petrol theerndhu pochu");
  await expect(reply(page, "2 litres")).toBeVisible();
  await typeToThozhan(page, "5 litres");
  await expect(page.locator(".vt-say").filter({ hasText: /1 (or|illa|அல்லது) 2/ }).first()).toBeVisible();
  await typeToThozhan(page, "How much will it cost?");
  await expect(page.locator(".vt-say").filter({ hasText: /pay only after the work|Velai mudinja/ }).first()).toBeVisible();
  await expect(reply(page, "2 litres")).toBeVisible();
  await typeToThozhan(page, "rendu");
  await expect(page.locator(".vt-tok").filter({ hasText: "2 litres" }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

const notice = (page: Page) => page.locator(".vt-notice");
const learningPosts = (posts: Array<{ path: string }>) => posts.filter((post) => post.path.includes("learning"));

test("Help Thozhan learn is on until the customer turns it off: the notice says so first, and OK is kept as their yes", async ({ page }) => {
  const learning = { on: true, chosen: false, saved: 0 };
  const { posts, errors } = await openVoice(page, "/thozhan", { learning });
  await expect(notice(page)).toBeInViewport({ ratio: 0.99 });
  await expect(notice(page).getByRole("button")).toHaveCount(3);
  for (const button of await notice(page).locator("div button").all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "learn-notice");
  await notice(page).locator(".is-main").click();
  await expect(notice(page)).toHaveCount(0);
  await expect(page.locator(".vt-learn")).toHaveText("Help Thozhan learn: on");
  expect(posts.at(-1)).toEqual({ path: "PUT /api/voice/learning", body: { on: true, policyVersion: "2026-12-23" } });

  await page.locator(".vt-learn").click();
  const choice = page.getByRole("switch", { name: onPhone() ? /Share what I say to Thozhan/ : "Help Thozhan learn" });
  // How much is saved: inside the switch on a phone, beside it on a computer.
  const row = onPhone() ? choice : page.getByRole("listitem").filter({ has: choice });
  await expect(choice).toHaveAttribute("aria-checked", "true");
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "learn-on");
  learning.saved = 3;
  await page.reload();
  await expect(row).toContainText("3 sentences saved");
  await page.getByRole("button", { name: onPhone() ? /Delete what’s saved/ : "Delete what is saved" }).click();
  if (onPhone()) await expect(row).toContainText("0 sentences saved");
  else await expect(row).not.toContainText("saved");
  await expect(choice).toHaveAttribute("aria-checked", "true");
  await choice.click();
  await expect(choice).toHaveAttribute("aria-checked", "false");
  expect(posts.at(-1)!.body).toMatchObject({ on: false });

  await page.getByRole("link", { name: onPhone() ? /how we use your voice/ : "How it is used" }).click();
  await expect(page.getByRole("heading", { name: onPhone() ? "4. Talking to ResQNow-Thozhan" : "Talking to ResQNow-Thozhan" })).toBeInViewport();
  await expect(page.getByText("Last updated: 24 December 2026")).toBeAttached();
  expect(await noSideScroll(page)).toBe(true);
  expect(errors).toEqual([]);
});

test("Turn off on the notice counts from that tap, even when the server can't be reached", async ({ page }) => {
  const learning = { on: true, chosen: false, saved: 0, down: true };
  const { posts, errors } = await openVoice(page, "/settings", { learning });
  await expect(page.getByText("Help Thozhan learn")).toBeVisible();
  await page.goto("/thozhan");
  await expect(notice(page)).toBeVisible();
  await page.waitForTimeout(1600); // long enough on the screen to count as seen
  await notice(page).locator("div button").first().click();
  await expect(notice(page).getByRole("alert")).toBeVisible();
  await typeToThozhan(page, "Honda Activa 6G rear tyre puncture, tubeless");
  await expect(page.locator(".vt-rep").first()).toBeVisible();
  await page.getByRole("button", { name: "Close ResQNow-Thozhan" }).click();
  await page.waitForTimeout(500);
  expect(learningPosts(posts).map((post) => post.path)).toEqual(["PUT /api/voice/learning"]);
  learning.down = false;
  await page.goto("/thozhan");
  await notice(page).locator("div button").first().click();
  await expect(page.locator(".vt-learn")).toHaveText("Help Thozhan learn: off");
  expect(learning).toMatchObject({ on: false, chosen: true });
  expect(errors).toEqual([]);
});

test("in an emergency there is no notice, and nothing is saved that the customer was not told about", async ({ page }) => {
  const { posts, errors } = await openVoice(page, "/thozhan", { learning: { on: true, chosen: false, saved: 0 }, heard: ["my friend is bleeding"] });
  await page.getByRole("button", { name: "Talk to ResQNow-Thozhan", exact: true }).last().click();
  await expect(page.locator(".vt-call")).toHaveAttribute("href", "tel:108");
  await expect(notice(page)).toHaveCount(0);
  await shot(page, "learn-emergency");
  expect(errors).toEqual([]);
  expect(learningPosts(posts)).toEqual([]);
});

// Google Play: an app may save this only after a tap to accept; leaving the question unanswered is a no.
test("in the Android app Thozhan asks first: nothing is saved without a yes, and a no is kept", async ({ page }) => {
  const learning = { on: true, chosen: false, saved: 0 };
  await openInAndroidApp(page);
  const { posts, errors } = await openVoice(page, "/settings", { learning });
  // Moves inside the app, as a tap on a link does: a fresh page load would cut the talk off before it can end.
  const goInside = (path: string) => page.evaluate((to) => {
    history.pushState({ idx: (history.state?.idx ?? 0) + 1, key: String(Math.random()), usr: null }, "", to);
    dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
  }, path);
  await expect(page.getByText("Help Thozhan learn")).toBeVisible();
  await expect(page.getByTestId("app-splash")).toHaveCount(0);
  await goInside("/thozhan");
  const talkAndLeave = async () => {
    await typeToThozhan(page, "Honda Activa 6G rear tyre puncture, tubeless");
    await expect(page.locator(".vt-rep").first()).toBeVisible();
    await page.getByRole("button", { name: "Close ResQNow-Thozhan" }).click();
    await expect(page.locator(".vt-say")).toHaveCount(0);
    await page.waitForTimeout(500);
  };
  await expect(notice(page)).toBeInViewport({ ratio: 0.99 });
  await expect(notice(page).locator("b")).toHaveText(/kathukkalaama\?|learn from your words\?|கற்றுக்கொள்ளலாமா\?/);
  for (const button of await notice(page).locator("div button").all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "learn-app-asks");
  await page.waitForTimeout(1600); // on the website this long would count as seen
  await talkAndLeave();
  expect(learningPosts(posts)).toEqual([]);

  await goInside("/settings?tab=learning");
  const choice = page.getByRole("switch", { name: onPhone() ? /Share what I say to Thozhan/ : "Help Thozhan learn" });
  await expect(choice).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText("In this app, nothing is saved unless you turn it on.")).toBeVisible();
  await shot(page, "learn-app-settings");

  await goInside("/thozhan");
  await notice(page).locator(".is-main").click();
  await expect(page.locator(".vt-learn")).toHaveText("Help Thozhan learn: on");
  expect(learningPosts(posts)).toEqual([{ path: "PUT /api/voice/learning", body: { on: true, policyVersion: "2026-12-23" } }]);
  await talkAndLeave();
  await expect.poll(() => learningPosts(posts).map((post) => post.path)).toEqual(["PUT /api/voice/learning", "POST /api/voice/learning/conversations"]);

  Object.assign(learning, { on: true, chosen: false });
  await page.goto("/settings");
  await expect(page.getByText("Help Thozhan learn")).toBeVisible();
  await goInside("/thozhan");
  await notice(page).locator("div button").first().click();
  await expect(page.locator(".vt-learn")).toHaveText("Help Thozhan learn: off");
  expect(learning).toMatchObject({ on: false, chosen: true });
  await talkAndLeave();
  expect(learningPosts(posts)).toHaveLength(3); // the yes, that talk, and the no
  expect(errors).toEqual([]);
});

for (const [on, chosen] of [[false, true], [true, true], [true, false]]) {
  test(`with learning ${on ? "on" : "off"}${chosen ? "" : " by default"}, a finished talk ${on ? "is shared without its places, then confirmed by the sent form" : "shares nothing"}`, async ({ page }) => {
    const { posts, errors } = await openVoice(page, "/thozhan", { learning: { on, chosen, saved: 0 } });
    if (chosen) await expect(page.locator(".vt-learn")).toContainText(on ? "on" : "off");
    else { await expect(notice(page)).toBeInViewport(); await page.waitForTimeout(1600); }
    await typeToThozhan(page, "Honda Activa 6G rear tyre puncture, tubeless, no spare");
    // Whatever the form still needs is tapped, until the place and the landmark.
    for (let i = 0; i < 8; i++) {
      await expect(page.locator(".vt-rep, .rqf-knob, [data-testid=request-send]").first()).toBeVisible();
      await expect(page.locator(".vt-say").last()).toBeVisible();
      if (await page.getByText(/landmark/i).last().isVisible().catch(() => false)) break;
      await page.locator(".vt-rep").first().click();
      await page.waitForTimeout(1500);
    }
    await typeToThozhan(page, "12 Gandhi Street");
    await expect(onPhone() ? page.locator(".rqf-knob") : page.getByTestId("request-send")).toBeVisible({ timeout: 30000 });
    await slide(page);
    await expect.poll(() => posts.some((post) => post.path === "/api/service-requests")).toBe(true);
    const shared = posts.filter((post) => post.path.includes("learning"));
    if (!on) { expect(shared).toEqual([]); return; }
    await expect.poll(() => posts.filter((post) => post.path.includes("learning")).length).toBe(2);
    const [talk, sent] = posts.filter((post) => post.path.includes("learning"));
    expect(talk).toMatchObject({ path: "POST /api/voice/learning/conversations", body: { outcome: "form", policyVersion: "2026-12-23", understood: { service: "flat-tire", family: "bike" } } });
    const turns = talk.body.turns as Array<Record<string, unknown>>;
    expect(turns[0]).toMatchObject({ asked: "start", via: "typed", result: "understood", said: "Honda Activa 6G rear tyre puncture, tubeless, no spare" });
    expect(turns.at(-1)).toMatchObject({ asked: "landmark" });
    expect(JSON.stringify(talk.body)).not.toContain("Gandhi");
    expect(sent).toMatchObject({ path: "POST /api/voice/learning/conversations/:key/sent", body: { service: "flat-tire", family: "bike" } });
    expect(errors).toEqual([]);
  });
}
