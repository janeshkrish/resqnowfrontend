import { expect, test, type Page } from "@playwright/test";

import { onPhone, SITE } from "./fixtures/layout";

const SHOTS = process.env.PAGES_SHOTS_DIR;

type Json = Record<string, unknown>;
type Options = {
  me?: Json;
  settings?: Record<string, Json>;
  failSettings?: boolean;
  path?: string;
  plans?: Json[];
};

const ME = { id: 41, name: "Asha Raman", email: "asha@example.test", phone: "9876543210", birthday: "1994-03-12", gender: "female", isVerified: true, subscription: "free", googleId: null };
const VEHICLES = [
  { id: 1, type: "car", make: "Maruti Suzuki", model: "Swift", license_plate: "TN37AB1234", status: "ready", created_at: "2026-09-01T07:30:00Z" },
  { id: 2, type: "bike", make: "Honda", model: "Activa 6G", license_plate: "TN38CD5678", status: "ready", created_at: "2026-09-03T07:30:00Z" },
];
// A paid plan, as the server has it while the office sells one. Without it only the free plan is there (T-06).
const PLANS = [
  { id: "free", name: "PAY-AS-YOU-GO", amount: 0, period: "per month", description: "Use only when you need it", features: ["Live technician tracking"], active: true, display_order: 0 },
  { id: "basic", name: "SMART CARE", amount: 99, period: "per month", description: "Save money. Get priority.", features: ["Zero platform fee on all services"], recommended: true, active: true, display_order: 1 },
];
// Noon-ish times in the month the tests run in, so the month a request falls in is the same in every time zone.
const thisMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01T07:30:00Z`;
};
const requests = () => [
  { id: 5502, service_type: "lockout", vehicle_type: "car", vehicle_model: "Maruti Suzuki Swift", status: "on_the_way", created_at: thisMonth() },
  { id: 5488, service_type: "towing", vehicle_type: "car", vehicle_model: "Maruti Suzuki Swift", status: "completed", created_at: thisMonth() },
  { id: 5481, service_type: "fuel", vehicle_type: "bike", vehicle_model: "Honda Activa 6G", status: "paid", created_at: thisMonth() },
  { id: 5467, service_type: "flat-tire", vehicle_type: "bike", vehicle_model: "Honda Activa 6G", status: "cancelled", created_at: thisMonth() },
  { id: 5431, service_type: "battery", vehicle_type: "car", vehicle_model: "Hyundai i20", status: "completed", created_at: "2021-01-15T07:30:00Z" },
];

async function openAccount(page: Page, { me = {}, settings = {}, failSettings = false, path = "/settings", plans = PLANS.slice(0, 1) }: Options = {}) {
  const calls: string[] = [];
  const errors: string[] = [];
  let account: Json = { ...ME, ...me };
  let saved: Record<string, Json> = { ...settings };
  page.on("pageerror", (error) => errors.push(error.message));
  // A signed-in customer: the test token only ever reaches the mocked API below.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("e2e-signed-in")) {
      localStorage.setItem("resqnow_user_token", "e2e-customer-token");
      sessionStorage.setItem("e2e-signed-in", "1");
    }
  });
  await page.route((url) => url.hostname === "api.e2e.test", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const reply = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    // Navigation telemetry is separate from the account mutations asserted below.
    if (url.pathname === "/api/page-visits" && method === "POST") return reply(200, { success: true });
    if (method !== "GET") calls.push(`${method} ${url.pathname} ${request.postData() ?? ""}`.trim());
    if (url.pathname === "/api/auth/me") return reply(200, account);
    if (url.pathname === "/api/password-recovery/user/status") return reply(200, { email: account.email, hasPassword: !account.googleId, verified: true });
    if (url.pathname === "/api/password-recovery/user/request" && method === "POST") return reply(200, { message: "If this account has a verified recovery email, a password reset link will be sent. Check your inbox and spam folder." });
    if (url.pathname === "/api/auth/logout") return reply(200, { success: true });
    if (url.pathname === "/api/vehicles") return reply(200, VEHICLES);
    if (url.pathname === "/api/public/site") return reply(200, SITE);
    if (url.pathname === "/api/payments/config") return reply(200, { subscription_plans: plans });
    if (url.pathname === "/api/service-requests") return reply(200, requests());
    if (url.pathname === "/api/users/41" && method === "PUT") {
      account = { ...account, ...JSON.parse(request.postData() || "{}") };
      return reply(200, { message: "Profile updated", user: account });
    }
    if (url.pathname === "/api/users/me/settings" && method === "GET") return reply(200, saved);
    if (url.pathname === "/api/users/me/settings" && method === "PATCH") {
      if (failSettings) return reply(500, { error: "Failed" });
      const patch = JSON.parse(request.postData() || "{}") as Record<string, Json>;
      for (const [group, values] of Object.entries(patch)) saved = { ...saved, [group]: { ...(saved[group] || {}), ...values } };
      return reply(200, { settings: saved });
    }
    return reply(404, {});
  });
  await page.goto(path);
  return { calls, errors };
}

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-account-${name}.png`, fullPage: false });
};

test("Account: who you are, the three shortcuts, the plan and the settings list", async ({ page, isMobile }) => {
  if (!onPhone()) return onComputer.settings(page);
  const { calls, errors } = await openAccount(page);

  await expect(page.getByRole("heading", { name: "Asha Raman", level: 1 })).toBeVisible();
  await expect(page.locator(".rq-ac-pill")).toHaveText(/^paymentsPay as you go$/);
  await expect(page.getByText("9876543210 · asha@example.test")).toBeVisible();
  await expect(page.getByRole("button", { name: "Your details", exact: true }).first()).toHaveText("AR");
  await expect(page.locator(".rq-ac-nudge")).toHaveCount(0);

  // The three places opened most, each with its own live count.
  const garage = page.getByRole("link", { name: "My garage 2 vehicles" });
  await expect(garage).toHaveAttribute("href", "/my-garage");
  await expect(garage.locator("img")).toHaveAttribute("src", "/images/vehicles/car.webp");
  await expect(page.getByRole("button", { name: "Requests 5 so far" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Help Call or chat" })).toBeVisible();

  // The office sells no paid plan, so none is offered.
  await expect(page.locator(".rq-ac-plan")).toHaveCount(0);
  await expect(page.locator('a[href="/subscription"]')).toHaveCount(0);

  // The settings list, with what is chosen now.
  const list = page.locator(".rq-ac-list");
  await expect(list.locator(".rq-ac-row")).toHaveCount(6);
  // Checklist #18: phone alerts are on until the customer turns them off.
  await expect(list.getByRole("button", { name: "Alerts On" })).toBeVisible();
  await expect(list.getByRole("button", { name: "Appearance Match phone" })).toBeVisible();
  await expect(list.getByRole("link", { name: "Work with ResQNow Join as a technician" })).toHaveAttribute("href", "/technician/login");
  const foot = page.locator(".rq-ac-foot");
  await expect(foot.getByRole("link", { name: "Terms of service" })).toHaveAttribute("href", "/terms-of-service");
  await expect(foot.getByRole("link", { name: "Privacy policy" })).toHaveAttribute("href", "/privacy-policy");

  expect(await noSideScroll(page)).toBe(true);
  if (isMobile) {
    // The page brings its own heading; the bottom bar shows where you are.
    await expect(page.getByAltText("ResQNow Logo")).toBeHidden();
    await expect(page.getByRole("link", { name: /account/i })).toHaveAttribute("aria-current", "page");
  }
  await shot(page, "main");

  // Opening the page is read-only for account data; navigation telemetry is separate.
  expect(calls).toEqual([]);
  expect(errors).toEqual([]);
});

test("Your details: one thing is changed at a time, and the email stays as it is", async ({ page }) => {
  if (!onPhone()) return onComputer.details(page);
  const { calls, errors } = await openAccount(page);

  await page.getByRole("button", { name: "Your details", exact: true }).first().click();
  await expect(page).toHaveURL(/\/settings\?tab=profile$/);
  await expect(page.getByRole("heading", { name: "Your details", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Name: Asha Raman. Change" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Birthday: 12 Mar 1994. Change" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Gender: Female. Change" })).toBeVisible();
  const email = page.locator("div.rq-ac-field");
  await expect(email).toContainText("asha@example.test");
  await expect(email).toContainText("Verified");
  await expect(email.getByRole("button")).toHaveCount(0);
  await shot(page, "details");

  // Phone: the sheet opens with the number on file, and Save sends only the phone.
  await page.getByRole("button", { name: "Phone: 9876543210. Change" }).click();
  const sheet = page.getByRole("dialog", { name: "Phone number" });
  await expect(sheet.getByRole("textbox", { name: "Phone number" })).toHaveValue("9876543210");
  await sheet.getByRole("textbox", { name: "Phone number" }).fill("9123456780");
  await shot(page, "edit-phone");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("button", { name: "Phone: 9123456780. Change" })).toBeVisible();

  // Gender: pick one.
  await page.getByRole("button", { name: "Gender: Female. Change" }).click();
  const gender = page.getByRole("dialog", { name: "Gender" });
  await expect(gender.getByRole("radio", { name: "Female" })).toBeChecked();
  await gender.getByRole("radio", { name: "Other" }).click();
  await gender.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Gender: Other. Change" })).toBeVisible();

  // A name can't be saved empty, and Cancel leaves it alone.
  await page.getByRole("button", { name: "Name: Asha Raman. Change" }).click();
  const name = page.getByRole("dialog", { name: "Your name" });
  await name.getByRole("textbox", { name: "Your name" }).fill("  ");
  await expect(name.getByRole("button", { name: "Save" })).toBeDisabled();
  await name.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Name: Asha Raman. Change" })).toBeVisible();

  expect(calls).toEqual(['PUT /api/users/41 {"phone":"9123456780"}', 'PUT /api/users/41 {"gender":"other"}']);

  // Back goes to Account, which now shows the new number.
  await page.getByRole("button", { name: "Back to Account" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByText("9123456780 · asha@example.test")).toBeVisible();
  expect(errors).toEqual([]);
});

test("no phone number yet: Account asks for it, and Add opens the phone sheet", async ({ page }) => {
  if (!onPhone()) return onComputer.noPhoneNumber(page);
  const { calls } = await openAccount(page, { me: { phone: "", birthday: null, gender: "" } });

  await expect(page.locator(".rq-ac-nudge")).toContainText("Add your phone number so your technician can call you.");
  await expect(page.getByText("asha@example.test", { exact: true })).toBeVisible();
  await shot(page, "no-phone");
  await page.locator(".rq-ac-nudge").getByRole("button", { name: "Add" }).click();

  const sheet = page.getByRole("dialog", { name: "Phone number" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("textbox", { name: "Phone number" }).fill("9000012345");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Phone: 9000012345. Change" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Birthday: not added. Add" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Gender: not added. Add" })).toBeVisible();
  expect(calls).toEqual(['PUT /api/users/41 {"phone":"9000012345"}']);
});

test("Alerts: the phone switch is on unless turned off, and is saved as soon as it is flipped", async ({ page }) => {
  if (!onPhone()) return onComputer.alerts(page);
  // Checklist #18: saved settings from before carry push_alerts:false nobody chose; that is not "off".
  const { calls, errors } = await openAccount(page, { settings: { notifications: { push_alerts: false, service_updates_email: true, marketing_email: true } } });

  await page.getByRole("button", { name: "Alerts On" }).click();
  await expect(page).toHaveURL(/\/settings\?tab=notifications$/);
  await expect(page.getByRole("heading", { name: "Alerts", level: 1 })).toBeVisible();
  const phone = page.getByRole("switch", { name: /Alerts on this phone/ });
  await expect(phone).toBeChecked();
  // No email switches until those emails exist; the ones that are always sent are named.
  await expect(page.getByRole("switch")).toHaveCount(1);
  await expect(page.getByText("Sign-in codes and account security emails always go to asha@example.test.")).toBeVisible();
  await shot(page, "alerts");

  await phone.click();
  await expect(phone).not.toBeChecked();
  expect(calls).toEqual(['PATCH /api/users/me/settings {"notifications":{"trip_alerts":false}}']);

  // Account shows the new answer.
  await page.getByRole("button", { name: "Back to Account" }).click();
  await expect(page.getByRole("button", { name: "Alerts Off" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("Alerts: a customer who turned them off sees them off", async ({ page }) => {
  if (!onPhone()) return onComputer.alertsOff(page);
  await openAccount(page, { settings: { notifications: { trip_alerts: false } } });
  await expect(page.getByRole("button", { name: "Alerts Off" })).toBeVisible();
  await page.getByRole("button", { name: "Alerts Off" }).click();
  await expect(page.getByRole("switch", { name: /Alerts on this phone/ })).not.toBeChecked();
});

test("a switch that could not be saved goes back to where it was", async ({ page }) => {
  if (!onPhone()) return onComputer.notSaved(page);
  await openAccount(page, { failSettings: true, path: "/settings?tab=notifications" });

  const phone = page.getByRole("switch", { name: /Alerts on this phone/ });
  await expect(phone).toBeChecked();
  await phone.click();
  await expect(page.getByText("Failed to save settings")).toBeVisible();
  await expect(phone).toBeChecked();

  // Opened directly, Back still leads to Account. The message lies over it for a few seconds first.
  await expect(page.getByText("Failed to save settings")).toHaveCount(0);
  await page.getByRole("button", { name: "Back to Account" }).click();
  await expect(page.getByRole("heading", { name: "Asha Raman", level: 1 })).toBeVisible();
});

test("Appearance: the theme and the bottom bar", async ({ page }) => {
  if (!onPhone()) return onComputer.appearance(page);
  const { calls, errors } = await openAccount(page, { settings: { appearance: { theme: "light" } } });

  await page.getByRole("button", { name: "Appearance Light" }).click();
  await expect(page).toHaveURL(/\/settings\?tab=appearance$/);
  await expect(page.getByRole("radio", { name: "Light" })).toBeChecked();
  await expect(page.locator("html")).toHaveClass(/light/);
  await shot(page, "appearance");

  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("radio", { name: "Match phone" }).click();
  await expect(page.getByRole("radio", { name: "Match phone" })).toBeChecked();

  // Hiding on scroll only means something while the bar is shown.
  const bar = page.getByRole("switch", { name: /Show the bottom bar/ });
  const hide = page.getByRole("switch", { name: /Hide it while scrolling/ });
  await expect(bar).toBeChecked();
  await expect(hide).toBeChecked();
  await hide.click();
  await expect(hide).not.toBeChecked();
  await bar.click();
  await expect(bar).not.toBeChecked();
  await expect(hide).toBeDisabled();

  expect(calls).toEqual([
    'PATCH /api/users/me/settings {"appearance":{"theme":"dark","force_dark_mode":true}}',
    'PATCH /api/users/me/settings {"appearance":{"theme":"system","force_dark_mode":false}}',
    'PATCH /api/users/me/settings {"navigation":{"auto_hide_bottom_nav":false}}',
    'PATCH /api/users/me/settings {"navigation":{"mobile_bottom_nav_enabled":false}}',
  ]);
  expect(errors).toEqual([]);
});

test("Your requests: how many, how they went, and the last six months", async ({ page }) => {
  if (!onPhone()) return onComputer.numbers(page);
  const { errors } = await openAccount(page);

  await page.getByRole("button", { name: "Requests 5 so far" }).click();
  await expect(page).toHaveURL(/\/settings\?tab=stats$/);
  await expect(page.getByRole("heading", { name: "Your requests", level: 1 })).toBeVisible();
  await expect(page.getByText("5 requests so far.")).toBeVisible();
  await expect(page.locator(".rq-ac-count").nth(0)).toHaveText("Completed3");
  await expect(page.locator(".rq-ac-count").nth(1)).toHaveText("In progress1");
  await expect(page.locator(".rq-ac-count").nth(2)).toHaveText("Cancelled1");

  // Six months, this month last with its four requests; the request from 2021 is in none of them.
  const bars = page.locator(".rq-ac-bar");
  await expect(bars).toHaveCount(6);
  await expect(bars.last().locator("b")).toHaveText("4");
  await expect(bars.last()).toHaveClass(/is-now/);
  await expect(page.locator(".rq-ac-bar.is-none")).toHaveCount(5);
  await expect(page.getByRole("img", { name: /^Requests each month: / })).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "numbers");

  await page.getByRole("link", { name: "See every request" }).click();
  await expect(page).toHaveURL(/\/my-requests$/);
  expect(errors).toEqual([]);
});

test("Privacy and security, and reaching support", async ({ page }) => {
  if (!onPhone()) return onComputer.privacy(page);
  const { calls, errors } = await openAccount(page);

  await page.getByRole("button", { name: "Privacy and security" }).click();
  await expect(page).toHaveURL(/\/settings\?tab=privacy$/);
  await expect(page.getByText("Signed in with email")).toBeVisible();
  await expect(page.getByRole("link", { name: "How we use your data Privacy policy" })).toHaveAttribute("href", "/privacy-policy");
  await shot(page, "security");

  // Password recovery has its own flow, and so does deletion (delete-account.spec.ts).
  const recovery = page.getByRole("region", { name: "Password recovery" });
  await expect(recovery).toContainText("Recovery email verified: asha@example.test");
  await expect(recovery.getByRole("link", { name: "Reset password by email" })).toHaveAttribute("href", "/forgot-password");
  await expect(page.getByRole("link", { name: /Delete my account/ })).toHaveAttribute("href", "/delete-account");

  // Help, from Account: four ways to reach us.
  await page.getByRole("button", { name: "Back to Account" }).click();
  await page.getByRole("button", { name: "Help Call or chat" }).click();
  const help = page.getByRole("dialog", { name: "Contact support" });
  await expect(help.locator(".rq-ac-row")).toHaveCount(4);
  await expect(help.getByRole("link", { name: /Call us \+91 95665 10080/ })).toHaveAttribute("href", "tel:+919566510080");
  await expect(help.getByRole("link", { name: /Send a message/ })).toHaveAttribute("href", "/contact");
  await shot(page, "help");
  await help.getByRole("button", { name: /Ask the assistant/ }).click();
  await expect(help).toBeHidden();
  await expect(page.getByText("ResQNow Assistant")).toBeVisible();

  expect(calls).toEqual([]);
  expect(errors).toEqual([]);
});

test("someone signed in with Google has no password to change", async ({ page }) => {
  if (!onPhone()) return onComputer.google(page);
  await openAccount(page, { me: { googleId: "g-123" }, path: "/settings?tab=privacy" });

  await expect(page.getByText("Signed in with Google")).toBeVisible();
  await expect(page.getByRole("link", { name: /Delete my account/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Change password" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Reset password by email" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Password recovery" })).toContainText("This account has no password to reset.");
});

test("a verified recovery address can request a reset link from security settings", async ({ page }) => {
  const { calls, errors } = await openAccount(page, { path: "/settings?tab=privacy" });
  if (onPhone()) await page.getByRole("region", { name: "Password recovery" }).getByRole("link", { name: "Reset password by email" }).click();
  else await page.getByRole("link", { name: "Reset password" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.getByRole("heading", { name: onPhone() ? "Forgot password" : "Reset your password" })).toBeVisible();
  await page.getByLabel("Email address", { exact: true }).fill("asha@example.test");
  await page.getByRole("button", { name: onPhone() ? "Send reset link" : "Send the link" }).click();
  await expect(page.getByRole("status")).toContainText("If this account has a verified recovery email, a password reset link will be sent.");
  expect(calls).toEqual(['POST /api/password-recovery/user/request {"email":"asha@example.test"}']);
  expect(errors).toEqual([]);
});

test("logging out asks first", async ({ page }) => {
  if (!onPhone()) return onComputer.logOut(page);
  const { calls } = await openAccount(page);

  await page.getByRole("button", { name: "Log out" }).click();
  const sheet = page.getByRole("dialog", { name: "Log out?" });
  await expect(sheet).toBeVisible();
  await shot(page, "log-out");
  await sheet.getByRole("button", { name: "Stay signed in" }).click();
  await expect(sheet).toBeHidden();
  expect(calls).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("resqnow_user_token"))).toBe("e2e-customer-token");

  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByRole("dialog", { name: "Log out?" }).getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/$/);
  // Logout may replace the document between URL observation and storage access.
  // Retry only this read/assertion across that navigation, never the logout action.
  await expect(async () => {
    expect(await page.evaluate(() => localStorage.getItem("resqnow_user_token"))).toBeNull();
  }).toPass({ timeout: 15_000 });
  expect(calls).toEqual(["POST /api/auth/logout"]);
});

test("old addresses of the retired fake pages open My requests", async ({ page }) => {
  // Checklist #21: /notifications showed made-up updates; /service-communication said "sent" and sent nothing.
  const { errors } = await openAccount(page, { path: "/notifications" });
  for (const path of ["/notifications", "/service-communication/towing"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/my-requests$/);
    await expect(page.getByRole("heading", { name: onPhone() ? "Activity" : "My requests", level: 1 })).toBeVisible();
    await expect(page.getByText("10% Off Any Two Services")).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test("a plan is offered only while the office sells one, with the server's name, price and words", async ({ page }) => {
  await openAccount(page, { plans: PLANS });
  if (onPhone()) {
    const plan = page.locator(".rq-ac-plan");
    await expect(plan.locator(".rq-ac-plan-tag")).toHaveText(/^workspace_premiumSmart Care · ₹99\/month$/);
    await expect(plan.getByText("Save money. Get priority.")).toBeVisible();
    await expect(plan.getByRole("link", { name: "View plan" })).toHaveAttribute("href", "/subscription");
    await shot(page, "plan-on-sale");
  } else {
    await expect(nav(page).getByRole("link", { name: "Subscription" })).toHaveAttribute("href", "/subscription");
  }
});

test("without a plan on sale, an old link to the plans opens Settings", async ({ page }) => {
  await openAccount(page, { path: "/subscription" });
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { name: onPhone() ? "Asha Raman" : "Settings", level: 1 })).toBeVisible();
});

test("a member sees their plan, and the old garage link still opens My garage", async ({ page }) => {
  if (!onPhone()) return onComputer.member(page);
  await openAccount(page, { me: { subscription: "basic" }, path: "/settings?tab=garage", plans: PLANS });

  // /settings?tab=garage is where My garage used to live.
  await expect(page).toHaveURL(/\/my-garage$/);
  await expect(page.getByRole("heading", { name: "My garage", level: 1 })).toBeVisible();

  await page.goto("/settings");
  await expect(page.locator(".rq-ac-pill")).toHaveText(/^workspace_premiumSmart Care member$/);
  await expect(page.locator(".rq-ac-plan-tag")).toHaveText(/^workspace_premiumSmart Care$/);
  await expect(page.locator(".rq-ac-plan").getByText("Your plan")).toBeVisible();
  await expect(page.getByRole("link", { name: "Manage plan" })).toHaveAttribute("href", "/subscription");
  await shot(page, "member");
});

test("with the bottom bar switched off, phones keep the top bar as the way home", async ({ page, isMobile }) => {
  test.skip(!isMobile, "The bottom bar is only on phones");
  await openAccount(page, { settings: { navigation: { mobile_bottom_nav_enabled: false } } });

  await expect(page.getByRole("heading", { name: "Asha Raman", level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await expect(page.getByAltText("ResQNow Logo")).toBeVisible();
  await page.getByAltText("ResQNow Logo").click();
  await expect(page).toHaveURL(/\/$/);
});

// The same account on a computer, inside the company website.
const nav = (page: Page) => page.getByRole("navigation", { name: "Your account" });
const onComputer = {
  async settings(page: Page) {
    const { calls, errors } = await openAccount(page);
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    await expect(nav(page)).toContainText("Asha Raman");
    await expect(nav(page).getByRole("link")).toHaveText(["My requests", "My garage", "Profile", "Settings"]);
    await expect(nav(page).getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("switch", { name: "Alerts" })).toBeChecked();
    await expect(page.getByRole("link", { name: "Reset password" })).toHaveAttribute("href", "/forgot-password");
    await expect(page.getByRole("link", { name: "Read it" })).toHaveAttribute("href", "/privacy-policy");
    // Every page of the website has the account one click away.
    await page.getByRole("button", { name: "Your account" }).click();
    const menu = page.locator("header .mnu");
    await expect(menu).toContainText("asha@example.test");
    for (const [name, href] of [["My requests", "/my-requests"], ["Profile", "/profile"], ["My garage", "/my-garage"], ["Settings", "/settings"]]) {
      await expect(menu.getByRole("link", { name })).toHaveAttribute("href", href);
    }
    await expect(page.locator('a[href="/subscription"]')).toHaveCount(0);
    expect(await noSideScroll(page)).toBe(true);
    await shot(page, "main");
    expect(calls).toEqual([]);
    expect(errors).toEqual([]);
  },

  async details(page: Page) {
    // The phone app's own address for this page leads here.
    const { calls, errors } = await openAccount(page, { path: "/settings?tab=profile" });
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole("heading", { name: "Profile", level: 1 })).toBeVisible();
    await expect(page.getByLabel("Full name")).toHaveValue("Asha Raman");
    await expect(page.getByLabel("Mobile number")).toHaveValue("9876543210");
    await expect(page.getByLabel("Birthday")).toHaveValue("1994-03-12");
    const gender = page.getByRole("group", { name: "Gender" });
    await expect(gender.getByRole("button", { name: "Female", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Email address")).toHaveValue("asha@example.test");
    await expect(page.getByLabel("Email address")).not.toBeEditable();
    await expect(page.getByText("Your email is verified")).toBeVisible();
    const save = page.getByRole("button", { name: "Save changes" });
    await expect(save).toBeDisabled();
    await shot(page, "details");

    // Only what was changed is sent.
    await page.getByLabel("Mobile number").fill("9123456780");
    await gender.getByRole("button", { name: "Other" }).click();
    await save.click();
    await expect.poll(() => calls).toEqual(['PUT /api/users/41 {"phone":"9123456780","gender":"other"}']);
    await expect(save).toBeDisabled();
    await expect(page.getByLabel("Mobile number")).toHaveValue("9123456780");

    // A name can't be saved empty.
    await page.getByLabel("Full name").fill("  ");
    await save.click();
    await expect(page.getByRole("alert")).toHaveText("Write your name. Your technician calls you by it.");
    expect(calls).toHaveLength(1);
    expect(errors).toEqual([]);
  },

  async noPhoneNumber(page: Page) {
    const { calls } = await openAccount(page, { me: { phone: "", birthday: null, gender: "" }, path: "/my-requests" });
    await expect(nav(page)).toContainText("Add your mobile number so your technician can call you.");
    await nav(page).getByRole("link", { name: "Add it" }).click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByLabel("Mobile number")).toHaveValue("");
    await expect(page.getByLabel("Birthday")).toHaveValue("");
    await page.getByLabel("Mobile number").fill("9000012345");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect.poll(() => calls).toEqual(['PUT /api/users/41 {"phone":"9000012345"}']);
    await expect(nav(page).getByRole("link", { name: "Add it" })).toHaveCount(0);
  },

  async alerts(page: Page) {
    const { calls, errors } = await openAccount(page, { settings: { notifications: { push_alerts: false, service_updates_email: true, marketing_email: true } } });
    const alerts = page.getByRole("switch", { name: "Alerts" });
    await expect(alerts).toBeChecked();
    await expect(alerts).toBeEnabled();
    await alerts.click();
    await expect(alerts).not.toBeChecked();
    expect(calls).toEqual(['PATCH /api/users/me/settings {"notifications":{"trip_alerts":false}}']);
    // Another visit to the page shows the new answer.
    await nav(page).getByRole("link", { name: "Profile" }).click();
    await nav(page).getByRole("link", { name: "Settings" }).click();
    await expect(alerts).not.toBeChecked();
    expect(errors).toEqual([]);
  },

  async alertsOff(page: Page) {
    await openAccount(page, { settings: { notifications: { trip_alerts: false } } });
    await expect(page.getByRole("switch", { name: "Alerts" })).not.toBeChecked();
  },

  async notSaved(page: Page) {
    await openAccount(page, { failSettings: true });
    const alerts = page.getByRole("switch", { name: "Alerts" });
    await expect(alerts).toBeEnabled();
    await expect(alerts).toBeChecked();
    await alerts.click();
    await expect(page.getByText("Failed to save settings")).toBeVisible();
    await expect(alerts).toBeChecked();
  },

  /** The website itself is always light; the choice is for the phone app and the live map. */
  async appearance(page: Page) {
    const { calls, errors } = await openAccount(page, { settings: { appearance: { theme: "light" } } });
    const look = page.getByRole("group", { name: "Appearance" });
    await expect(look.getByRole("button", { name: "Light" })).toHaveAttribute("aria-pressed", "true");
    await look.getByRole("button", { name: "Dark" }).click();
    await expect(look.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await expect.poll(() => calls).toEqual(['PATCH /api/users/me/settings {"appearance":{"theme":"dark","force_dark_mode":true}}']);
    await page.goto("/map");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await look.getByRole("button", { name: "Automatic" }).click();
    await expect.poll(() => calls.at(-1)).toBe('PATCH /api/users/me/settings {"appearance":{"theme":"system","force_dark_mode":false}}');
    expect(errors).toEqual([]);
  },

  async numbers(page: Page) {
    const { errors } = await openAccount(page, { path: "/settings?tab=stats" });
    await expect(page).toHaveURL(/\/my-requests$/);
    await expect(page.getByRole("heading", { name: "Your last six months" })).toBeVisible();
    await expect(page.locator(".nb6 dl > div")).toHaveText(["Completed3", "In progress1", "Cancelled1"]);
    // Six months, this month last with its four requests; the request from 2021 is in none of them.
    const months = page.getByRole("img", { name: /^Requests each month: / });
    await expect(months).toHaveAttribute("aria-label", / 0, \S+ 0, \S+ 0, \S+ 0, \S+ 0, \S+ 4$/);
    expect(await noSideScroll(page)).toBe(true);
    await shot(page, "numbers");
    expect(errors).toEqual([]);
  },

  async privacy(page: Page) {
    const { calls, errors } = await openAccount(page);
    await expect(page.getByText("We email you a link to choose a new one")).toBeVisible();
    // Asking for the account to be deleted has its own page (delete-account.spec.ts).
    await expect(page.getByRole("link", { name: "Delete my account" })).toHaveAttribute("href", "/delete-account");
    // The office numbers stay off the website.
    await expect(page.locator("body")).not.toContainText(/95665\s?10080|99948\s?06667/);
    expect(calls).toEqual([]);
    expect(errors).toEqual([]);
  },

  async google(page: Page) {
    await openAccount(page, { me: { googleId: "g-123" } });
    await expect(page.getByText("You sign in with Google or your mobile number, so there is no password to reset")).toBeVisible();
    await expect(page.getByRole("link", { name: "Reset password" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Delete my account" })).toBeVisible();
  },

  /** Log out sits inside the account menu, so it always takes two clicks. */
  async logOut(page: Page) {
    const { calls } = await openAccount(page);
    await expect(page.getByRole("button", { name: "Log out" })).toHaveCount(0);
    await page.getByRole("button", { name: "Your account" }).click();
    expect(await page.evaluate(() => localStorage.getItem("resqnow_user_token"))).toBe("e2e-customer-token");
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(async () => {
      expect(await page.evaluate(() => localStorage.getItem("resqnow_user_token"))).toBeNull();
    }).toPass({ timeout: 15_000 });
    expect(calls).toEqual(["POST /api/auth/logout"]);
    await expect(page.locator("header").getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  },

  async member(page: Page) {
    await openAccount(page, { me: { subscription: "basic" }, path: "/settings?tab=garage", plans: PLANS });
    await expect(page).toHaveURL(/\/my-garage$/);
    await expect(page.getByRole("heading", { name: "My garage", level: 1 })).toBeVisible();
    // The plans and their prices are the server's.
    await nav(page).getByRole("link", { name: "Subscription" }).click();
    const plan = page.getByRole("article", { name: "Smart Care" });
    await expect(plan).toContainText("₹99");
    await expect(plan).toContainText("Zero platform fee on all services");
    await expect(plan).toContainText("Your plan today");
    await expect(plan.getByRole("button")).toHaveCount(0);
    await expect(page.getByRole("article")).toHaveCount(2);
    await shot(page, "member");
  },
};
