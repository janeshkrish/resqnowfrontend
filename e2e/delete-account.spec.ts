import { expect, test, type Page } from "@playwright/test";
import { openInAndroidApp, TECHNICIAN } from "./fixtures/technicianPortal";

const SHOTS = process.env.PAGES_SHOTS_DIR;
const CUSTOMER = { id: "4f0c2c1e-0000-4000-8000-000000000041", name: "Asha Raman", email: "asha@example.test", phone: "9876543210", isVerified: true, subscription: "free" };

type Sent = { name: string; email: string; subject: string; message: string };

async function open(page: Page, path: string, { as, fail = 0 }: { as?: "customer" | "technician"; fail?: number } = {}) {
  const sent: Sent[] = [];
  const errors: string[] = [];
  let failures = fail;
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((who) => {
    if (who === "customer") localStorage.setItem("resqnow_user_token", "e2e-customer-token");
    if (who === "technician") localStorage.setItem("resqnow_technician_token", "e2e-technician-token");
  }, as);
  await page.route((url) => url.hostname === "api.e2e.test", async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const reply = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (pathname === "/api/public/contact" && request.method() === "POST") {
      if (failures-- > 0) return reply(500, { error: "Failed to send message" });
      sent.push(request.postDataJSON() as Sent);
      return reply(200, { success: true });
    }
    if (pathname === "/api/auth/me") return as === "customer" ? reply(200, CUSTOMER) : reply(401, {});
    if (pathname === "/api/technicians/me") return as === "technician" ? reply(200, TECHNICIAN) : reply(401, {});
    if (pathname === "/api/users/me/settings") return reply(200, {});
    return reply(pathname === "/api/page-visits" ? 200 : 404, {});
  });
  await page.goto(path);
  return { sent, errors };
}

const box = (page: Page) => page.getByRole("region", { name: "Ask us to delete your account" });
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/delete-${name}-${test.info().project.name}.png`, fullPage: true });
}

test("a signed-in customer asks for deletion from Account in two taps", async ({ page }) => {
  const { sent, errors } = await open(page, "/settings?tab=privacy", { as: "customer" });
  await page.getByRole("link", { name: /Delete my account/ }).click();
  await expect(page).toHaveURL(/\/delete-account$/);
  await expect(box(page)).toContainText("Asha Raman");
  await shot(page, "signed-in");

  // Changing your mind sends nothing.
  await box(page).getByRole("button", { name: "Delete my account" }).click();
  await expect(box(page)).toContainText("This can’t be undone.");
  await shot(page, "sure");
  await box(page).getByRole("button", { name: "Keep my account" }).click();
  expect(sent).toEqual([]);

  await box(page).getByRole("button", { name: "Delete my account" }).click();
  await box(page).getByRole("button", { name: "Yes, delete it" }).click();
  await expect(box(page).getByRole("status")).toContainText("We have your request");
  await expect(box(page)).toContainText("9876543210");
  await shot(page, "sent");
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ name: "Asha Raman", email: "asha@example.test", subject: "Delete my account" });
  expect(sent[0].message).toContain(`Customer, ID ${CUSTOMER.id}`);
  expect(sent[0].message).toContain("Sent while signed in");
  expect(errors).toEqual([]);
});

test("anyone can open the page signed out, as Google Play needs, and ask with one line", async ({ page }) => {
  const { sent, errors } = await open(page, "/delete-account", { fail: 1 });
  await expect(page.getByRole("heading", { level: 1, name: "Delete your ResQNow account" })).toBeVisible();
  for (const title of ["In the app", "What we delete", "What is kept", "Delete only some things"]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "signed-out");

  await box(page).getByRole("radio", { name: "Technician or fleet owner" }).click();
  await box(page).getByLabel("Phone number or email on the account").fill("98765 00000");
  await box(page).getByRole("button", { name: "Ask to delete my account" }).click();
  // The first try fails: what was typed stays, and trying again works.
  await expect(box(page).getByRole("alert")).toContainText("did not go through");
  await expect(box(page).getByLabel("Phone number or email on the account")).toHaveValue("98765 00000");
  await box(page).getByRole("button", { name: "Ask to delete my account" }).click();
  await expect(box(page).getByRole("status")).toContainText("98765 00000");
  expect(sent).toHaveLength(1);
  expect(sent[0].message).toContain("Technician or fleet owner");
  expect(sent[0].message).toContain("Phone: 98765 00000");
  expect(sent[0].message).toContain("Check it is the owner");
  expect(errors).toEqual([]);
});

test("a technician finds it under Password and app data, in the Android app too", async ({ page }) => {
  await openInAndroidApp(page);
  const { sent } = await open(page, "/technician/profile?tab=security", { as: "technician" });
  await page.getByTestId("technician-security").getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/delete-account\?for=technician$/);
  await expect(box(page)).toContainText("Arun Kumar");
  await box(page).getByRole("button", { name: "Delete my account" }).click();
  await box(page).getByRole("button", { name: "Yes, delete it" }).click();
  await expect(box(page).getByRole("status")).toBeVisible();
  expect(sent[0].message).toContain("Technician or fleet owner, ID 7");
});

test("the privacy policy leads to it", async ({ page }) => {
  await open(page, "/privacy-policy");
  await page.getByRole("link", { name: "Delete your ResQNow account" }).click();
  await expect(page).toHaveURL(/\/delete-account$/);
});
