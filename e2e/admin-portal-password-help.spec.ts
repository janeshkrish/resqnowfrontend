import { expect, test, type Page } from "@playwright/test";
import { iso, noSideScroll, openPortal, portalWorld, ready, shot } from "./fixtures/adminPortal";

// Password help: a technician who forgot their password asks for a call in the app. The office calls the
// number on their record, checks it is them and reads out a temporary password. Answers are shaped as
// resqnowbackend/services/technicianPasswordHelp.js sends them.

const MIN = 60_000;
const TEMPORARY = { password: "40817263", expiresAt: "2026-12-04T13:00:00.000Z", hours: 24 };

function technician(over: Record<string, unknown>) {
  return {
    id: 42, shopName: "Squad Recovery", ownerName: "Selvam Rajendran", phone: "9843122760", alternatePhone: null, area: "Thudiyalur",
    services: ["towing", "flat-tyre"], experience: 6, status: "approved", joinedAt: "2026-03-03T06:00:00.000Z", lastLoginAt: iso(-3 * 24 * 60 * MIN),
    ...over,
  };
}
function request(over: Record<string, unknown>) {
  return {
    id: 1, status: "open", outcome: null, phone: "9843122760", askedCount: 1, callAttempts: 0, createdAt: iso(-12 * MIN),
    lastAskedAt: iso(-12 * MIN), lastCallAt: null, handledAt: null, handledBy: null, technician: technician({}), ...over,
  };
}

function passwordWorld() {
  const w = portalWorld();
  w.navCounts = { ...w.navCounts, passwordRequests: 4 } as typeof w.navCounts;
  const rows = [
    request({ id: 11 }),
    request({ id: 12, phone: "9443300112", askedCount: 3, callAttempts: 2, lastCallAt: iso(-40 * MIN), createdAt: iso(-3 * 60 * MIN),
      technician: technician({ id: 43, shopName: "Murugan S", ownerName: "Murugan S", phone: "9443300112", area: "Gandhipuram" }) }),
    request({ id: 13, phone: "9000011111", technician: null }),
    request({ id: 14, phone: "9787766554", technician: technician({ id: 44, shopName: "Kumar Tyres", ownerName: "Kumar P", phone: "9787766554", status: "pending" }) }),
    request({ id: 15, status: "done", outcome: "temporary_password", handledAt: iso(-26 * 60 * MIN), handledBy: "kavya@resqnow.test", createdAt: iso(-27 * 60 * MIN),
      technician: technician({ id: 45, shopName: "Bala S", ownerName: "Bala S", phone: "9876512345" }) }),
  ];
  return { w, rows };
}

async function openHelp(page: Page, path = "/admin/password-help", { answer }: { answer?: { status: number; body: unknown } } = {}) {
  const { w, rows } = passwordWorld();
  const opened = await openPortal(page, path, {
    world: w,
    extra: ({ path: p, url, method, body, reply }) => {
      if (p === "/api/admin/portal/password-requests" && method === "GET") {
        const done = url.searchParams.get("status") === "done";
        const open = rows.filter((row) => row.status === "open");
        return reply(200, { rows: done ? rows.filter((row) => row.status !== "open") : open, counts: { open: open.length, done: rows.length - open.length } }).then(() => true);
      }
      const match = /^\/api\/admin\/portal\/password-requests\/(\d+)\/(no-answer|temporary-password|close)$/.exec(p);
      if (match && method === "POST") {
        if (answer) return reply(answer.status, answer.body).then(() => true);
        const row = rows.find((item) => item.id === Number(match[1]))!;
        if (match[2] === "no-answer") Object.assign(row, { callAttempts: row.callAttempts + 1, lastCallAt: iso(0) });
        if (match[2] === "temporary-password") Object.assign(row, { status: "done", outcome: "temporary_password", handledAt: iso(0), handledBy: "ops@resqnow.test" });
        if (match[2] === "close") Object.assign(row, { status: "closed", outcome: (body as { reason: string }).reason, handledAt: iso(0), handledBy: "ops@resqnow.test" });
        w.navCounts = { ...w.navCounts, passwordRequests: rows.filter((item) => item.status === "open").length } as typeof w.navCounts;
        return reply(200, match[2] === "temporary-password" ? TEMPORARY : { ok: true }).then(() => true);
      }
      if (p === "/api/admin/portal/technicians/42/temporary-password" && method === "POST") return reply(200, TEMPORARY).then(() => true);
      return false;
    },
  });
  await ready(page);
  return { ...opened, rows };
}

const calls = (w: { calls: { method: string; path: string; body: unknown }[] }) => w.calls.filter((call) => call.path.includes("password"));

test("the waiting list says who asked, how often and who did not answer; the menu counts them", async ({ page, isMobile }, info) => {
  const { w, errors } = await openHelp(page);
  await expect(page.getByRole("heading", { name: "Password help", level: 1 })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Waiting · 4" })).toHaveAttribute("aria-checked", "true");
  const list = page.locator(".pp-list");
  await expect(list.getByRole("button", { name: "Selvam Rajendran" })).toContainText("Call back");
  await expect(list.getByRole("button", { name: "Murugan S" })).toContainText("Asked 3 times");
  await expect(list.getByRole("button", { name: "Murugan S" })).toContainText("No answer × 2");
  await expect(list.getByRole("button", { name: "Unknown number" })).toContainText("No technician has this number");
  await expect(list.getByRole("button", { name: "Unknown number" })).toContainText("+91 90000 11111");

  // The first one is open: call, check, give.
  const detail = page.getByTestId("password-request");
  await expect(detail.getByRole("heading", { level: 2 })).toContainText("Selvam Rajendran · Squad Recovery");
  await expect(detail.getByRole("link", { name: "Call" })).toHaveAttribute("href", "tel:+919843122760");
  await expect(detail).toContainText("+91 98431 22760");
  await expect(detail.locator(".pw-ask")).toContainText("Thudiyalur");
  await expect(detail.getByRole("link", { name: "Their record" })).toHaveAttribute("href", "/admin/technicians/42");
  await expect(detail.getByRole("button", { name: "Make temporary password" })).toBeDisabled();
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "password-help", info.project.name);
  expect(calls(w)).toEqual([]);

  if (isMobile) await page.getByRole("button", { name: "Open the menu" }).click();
  const nav = page.getByRole("navigation", { name: "Admin" });
  await expect(nav.getByRole("link", { name: /^Password help/ })).toContainText("4");
  await expect(nav.getByRole("link", { name: /^Password help/ })).toHaveAttribute("aria-current", "page");
  expect(errors).toEqual([]);
});

test("ticking the check makes an eight-digit password, shown once, then moves to the next", async ({ page }, info) => {
  const { w, errors } = await openHelp(page);
  const detail = page.getByTestId("password-request");
  await detail.getByLabel("I called the number on their record and they answered correctly").check({ force: true });
  await detail.getByRole("button", { name: "Make temporary password" }).click();
  const given = page.getByTestId("temporary-password");
  await expect(given).toContainText("Read this out to Selvam, slowly");
  await expect(given.locator(".pw-digits span")).toHaveText(["4081", "7263"]);
  await expect(given.locator(".pw-digits")).toHaveAttribute("aria-label", "Temporary password 4 0 8 1 7 2 6 3");
  // The list moves on, but the password stays until it has been read out.
  await expect(page.getByRole("radio", { name: "Waiting · 3" })).toBeVisible();
  await expect(given).toBeVisible();
  await shot(page, "password-help-given", info.project.name);
  expect(calls(w)).toEqual([{ method: "POST", path: "/api/admin/portal/password-requests/11/temporary-password", body: { checked: true } }]);

  await given.getByRole("button", { name: "Done, they have it" }).click();
  await expect(given).toHaveCount(0);
  await expect(page).toHaveURL(/\/admin\/password-help\/12$/);
  await expect(page.getByTestId("password-request").getByRole("heading", { level: 2 })).toContainText("Murugan S");
  expect(errors).toEqual([]);
});

test("no answer is noted, and closing asks why", async ({ page }) => {
  const { w } = await openHelp(page, "/admin/password-help/12");
  const detail = page.getByTestId("password-request");
  await expect(detail).toContainText("Tried 2 times");
  await detail.getByRole("button", { name: "No answer" }).click();
  await expect(page.getByText("Noted. Try again in a while.")).toBeVisible();
  await expect(detail).toContainText("Tried 3 times");

  await detail.getByRole("button", { name: "Close request" }).click();
  const dialog = page.getByTestId("close-password-request");
  await expect(dialog).toContainText("Close Murugan S’s request");
  await expect(dialog.getByRole("radio", { name: "They remembered it" })).toBeChecked();
  await dialog.getByText("Not them: they did not ask").click();
  await expect(dialog).toContainText("Their password stays as it is");
  await dialog.getByRole("button", { name: "Close request" }).click();
  await expect(page.getByText("Request closed")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Waiting · 3" })).toBeVisible();
  expect(calls(w)).toEqual([
    { method: "POST", path: "/api/admin/portal/password-requests/12/no-answer", body: null },
    { method: "POST", path: "/api/admin/portal/password-requests/12/close", body: { reason: "not_them" } },
  ]);
});

test("an unknown number gets no password, and someone not approved can not be given one", async ({ page }) => {
  await openHelp(page, "/admin/password-help/13");
  const detail = page.getByTestId("password-request");
  await expect(detail.getByRole("heading", { level: 2 })).toHaveText("Unknown number");
  await expect(detail).toContainText("No technician has +91 90000 11111 as their main number.");
  await expect(detail.getByRole("button", { name: "Make temporary password" })).toHaveCount(0);
  await detail.getByRole("button", { name: "Close request" }).click();
  await expect(page.getByTestId("close-password-request").getByRole("radio", { name: "Unknown number" })).toBeChecked();
  await page.getByTestId("close-password-request").getByRole("button", { name: "Cancel" }).click();

  await page.locator(".pp-list").getByRole("button", { name: "Kumar P" }).click();
  await expect(page).toHaveURL(/\/admin\/password-help\/14$/);
  await expect(page.getByTestId("password-request")).toContainText("They are not approved yet");
  await expect(page.getByTestId("password-request").getByRole("button", { name: "Make temporary password" })).toHaveCount(0);
});

test("a failed give says why and keeps the request waiting", async ({ page }) => {
  await openHelp(page, "/admin/password-help/11", { answer: { status: 409, body: { error: "This request is already closed." } } });
  const detail = page.getByTestId("password-request");
  await detail.getByLabel("I called the number on their record and they answered correctly").check({ force: true });
  await detail.getByRole("button", { name: "Make temporary password" }).click();
  await expect(detail.getByText("This request is already closed.")).toBeVisible();
  await expect(page.getByTestId("temporary-password")).toHaveCount(0);
});

test("the done tab shows what happened in the last 30 days", async ({ page }) => {
  await openHelp(page);
  await page.getByRole("radio", { name: "Done, last 30 days · 1" }).click();
  const list = page.locator(".pp-list");
  await expect(list.getByRole("button", { name: "Bala S" })).toContainText("Temporary password given");
  const detail = page.getByTestId("password-request");
  await expect(detail).toContainText("This request is closed.");
  await expect(detail.locator(".pw-history")).toContainText("Temporary password given · kavya@resqnow.test");
  await expect(detail.getByRole("button", { name: "Close request" })).toHaveCount(0);
});

test("from a technician's record: a temporary password for someone who called the office", async ({ page }, info) => {
  const { w } = await openHelp(page, "/admin/technicians/42?tab=profile");
  await page.getByTestId("technician-page").getByRole("button", { name: "Temporary password" }).click();
  const dialog = page.getByTestId("temporary-password-dialog");
  await expect(dialog).toContainText("Call them back on the number on their record");
  const make = dialog.getByRole("button", { name: "Make temporary password" });
  await expect(make).toBeDisabled();
  await dialog.getByLabel("I called the number on their record and they answered correctly").check({ force: true });
  await make.click();
  await expect(dialog.locator(".pw-digits span")).toHaveText(["4081", "7263"]);
  await shot(page, "technician-temporary-password", info.project.name);
  expect(calls(w)).toEqual([{ method: "POST", path: "/api/admin/portal/technicians/42/temporary-password", body: { checked: true } }]);
  await dialog.getByRole("button", { name: "Done, they have it" }).click();
  await expect(dialog).toHaveCount(0);
});
