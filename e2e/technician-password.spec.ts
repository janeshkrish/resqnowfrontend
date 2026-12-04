import { expect, test, type Page } from "@playwright/test";

import { TECHNICIAN, fakeSocketServer } from "./fixtures/technicianPortal";

// Forgot and change password without SMS: the technician asks for a call, the office reads out a
// temporary password, and the app then makes them choose their own. Our API is answered here, shaped
// as resqnowbackend/routes/technicians.js sends it.

const SHOTS = process.env.LOGIN_SHOTS_DIR;
const PHONE = "9876500000";
const TEMPORARY = "40817263";
const NEW_PASSWORD = "mango river 42";
const PUSH_TOKEN = "e2e-push-token";

type Answer = { status: number; body: Record<string, unknown> } | "unreachable";
type Call = { path: string; body: Record<string, unknown>; auth?: string };

async function open(page: Page, path: string, { signedIn = false, lang }: { signedIn?: boolean; lang?: string } = {}) {
  const errors: string[] = [];
  const calls: Call[] = [];
  const answers: Record<string, Answer | undefined> = {};
  page.on("pageerror", (error) => errors.push(error.message));
  await fakeSocketServer(page);
  await page.addInitScript(([me, signed, language, push]) => {
    if (window !== window.top) return;
    if (window.sessionStorage.getItem("e2e-ready")) return;
    window.sessionStorage.setItem("e2e-ready", "1");
    if (language) window.localStorage.setItem("resqnow_technician_language", language as string);
    if (signed) {
      window.localStorage.setItem("resqnow_technician_token", "e2e-technician-token");
      window.localStorage.setItem("resqnow_technician", me as string);
      window.localStorage.setItem("resqnow_push_device", JSON.stringify({ token: push, owner: "technician" }));
    }
  }, [JSON.stringify(TECHNICIAN), signedIn, lang ?? "", PUSH_TOKEN] as const);

  await page.route(/\/api\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/")) return route.fallback();
    const json = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const answer = answers[url.pathname];
    if (request.method() === "POST") {
      calls.push({ path: url.pathname, body: JSON.parse(request.postData() || "{}"), auth: request.headers().authorization });
      if (answer === "unreachable") return route.abort("internetdisconnected");
      if (answer) return json(answer.status, answer.body);
    }
    if (url.pathname === "/api/technicians/password-help") return json(202, { ok: true });
    if (url.pathname === "/api/technicians/login") {
      const body = JSON.parse(request.postData() || "{}");
      if (body.password === TEMPORARY) return json(200, { mustChangePassword: true, token: "e2e-choosing-token", name: TECHNICIAN.name });
      return json(200, { token: "e2e-technician-token", technician: TECHNICIAN });
    }
    if (url.pathname === "/api/technicians/me/password") return json(200, { token: "e2e-new-token", technician: TECHNICIAN });
    const auth = request.headers().authorization ?? "";
    const signed = auth === "Bearer e2e-technician-token" || auth === "Bearer e2e-new-token";
    if (url.pathname === "/api/technicians/me") return signed ? json(200, TECHNICIAN) : json(401, { error: "Unauthorized" });
    return json(200, /requests|history|notifications|jobs|reviews/.test(url.pathname) ? [] : {});
  });
  await page.goto(path);
  await expect(page.locator("h1.text-red-600")).toHaveCount(0);
  return { errors, calls, answer: (path: string, next?: Answer) => { answers[path] = next; } };
}

const go = (page: Page) => page.locator(".lg-go");
const banner = (page: Page) => page.getByRole("alert").filter({ has: page.locator("b") });
const sidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const helpCalls = (calls: Call[]) => calls.filter((call) => call.path === "/api/technicians/password-help");

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Let the quiet entrance finish so the picture shows the settled screen.
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null)));
  });
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-pw-${name}.png` });
}

test.describe("forgot password: ask for a call", () => {
  test("carries the number from log in, says how it works, and sends only the number", async ({ page }) => {
    const { errors, calls } = await open(page, "/technician/login");
    await page.locator('.lg input[autocomplete="username"]').fill(PHONE);
    // On a phone the links step aside while the keyboard is up.
    await page.locator('.lg input[autocomplete="username"]').blur();
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await expect(page).toHaveURL(/\/technician\/forgot-password$/);
    const screen = page.getByTestId("technician-password-help");
    await expect(screen.getByRole("heading", { level: 1, name: "Forgot your password?" })).toBeVisible();
    await expect(screen.getByLabel("Mobile number")).toHaveValue("98765 00000");
    const steps = screen.getByRole("list", { name: "How it works" }).getByRole("listitem");
    await expect(steps).toHaveText([/Tell us your mobile number/, /We call you on it/, /Log in with the password we tell you/]);
    await expect(screen.getByRole("link", { name: "Call ResQNow now" })).toHaveAttribute("href", /^tel:\+91/);
    await expect(screen.getByRole("link", { name: "Use email instead" })).toHaveAttribute("href", "/technician/forgot-password/email");
    expect((await go(page).boundingBox())!.height).toBeGreaterThanOrEqual(48);
    expect(await sidewaysScroll(page)).toBe(0);
    await shot(page, "1-ask");

    await go(page).click();
    await expect(screen.getByRole("heading", { level: 1, name: "Request sent" })).toBeVisible();
    await expect(screen).toContainText("We will call you on +91 98765 00000.");
    await expect(screen.getByRole("heading", { name: "When we call" })).toBeVisible();
    expect(helpCalls(calls)).toEqual([{ path: "/api/technicians/password-help", body: { phone: PHONE }, auth: undefined }]);
    expect(await sidewaysScroll(page)).toBe(0);
    await shot(page, "2-sent");

    // Back to log in keeps the number in the box.
    await page.getByRole("button", { name: "Back to log in" }).click();
    await expect(page).toHaveURL(/\/technician\/login$/);
    await expect(page.locator('.lg input[autocomplete="username"]')).toHaveValue("98765 00000");
    expect(errors).toEqual([]);
  });

  test("opening it again shows the request is on its way; a wrong number can be changed", async ({ page }) => {
    const { calls } = await open(page, "/technician/forgot-password");
    await page.getByLabel("Mobile number").fill(PHONE);
    await go(page).click();
    await expect(page.getByRole("heading", { name: "Request sent" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Request sent" })).toBeVisible();
    await page.getByRole("button", { name: "Wrong number? Change it" }).click();
    await expect(page.getByLabel("Mobile number")).toBeFocused();
    await page.getByLabel("Mobile number").fill("9123456780");
    await go(page).click();
    await expect(page.getByTestId("technician-password-help")).toContainText("+91 91234 56780");
    expect(helpCalls(calls).map((call) => call.body.phone)).toEqual([PHONE, "9123456780"]);
  });

  test("an empty or short number is pointed at, and nothing is sent", async ({ page }) => {
    const { calls } = await open(page, "/technician/forgot-password");
    await go(page).click();
    await expect(banner(page)).toHaveAttribute("data-problem", "empty");
    await expect(page.getByLabel("Mobile number")).toBeFocused();
    await page.getByLabel("Mobile number").fill("98765");
    await expect(banner(page)).toHaveCount(0);
    await go(page).click();
    await expect(banner(page)).toHaveAttribute("data-problem", "number");
    await expect(page.locator(".lg-field.is-bad")).toHaveCount(1);
    expect(helpCalls(calls)).toEqual([]);
  });

  for (const [name, answer, kind, title] of [
    ["no internet", "unreachable", "offline", "No internet"],
    ["too many asks", { status: 429, body: { error: "Too many requests" } }, "wait", "Too many tries"],
    ["a server problem", { status: 500, body: { error: "Internal" } }, "failed", "That did not go through"],
  ] as const) {
    test(`says plainly what went wrong: ${name}`, async ({ page }) => {
      const { errors, answer: answerWith } = await open(page, "/technician/forgot-password");
      answerWith("/api/technicians/password-help", answer as Answer);
      await page.getByLabel("Mobile number").fill(PHONE);
      await go(page).click();
      await expect(banner(page)).toHaveAttribute("data-problem", kind);
      await expect(banner(page)).toContainText(title);
      await expect(page.getByLabel("Mobile number")).toHaveValue("98765 00000");
      await expect(page.getByRole("heading", { name: "Request sent" })).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }

  test("speaks Tamil when the technician chose Tamil", async ({ page }) => {
    await open(page, "/technician/forgot-password", { lang: "ta" });
    await expect(page.getByRole("heading", { level: 1, name: "கடவுச்சொல் மறந்துவிட்டதா?" })).toBeVisible();
    await expect(go(page)).toContainText("அழைப்பைக் கோருங்கள்");
    expect(await sidewaysScroll(page)).toBe(0);
    await shot(page, "3-ask-tamil");
  });
});

test.describe("temporary password: choose your own", () => {
  async function logInWithTemporary(page: Page) {
    const opened = await open(page, "/technician/login");
    await page.locator('.lg input[autocomplete="username"]').fill(PHONE);
    await page.locator('.lg input[autocomplete="current-password"]').fill(TEMPORARY);
    await go(page).click();
    await expect(page).toHaveURL(/\/technician\/new-password$/);
    return opened;
  }

  test("asks for a new password once, sends it with the temporary login, and opens Home", async ({ page }) => {
    const { errors, calls } = await logInWithTemporary(page);
    const login = calls.find((call) => call.path === "/api/technicians/login")!;
    expect(login.body).toMatchObject({ phone: PHONE, password: TEMPORARY, canChooseNewPassword: true });
    const screen = page.getByTestId("technician-new-password");
    await expect(screen.getByRole("heading", { level: 1, name: "Choose your password" })).toBeVisible();
    await expect(screen).toContainText("Hi Arun.");
    const box = screen.getByLabel("New password");
    await expect(box).toHaveAttribute("type", "text");
    await expect(box).toHaveAttribute("autocomplete", "new-password");
    // The temporary login is never saved on the phone.
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("e2e-choosing-token");
    expect(await page.evaluate(() => localStorage.getItem("resqnow_technician_token"))).toBeNull();
    expect(await sidewaysScroll(page)).toBe(0);
    await shot(page, "4-choose");

    await box.fill("short");
    await expect(screen.locator(".lgp-rule")).not.toHaveClass(/is-met/);
    await go(page).click();
    await expect(banner(page)).toHaveAttribute("data-problem", "short");
    await box.fill("12345678");
    await expect(screen.locator(".lgp-rule")).toHaveClass(/is-met/);
    await go(page).click();
    await expect(banner(page)).toHaveAttribute("data-problem", "easy");
    await box.fill(TEMPORARY);
    await go(page).click();
    await expect(banner(page)).toHaveAttribute("data-problem", "same");
    await shot(page, "5-too-easy");
    expect(calls.filter((call) => call.path === "/api/technicians/me/password")).toEqual([]);

    await box.fill(NEW_PASSWORD);
    await go(page).click();
    await expect(page).toHaveURL(/\/technician\/dashboard$/);
    await expect(page.getByText("Password saved")).toBeVisible();
    const saved = calls.filter((call) => call.path === "/api/technicians/me/password");
    expect(saved).toEqual([{
      path: "/api/technicians/me/password",
      body: { currentPassword: TEMPORARY, newPassword: NEW_PASSWORD },
      auth: "Bearer e2e-choosing-token",
    }]);
    expect(await page.evaluate(() => localStorage.getItem("resqnow_technician_token"))).toBe("e2e-new-token");
    expect(errors).toEqual([]);
  });

  test("a rule only the server knows is said in the same words", async ({ page }) => {
    const { answer } = await logInWithTemporary(page);
    answer("/api/technicians/me/password", { status: 400, body: { status: "easy", error: "Too easy" } });
    await page.getByLabel("New password").fill("chennai2026");
    await go(page).click();
    await expect(banner(page)).toHaveAttribute("data-problem", "easy");
    await expect(banner(page)).toContainText("Too easy to guess");
    await expect(page).toHaveURL(/\/technician\/new-password$/);
  });

  test("when the temporary password ran out, it offers to ask again", async ({ page }) => {
    const { answer } = await logInWithTemporary(page);
    answer("/api/technicians/me/password", { status: 401, body: { status: "temporary_expired", error: "Expired" } });
    await page.getByLabel("New password").fill(NEW_PASSWORD);
    await go(page).click();
    await expect(banner(page)).toHaveAttribute("data-problem", "temporary_expired");
    await expect(page.getByLabel("New password")).toHaveCount(0);
    await page.getByRole("link", { name: "Ask for a call" }).click();
    await expect(page).toHaveURL(/\/technician\/forgot-password$/);
  });

  test("a reload goes back to log in, because the temporary login is kept only in memory", async ({ page }) => {
    await logInWithTemporary(page);
    await page.reload();
    await expect(page).toHaveURL(/\/technician\/login$/);
    await page.goto("/technician/new-password");
    await expect(page).toHaveURL(/\/technician\/login$/);
  });

  test("log in with an expired temporary password says so and blames the password box", async ({ page }) => {
    const { answer } = await open(page, "/technician/login");
    answer("/api/technicians/login", { status: 401, body: { status: "temporary_expired", error: "Expired" } });
    await page.locator('.lg input[autocomplete="username"]').fill(PHONE);
    await page.locator('.lg input[autocomplete="current-password"]').fill(TEMPORARY);
    await go(page).click();
    await expect(banner(page)).toHaveAttribute("data-problem", "expired");
    await expect(banner(page)).toContainText("This password has expired");
    await expect(page.locator(".lg-field.is-bad")).toHaveCount(1);
  });
});

test.describe("Me: change password", () => {
  async function openChange(page: Page) {
    const opened = await open(page, "/technician/profile?tab=security", { signedIn: true });
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByTestId("technician-change-password")).toBeVisible();
    return opened;
  }

  test("asks for the current password, keeps this phone's job alerts, and says other phones are logged out", async ({ page }) => {
    const { errors, calls } = await openChange(page);
    const form = page.getByTestId("technician-change-password");
    await expect(form).toContainText("Other phones logged in to your account will be logged out.");
    await expect(form.getByRole("link", { name: "Forgot your current password?" })).toHaveAttribute("href", "/technician/forgot-password");
    expect(await sidewaysScroll(page)).toBe(0);
    await shot(page, "6-change");

    await form.getByRole("button", { name: "Save password" }).click();
    await expect(form.getByRole("alert")).toHaveAttribute("data-problem", "empty");
    await expect(form.getByLabel("Current password")).toBeFocused();

    await form.getByLabel("Current password").fill("old-password-1");
    await form.getByLabel("New password").fill(NEW_PASSWORD);
    await form.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByText("Password changed. Other phones are logged out.")).toBeVisible();
    await expect(page.getByTestId("technician-security")).toBeVisible();
    expect(calls.filter((call) => call.path === "/api/technicians/me/password")).toEqual([{
      path: "/api/technicians/me/password",
      body: { currentPassword: "old-password-1", newPassword: NEW_PASSWORD, pushToken: PUSH_TOKEN },
      auth: "Bearer e2e-technician-token",
    }]);
    expect(await page.evaluate(() => localStorage.getItem("resqnow_technician_token"))).toBe("e2e-new-token");
    expect(errors).toEqual([]);
  });

  test("a wrong current password is said plainly and nothing typed is lost", async ({ page }) => {
    const { answer } = await openChange(page);
    answer("/api/technicians/me/password", { status: 400, body: { status: "wrong_current", error: "Wrong" } });
    const form = page.getByTestId("technician-change-password");
    await form.getByLabel("Current password").fill("not-it-at-all");
    await form.getByLabel("New password").fill(NEW_PASSWORD);
    await form.getByRole("button", { name: "Save password" }).click();
    await expect(form.getByRole("alert")).toHaveAttribute("data-problem", "wrong_current");
    await expect(form.getByRole("alert")).toContainText("Current password is not right");
    await expect(form.getByLabel("Current password")).toBeFocused();
    await expect(form.getByLabel("New password")).toHaveValue(NEW_PASSWORD);
    await expect(form.locator(".tp-input.is-bad")).toHaveCount(1);
    await shot(page, "7-change-wrong");
  });
});
