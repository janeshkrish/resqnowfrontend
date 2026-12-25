import { expect, test, type Page } from "@playwright/test";

import { TECHNICIAN, fakeSocketServer } from "./fixtures/technicianPortal";

// Technician log in: two boxes and one button, in the technician's language. Our API is answered here,
// shaped as resqnowbackend/routes/technicians.js sends it.

const SHOTS = process.env.LOGIN_SHOTS_DIR;
const PHONE = "9876500000";
const PASSWORD = "e2e-right-password";

type Answer = { status: number; body: Record<string, unknown> } | "unreachable" | "slow";

async function openLogin(page: Page, { answer, path = "/technician/login", session = {}, lang }: {
  answer?: Answer;
  path?: string;
  session?: Record<string, string>;
  lang?: string;
} = {}) {
  const errors: string[] = [];
  const logins: Record<string, unknown>[] = [];
  const state = { answer };
  page.on("pageerror", (error) => errors.push(error.message));
  await fakeSocketServer(page);
  await page.addInitScript(([items, language]) => {
    if (window.sessionStorage.getItem("e2e-ready")) return;
    window.sessionStorage.setItem("e2e-ready", "1");
    Object.entries(items as Record<string, string>).forEach(([key, value]) => window.sessionStorage.setItem(key, value));
    if (language) window.localStorage.setItem("resqnow_technician_language", language as string);
  }, [session, lang ?? ""] as const);

  await page.route(/\/api\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    // Vite serves source files under /src; only the backend's API is ours to answer.
    if (!url.pathname.startsWith("/api/")) return route.fallback();
    const json = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/api/technicians/login") {
      logins.push(JSON.parse(request.postData() || "{}"));
      if (state.answer === "unreachable") return route.abort("internetdisconnected");
      if (state.answer === "slow") await new Promise((done) => setTimeout(done, 1500));
      else if (state.answer) return json(state.answer.status, state.answer.body);
      return json(200, { token: "e2e-technician-token", technician: TECHNICIAN });
    }
    const signedIn = request.headers().authorization === "Bearer e2e-technician-token";
    if (url.pathname === "/api/technicians/me") return signedIn ? json(200, TECHNICIAN) : json(401, { error: "Unauthorized" });
    return json(200, /requests|history|notifications|jobs|reviews/.test(url.pathname) ? [] : {});
  });
  await page.goto(path);
  await expect(page.getByTestId("technician-login")).toBeVisible();
  // The opening logo screen lies over every page for a moment.
  await expect(page.locator("h1.text-red-600")).toHaveCount(0);
  return { errors, logins, answerWith: (next?: Answer) => { state.answer = next; } };
}

const phone = (page: Page) => page.locator('.lg input[autocomplete="username"]');
const password = (page: Page) => page.locator('.lg input[autocomplete="current-password"]');
const go = (page: Page) => page.locator(".lg-go");
const banner = (page: Page) => page.getByRole("alert").filter({ has: page.locator("b") });
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 960;

async function fill(page: Page, secret = PASSWORD) {
  await phone(page).fill(PHONE);
  await password(page).fill(secret);
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
}

const sidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("shows the picture, two boxes and one button, without the site header or footer", async ({ page }) => {
  const { errors } = await openLogin(page);
  await expect(page.getByRole("heading", { level: 1, name: "Log in" })).toBeVisible();
  await expect(page.getByLabel("Mobile number")).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "password");
  await expect(page.locator(".lg input")).toHaveCount(2);
  await expect(go(page)).toHaveText("Log in");
  const picture = page.locator(".lg-pic");
  await expect(picture).toBeVisible();
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(1170);
  await expect(page.locator("header, footer")).toHaveCount(0);
  expect(await sidewaysScroll(page)).toBe(0);
  await shot(page, "1-log-in");
  expect(errors).toEqual([]);
});

test("call for help, join, forgot password and the logo go where they say", async ({ page }) => {
  await openLogin(page);
  await expect(page.getByRole("link", { name: "Call for help" })).toHaveAttribute("href", "tel:+919566510080");
  await expect(page.getByRole("link", { name: "Join as a partner" })).toHaveAttribute("href", "/technician/register");
  await expect(page.getByRole("link", { name: "Forgot password?" })).toHaveAttribute("href", "/technician/forgot-password");
  await expect(page.getByRole("link", { name: "ResQNow home" })).toHaveAttribute("href", "/");
  for (const name of ["Call for help", "Join as a partner", "Forgot password?"]) {
    expect((await page.getByRole("link", { name }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await page.getByRole("link", { name: "Join as a partner" }).click();
  await expect(page).toHaveURL(/\/technician\/register$/);
  await expect(page.getByTestId("technician-join")).toBeVisible();
});

test("logs in and opens the technician's Home", async ({ page }) => {
  const { errors, logins } = await openLogin(page);
  await phone(page).fill(" +91 98765-00000 ");
  await expect(phone(page)).toHaveValue("98765 00000");
  await password(page).fill(PASSWORD);
  await go(page).click();
  await expect(page).toHaveURL(/\/technician\/dashboard$/);
  // The app says it can show the choose-a-new-password screen; older apps leave this out.
  expect(logins).toEqual([{ phone: PHONE, password: PASSWORD, canChooseNewPassword: true }]);
  expect(errors).toEqual([]);
});

test("Enter logs in, and a slow answer can not be sent twice", async ({ page }) => {
  const { logins } = await openLogin(page, { answer: "slow" });
  await fill(page);
  await password(page).press("Enter");
  await expect(go(page)).toBeDisabled();
  await expect(go(page)).toContainText("Logging in");
  await go(page).click({ force: true });
  await expect(page).toHaveURL(/\/technician\/dashboard$/);
  expect(logins).toHaveLength(1);
});

test("goes back to the page that asked for the log in", async ({ page }) => {
  await openLogin(page, { session: { technicianReturnUrl: "/technician/earnings" } });
  await fill(page);
  await go(page).click();
  await expect(page).toHaveURL(/\/technician\/earnings$/);
  expect(await page.evaluate(() => sessionStorage.getItem("technicianReturnUrl"))).toBeNull();
});

test("a job alert tapped while logged out opens that job after the log in", async ({ page }) => {
  await openLogin(page, {
    session: {
      resqnow_pending_job_deeplink: "9003",
      resqnow_pending_job_offer_id: "77",
      resqnow_pending_job_alert_action: "view",
    },
  });
  const seen: string[] = [];
  page.on("framenavigated", (frame) => { if (frame === page.mainFrame()) seen.push(frame.url()); });
  await fill(page);
  await go(page).click();
  await expect(page).toHaveURL(/\/technician\//);
  await expect.poll(() => seen.some((url) => /\/technician\/dashboard\?jobId=9003&offerId=77&alertAction=view$/.test(url))).toBe(true);
  expect(await page.evaluate(() => sessionStorage.getItem("resqnow_pending_job_deeplink"))).toBeNull();
});

test("someone already logged in goes straight to Home", async ({ page }) => {
  await openLogin(page);
  await fill(page);
  await go(page).click();
  await expect(page).toHaveURL(/\/technician\/dashboard$/);
  await page.goto("/technician/login");
  await expect(page).toHaveURL(/\/technician\/dashboard$/);
});

const PROBLEMS: Array<[string, Answer, string, string]> = [
  ["a wrong password", { status: 401, body: { error: "Invalid credentials" } }, "wrong", "That didn’t work"],
  ["an account waiting for approval", { status: 403, body: { status: "pending_approval", error: "Pending" } }, "pending", "Not approved yet"],
  ["a rejected application", { status: 403, body: { status: "rejected", error: "Rejected" } }, "rejected", "Application not approved"],
  ["too many tries", { status: 429, body: { error: "Too many attempts." } }, "wait", "Too many tries"],
  ["a server problem", { status: 500, body: { error: "Internal server error" } }, "failed", "We could not log you in"],
  ["no internet", "unreachable", "offline", "No internet"],
];

for (const [name, answer, kind, title] of PROBLEMS) {
  test(`says plainly what went wrong: ${name}`, async ({ page }) => {
    const { errors } = await openLogin(page, { answer });
    await fill(page, "not-it");
    await go(page).click();
    await expect(banner(page)).toHaveAttribute("data-problem", kind);
    await expect(banner(page)).toContainText(title);
    await expect(page).toHaveURL(/\/technician\/login$/);
    // Nothing typed is lost, and only a wrong password blames the password box.
    await expect(phone(page)).toHaveValue("98765 00000");
    await expect(password(page)).toHaveValue("not-it");
    await expect(page.locator(".lg-field.is-bad")).toHaveCount(kind === "wrong" ? 1 : 0);
    expect(errors).toEqual([]);
  });
}

test("after wrong details the right ones log in", async ({ page }) => {
  const { answerWith } = await openLogin(page, { answer: { status: 401, body: { error: "Invalid credentials" } } });
  await fill(page, "not-it");
  await go(page).click();
  await expect(banner(page)).toBeVisible();
  await expect(page.locator(".lg.is-typing")).toHaveCount(0);
  await shot(page, "3-wrong-details");
  answerWith();
  await password(page).fill(PASSWORD);
  await expect(banner(page)).toHaveCount(0);
  await go(page).click();
  await expect(page).toHaveURL(/\/technician\/dashboard$/);
});

test("an empty box is pointed at, and nothing is sent", async ({ page }) => {
  const { logins } = await openLogin(page);
  await go(page).click();
  await expect(banner(page)).toContainText("Enter your mobile number and password.");
  await expect(phone(page)).toBeFocused();
  await phone(page).fill(PHONE);
  await go(page).click();
  await expect(banner(page)).toHaveAttribute("data-problem", "empty");
  await expect(password(page)).toBeFocused();
  expect(logins).toEqual([]);
});

for (const [name, typed] of [["too short", "98765"], ["not a mobile number", "1234567890"]]) {
  test(`a number that is ${name} is pointed at, and nothing is sent`, async ({ page }) => {
    const { logins } = await openLogin(page);
    await phone(page).fill(typed);
    await password(page).fill(PASSWORD);
    await go(page).click();
    await expect(banner(page)).toContainText("It must have 10 digits.");
    await expect(phone(page)).toBeFocused();
    await phone(page).fill(PHONE);
    await go(page).click();
    await expect(page).toHaveURL(/\/technician\/dashboard$/);
    expect(logins).toHaveLength(1);
  });
}

test("only digits stay in the number box, and an email is not accepted", async ({ page }) => {
  const { logins } = await openLogin(page);
  await phone(page).pressSequentially("arun@example.test");
  await expect(phone(page)).toHaveValue("");
  await phone(page).pressSequentially("98765000001234");
  await expect(phone(page)).toHaveValue("98765 00000");
  await phone(page).press("Backspace");
  await expect(phone(page)).toHaveValue("98765 0000");
  await password(page).fill(PASSWORD);
  await go(page).click();
  await expect(banner(page)).toHaveAttribute("data-problem", "number");
  expect(logins).toEqual([]);
});

test("the sign-up form says which number is for logging in", async ({ page }) => {
  await openLogin(page);
  await page.goto("/technician/register/form");
  const note = page.getByText("You log in with this number and your password.");
  await expect(note).toHaveCount(1);
  await expect(note).toBeVisible();
  await shot(page, "7-sign-up");
});

test("signing up asks for a password and the shop's place on the map before anything else can be filled in", async ({ page }) => {
  await openLogin(page, { path: "/technician/login" });
  await page.goto("/technician/register/form");
  await page.getByLabel(/Your Name/).fill("Arun Kumar");
  await page.getByLabel(/Shop Name/).fill("Arun Auto Care");
  await page.getByLabel(/Mobile Number/).fill("9876500000");
  await page.getByLabel(/Full Address/).fill("14 Avinashi Road");
  await page.getByLabel(/^State/).fill("Tamil Nadu");
  const next = page.getByRole("button", { name: "Continue", exact: true });
  const services = page.getByRole("heading", { name: "What do you work on?" });
  await next.click();
  await expect(page.getByText("Set a password. You need it to log in.")).toBeVisible();
  await page.getByLabel(/^Password/).fill("short");
  await next.click();
  await expect(page.getByText("Use at least 8 characters")).toBeVisible();
  await page.getByLabel(/^Password/).fill("road-side-9");
  await page.getByLabel(/Confirm Password/).fill("road-side-8");
  await next.click();
  await expect(page.getByText("The passwords do not match", { exact: true })).toBeVisible();
  await expect(services).toHaveCount(0);
  await page.getByLabel(/Confirm Password/).fill("road-side-9");
  // Jobs go to the garages near the customer, so the shop needs a place on the map: a tap is enough (T-55).
  await next.click();
  await expect(page.getByText("Place your shop on the map: use GPS, search for it, or tap the map.")).toBeVisible();
  await expect(services).toHaveCount(0);
  await page.locator(".leaflet-container").click();
  await next.click();
  await expect(services).toBeVisible();
});

for (const [status, code, message] of [
  [409, "phone_taken", "Another technician already uses this number."],
  [400, "phone_invalid", "Check your phone number. It must have 10 digits."],
] as const) {
  test(`changing the number in My details says when it can not be used: ${code}`, async ({ page }) => {
    await openLogin(page);
    await page.route(/\/api\/technicians\/me\/profile/, (route) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ code, error: "x" }) }));
    await fill(page);
    await go(page).click();
    await expect(page).toHaveURL(/\/technician\/dashboard$/);
    await page.goto("/technician/profile");
    await page.getByText("My details").first().click();
    await expect(page.getByText("You log in with this number.")).toBeVisible();
    await page.locator("input[name=phone]").fill("9777777777");
    await page.locator("form").filter({ has: page.locator("input[name=phone]") }).locator("button[type=submit]").click();
    await expect(page.getByText(message)).toBeVisible();
  });
}

test("the password can be shown and hidden, keeping what was typed", async ({ page }) => {
  await openLogin(page);
  await password(page).fill("open-sesame");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password(page)).toHaveAttribute("type", "text");
  await expect(password(page)).toHaveValue("open-sesame");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(password(page)).toHaveAttribute("type", "password");
});

test("while typing on a phone the button stays above the keyboard", async ({ page }) => {
  await openLogin(page);
  const picture = page.locator(".lg-pic");
  await phone(page).click();
  if (!isPhone(page)) {
    await expect(picture).toBeVisible();
    return;
  }
  await expect(picture).toBeHidden();
  await fill(page);
  await shot(page, "2-typing");
  // A phone keyboard takes about 300 px, even on a small phone.
  await page.setViewportSize({ width: 360, height: 640 });
  const button = (await go(page).boundingBox())!;
  expect(button.y + button.height).toBeLessThanOrEqual(640 - 300);
  expect(await sidewaysScroll(page)).toBe(0);
  await password(page).blur();
  await expect(picture).toBeVisible();
});

test("on a tablet held upright the picture fills the width", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openLogin(page);
  const picture = (await page.locator(".lg-pic").boundingBox())!;
  expect([picture.x, picture.width]).toEqual([0, 768]);
  expect(await sidewaysScroll(page)).toBe(0);
  await shot(page, "6-tablet");
});

test("one tap logs in while the keyboard is open", async ({ page }) => {
  const { logins } = await openLogin(page);
  await fill(page);
  await expect(password(page)).toBeFocused();
  const box = (await go(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(400); // a slow, heavy tap
  await page.mouse.up();
  await expect(page).toHaveURL(/\/technician\/dashboard$/);
  expect(logins).toHaveLength(1);
});

test("choosing Tamil changes the whole page and is remembered", async ({ page }) => {
  await openLogin(page);
  await page.getByRole("button", { name: "Change language" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, "5-language");
  await sheet.getByText("தமிழ்").first().click();
  await expect(page.locator("h1.lgp-title")).toHaveText("உள்நுழைக");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("h1.lgp-title")).toHaveText("உள்நுழைக");
  await expect(page.getByTestId("technician-login")).toHaveAttribute("lang", "ta");
});

for (const [lang, words] of [
  ["ta", { title: "உள்நுழைக", go: "உள்நுழை", help: "உதவிக்கு அழைக்கவும்", join: "பார்ட்னராகச் சேருங்கள்", wrong: "உள்நுழைய முடியவில்லை" }],
  ["hi", { title: "लॉग इन", go: "लॉग इन", help: "मदद के लिए कॉल करें", join: "पार्टनर बनें", wrong: "लॉग इन नहीं हुआ" }],
] as const) {
  test(`in ${lang} every word and every error fits, down to a small phone`, async ({ page }) => {
    await openLogin(page, { lang, answer: { status: 401, body: {} } });
    await expect(page.locator("h1.lgp-title")).toHaveText(words.title);
    await expect(go(page)).toHaveText(words.go);
    await expect(page.locator(".lgp-help")).toContainText(words.help);
    await expect(page.locator(".lgp-help")).toContainText(words.join);
    // Apart from the logo, nothing on the page is left in English.
    const shown = await page.locator("main.lg-panel").evaluate((panel) => {
      const copy = panel.cloneNode(true) as HTMLElement;
      copy.querySelectorAll(".rq-symbol").forEach((icon) => icon.remove());
      return copy.textContent ?? "";
    });
    expect(shown).not.toMatch(/[A-Za-z]{2,}/);
    await shot(page, `4-${lang}`);
    await fill(page, "not-it");
    await go(page).click();
    await expect(banner(page)).toContainText(words.wrong);
    if (isPhone(page)) await page.setViewportSize({ width: 320, height: 640 });
    expect(await sidewaysScroll(page)).toBe(0);
    const cut = await page.locator(".lgp-title, .lg-label, .lg-go, .lgp-help a, .lgp-forgot a, .lg-show, .lgp-banner b, .lgp-banner span")
      .evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== "inline").map((el) => el.className || el.textContent));
    expect(cut).toEqual([]);
  });
}
