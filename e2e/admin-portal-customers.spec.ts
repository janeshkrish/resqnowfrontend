import { expect, test, type Page } from "@playwright/test";
import { noSideScroll, openPortal, shot } from "./fixtures/adminPortal";

const phone = (page: Page) => (page.viewportSize()?.width ?? 0) <= 900;
const tile = (page: Page, label: string) => page.getByTestId("customer-numbers").getByRole("button", { name: new RegExp(`^${label}`) });
const tabs = (page: Page) => page.getByRole("navigation", { name: "Customers" });
/** The question the page asks the server each time, as its query string. */
function queries(page: Page) {
  const seen: URLSearchParams[] = [];
  page.on("request", (request) => { const url = new URL(request.url()); if (url.pathname === "/api/admin/portal/customers") seen.push(url.searchParams); });
  return () => seen[seen.length - 1];
}
/** Everything on the page that can be pressed is at least this tall. */
const smallest = (page: Page) => page.locator('[data-testid="customers-page"] button:visible').evaluateAll((list) => Math.min(...list.map((el) => el.getBoundingClientRect().height)));

// Customers: the list, one customer's record with their live request, requests, payments, vehicles and notes,
// and adding, editing and deleting an account.

test("the list, then one customer: live request, requests, payments, vehicles and a new note", async ({ page }, info) => {
  const { w, errors } = await openPortal(page, "/admin/customers");
  await expect(tile(page, "All customers")).toContainText("8,214");
  await expect(tile(page, "Joined, last 30 days")).toContainText("312");
  const table = page.getByTestId("customers-table");
  const asha = table.getByRole("row", { name: "Asha Raman" });
  await expect(asha).toContainText("Live now · #5502");
  await expect(asha).toContainText("Smart Care");
  await expect(asha).toContainText("₹1,010");
  await expect(table.getByRole("row", { name: "Harish B" })).toContainText("Cancelled 4 times");
  await expect(table.getByRole("row", { name: "Ramesh K" })).toContainText("Never");
  await shot(page, "customers", info.project.name);
  expect(await noSideScroll(page)).toBe(true);
  await page.getByRole("navigation", { name: "Customers" }).getByRole("button", { name: /^Live now/ }).click();
  await expect(table.getByRole("row", { name: "Harish B" })).toHaveCount(0);

  await table.getByRole("row", { name: "Asha Raman" }).click();
  await expect(page).toHaveURL(/\/admin\/customers\/41$/);
  const record = page.getByTestId("customer-page");
  await expect(record).toContainText("signs in with a phone code");
  await expect(record).toContainText("On a live request now: #5502");
  await expect(record.getByTestId("customer-requests")).toContainText("Vijay P · 5 ★");
  await expect(record.getByTestId("customer-payments")).toContainText("pay_Q2kfA19xVb07");
  await expect(record).toContainText("TN 38 CM 4471");
  await expect(record.getByRole("link", { name: "Call" })).toHaveAttribute("href", "tel:9876500210");
  const notes = record.getByTestId("customer-notes");
  await notes.getByRole("textbox", { name: "New note" }).fill("Asked for a GST invoice.");
  await notes.getByRole("button", { name: "Save note" }).click();
  await expect(notes).toContainText("Asked for a GST invoice.");
  expect(w.calls.find((call) => call.path === "/api/admin/portal/customers/41/notes")?.body).toMatchObject({ note: "Asked for a GST invoice." });
  await shot(page, "customer", info.project.name);
  expect(await noSideScroll(page)).toBe(true);

  await record.getByTestId("customer-requests").getByRole("row", { name: "Request 5318" }).click();
  await expect(page.getByTestId("request-panel")).toBeVisible();
  expect(errors).toEqual([]);
});

test("add a customer, edit one, and deleting is refused during a live request", async ({ page }) => {
  const { w, errors } = await openPortal(page, "/admin/customers");
  await page.getByRole("button", { name: "Add customer" }).click();
  const add = page.getByTestId("add-customer");
  await add.getByLabel("Full name *").fill("Lakshmi Narayanan");
  await add.getByLabel("Email *").fill("lakshmi.n@example.test");
  await add.getByLabel("Password *", { exact: true }).fill("short");
  await add.getByRole("button", { name: "Create customer" }).click();
  // A technician calls this number, so it is asked for (T-56).
  await expect(add).toContainText("Write their 10-digit mobile number.");
  await add.getByLabel("Mobile number *").fill("98431 22760");
  await add.getByRole("button", { name: "Create customer" }).click();
  await expect(add).toContainText("Use a password of 8 or more characters.");
  await add.getByLabel("Password *", { exact: true }).fill("welcome123");
  await add.getByLabel("Confirm password *").fill("welcome123");
  await add.getByRole("button", { name: "Create customer" }).click();
  await expect(page).toHaveURL(/\/admin\/customers\/99$/);
  expect(w.calls.find((call) => call.path === "/api/admin/users" && call.method === "POST")?.body).toEqual({ name: "Lakshmi Narayanan", email: "lakshmi.n@example.test", phone: "9843122760", password: "welcome123" });

  await page.goto("/admin/customers/41");
  await page.getByTestId("customer-page").getByRole("button", { name: "Edit" }).click();
  const edit = page.getByTestId("edit-customer");
  await expect(edit).toContainText("Not possible during a live request: they are on #5502 now.");
  await expect(edit.getByRole("button", { name: "Delete" })).toBeDisabled();
  await edit.getByLabel("Full name *").fill("Asha R");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(edit).toHaveCount(0);
  expect(w.calls.find((call) => call.path === "/api/admin/users/41" && call.method === "PUT")?.body).toEqual({ name: "Asha R" });
  await expect(page.getByTestId("customer-page")).toContainText("Asha R");
  expect(errors).toEqual([]);
});

test("the numbers at the top: each one is a filter, and the list and tabs follow it", async ({ page }, info) => {
  const last = queries(page);
  const { errors } = await openPortal(page, "/admin/customers");
  await expect(tile(page, "All customers")).toHaveAttribute("aria-pressed", "true");
  await expect(tile(page, "All customers")).toContainText("Everyone who has signed up");
  const today = tile(page, "Joined today");
  await expect(today).toContainText("11");
  await expect(today).toContainText("+2");
  await expect(today).toContainText("9 by this time yesterday");
  await expect(tile(page, "Joined, last 7 days")).toContainText("66 in the 7 days before");
  await expect(tile(page, "Have asked for help")).toContainText("38% of all customers");
  await shot(page, "customers-numbers", info.project.name);

  await today.click();
  await expect(today).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => last()?.get("joined")).toBe("today");
  const table = page.getByTestId("customers-table");
  await expect(table.getByRole("row", { name: "Ramya S" })).toBeVisible();
  await expect(table.getByRole("row", { name: "Asha Raman" })).toHaveCount(0);
  await expect(tabs(page).getByRole("button", { name: /^All/ })).toContainText("1");
  // The numbers themselves do not change with the filter.
  await expect(tile(page, "All customers")).toContainText("8,214");
  await page.getByRole("button", { name: "Show all customers again" }).click();
  await expect(tile(page, "All customers")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => last()?.get("joined")).toBeNull();
  await expect(table.getByRole("row", { name: "Asha Raman" })).toBeVisible();

  // Tapping a number again shows everyone again.
  await today.click();
  await today.click();
  await expect(today).toHaveAttribute("aria-pressed", "false");
  if (phone(page)) expect(await smallest(page)).toBeGreaterThanOrEqual(44);
  expect(await noSideScroll(page)).toBe(true);
  expect(errors).toEqual([]);
});

test("each customer's area: pick one, see how it is covered there, and go find technicians", async ({ page }, info) => {
  const last = queries(page);
  const { errors } = await openPortal(page, "/admin/customers");
  const table = page.getByTestId("customers-table");
  await expect(table.getByRole("row", { name: "Asha Raman" })).toContainText("Peelamedu");
  await expect(table.getByRole("row", { name: "Ramesh K" })).toContainText("Not known yet");
  await expect(table.getByRole("row", { name: "Ramesh K" })).toContainText("No request yet");
  // Asked for help, but never from somewhere with a location: not "No request yet".
  await expect(table.getByRole("row", { name: "Vignesh M" })).toContainText("No location on their requests");
  await expect(table.getByRole("row", { name: "Vignesh M" })).not.toContainText("No request yet");
  const ramya = table.getByRole("row", { name: "Ramya S" });
  await expect(ramya).toContainText("Sulur");
  await expect(ramya).toContainText("No technician found");

  const pick = page.getByRole("button", { name: "All areas" });
  await pick.click();
  const list = page.getByRole("dialog", { name: "Choose an area" });
  await expect(list).toContainText("Coimbatore · Tamil Nadu");
  await expect(list.getByRole("button", { name: /^Sulur/ })).toContainText("9 found no technician");
  await expect(list.getByRole("button", { name: /^Peelamedu/ })).toContainText("14 technicians can reach here");
  await expect(list.getByRole("button", { name: /^Area not known yet/ })).toContainText("5,068");
  await shot(page, "customers-area-list", info.project.name);
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(pick).toBeFocused();

  await pick.click();
  await list.getByRole("searchbox", { name: "Find an area" }).fill("sul");
  await expect(list.getByRole("button", { name: /^Annur/ })).toHaveCount(0);
  await list.getByRole("button", { name: /^Sulur/ }).click();
  await expect.poll(() => last()?.get("area")).toBe("p-sulur");
  const summary = page.getByTestId("area-summary");
  await expect(summary).toContainText("Sulur, Coimbatore");
  await expect(summary).toContainText("46 customers · 31 requests in 90 days · 9 requests found no technician in 90 days · no technician can reach here");
  await expect(table.getByRole("row", { name: "Ramya S" })).toBeVisible();
  await expect(table.getByRole("row", { name: "Asha Raman" })).toHaveCount(0);
  await expect(tabs(page).getByRole("button", { name: /^No technician found/ })).toContainText("1");
  await shot(page, "customers-area", info.project.name);
  expect(await noSideScroll(page)).toBe(true);

  // An area with enough technicians says so, and offers nothing to fix.
  await page.getByRole("button", { name: "Sulur" }).click();
  await page.getByRole("dialog", { name: "Choose an area" }).getByRole("button", { name: /^Peelamedu/ }).click();
  await expect(summary).toContainText("every request found a technician in 90 days · 14 technicians can reach here");
  await expect(summary.getByRole("button", { name: "Find technicians here" })).toHaveCount(0);

  await page.getByRole("button", { name: "Show every area again" }).click();
  await expect(summary).toHaveCount(0);
  await expect.poll(() => last()?.get("area")).toBeNull();
  await page.getByRole("button", { name: "All areas" }).click();
  await page.getByRole("dialog", { name: "Choose an area" }).getByRole("button", { name: /^Area not known yet/ }).click();
  await expect(summary).toContainText("4,656 customers have not asked for help and 412 customers asked without a location, so no place is saved.");
  await expect(table.getByRole("row", { name: "Ramesh K" })).toBeVisible();
  await expect(table.getByRole("row", { name: "Asha Raman" })).toHaveCount(0);

  await page.getByRole("button", { name: "Area not known" }).click();
  await page.getByRole("dialog", { name: "Choose an area" }).getByRole("button", { name: /^Sulur/ }).click();
  expect(errors).toEqual([]);
  await summary.getByRole("button", { name: "Find technicians here" }).click();
  await expect(page).toHaveURL(/\/admin\/coverage\?find=p-sulur$/);
});

test("no technician found: who asked, where, what happened, and the request still waiting goes to a technician", async ({ page }, info) => {
  const last = queries(page);
  const { errors } = await openPortal(page, "/admin/customers");
  await tabs(page).getByRole("button", { name: /^No technician found/ }).click();
  await expect.poll(() => last()?.get("tab")).toBe("missed");
  const table = page.getByTestId("missed-table");
  const waiting = table.getByRole("row", { name: "Request 5506" });
  await expect(waiting).toContainText("Ramya S");
  await expect(waiting).toContainText("Sulur");
  await expect(waiting).toContainText("Still waiting");
  await expect(table.getByRole("row", { name: "Request 5491" })).toContainText("Customer cancelled");
  await expect(table.getByRole("row", { name: "Request 5471" })).toContainText("Given by hand to Arun K");
  // Only a request still waiting can be given to someone.
  await expect(table.getByRole("button", { name: "Give to a technician" })).toHaveCount(1);
  await expect(table.getByRole("button", { name: "Find technicians in Sulur" })).toHaveCount(2);
  await expect(table).toContainText("1–3 of 3 · last 90 days, newest first");
  await shot(page, "customers-missed", info.project.name);
  expect(await noSideScroll(page)).toBe(true);

  await table.getByRole("row", { name: "Request 5491" }).click();
  await expect(page).toHaveURL(/\/admin\/customers\/80$/);
  await page.goBack();
  await tabs(page).getByRole("button", { name: /^No technician found/ }).click();
  await page.getByTestId("missed-table").getByRole("button", { name: "Give to a technician" }).click();
  await expect(page).toHaveURL(/\/admin\/requests\/5506$/);
  expect(errors).toEqual([]);
});

test("by area: where people ask for help and technicians are missing, most missed first", async ({ page }, info) => {
  const { errors } = await openPortal(page, "/admin/customers");
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: "By area" }).click();
  await expect(tabs(page)).toHaveCount(0);
  if (phone(page)) {
    const cards = page.getByRole("list", { name: "Customers by area" }).getByRole("listitem");
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0)).toContainText("Sulur");
    await expect(cards.nth(0)).toContainText("No technician");
    await expect(cards.nth(2)).toContainText("Enough");
    await expect(cards.nth(1)).toContainText("found no one");
    await expect(cards.nth(1)).toContainText("can reach");
    await expect(cards.nth(2).getByRole("button", { name: "Find technicians here" })).toHaveCount(0);
    await expect(page.getByTestId("areas-table")).toBeHidden();
  } else {
    const table = page.getByTestId("areas-table");
    const rows = table.locator(".ap-tr:not(.is-head)");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText("Sulur");
    await expect(rows.nth(0)).toContainText("No technician");
    await expect(rows.nth(1)).toContainText("Too few");
    await expect(table).toContainText("Can reach it");
    await expect(rows.nth(2)).toContainText("Enough");
    await expect(rows.nth(2).getByRole("button")).toHaveCount(0);
    await expect(table).toContainText("3 areas with customers or requests · most missed first · requests from the last 90 days");
  }
  await expect(page.getByText(/4,656 customers have not asked for help and 412 customers asked without a location, so theirs is not known/)).toBeVisible();
  await expect(page.getByText(/Cover counts every technician whose service radius reaches the area/)).toBeVisible();
  await shot(page, "customers-by-area", info.project.name);
  expect(await noSideScroll(page)).toBe(true);
  if (phone(page)) expect(await smallest(page)).toBeGreaterThanOrEqual(44);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^resqnow-customer-areas-\d{4}-\d{2}-\d{2}\.csv$/);
  const chunks: Buffer[] = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk as Buffer);
  expect(Buffer.concat(chunks).toString("utf8").split("\n")[1]).toBe("Sulur,Coimbatore,Tamil Nadu,46,31,9,0,0,No technician");

  // An area opens its people.
  if (phone(page)) await page.getByRole("button", { name: /^Annur/ }).click();
  else await page.getByTestId("areas-table").getByRole("row", { name: "Annur, Coimbatore" }).click();
  await expect(page.getByTestId("area-summary")).toContainText("Annur, Coimbatore");
  await expect(page.getByTestId("customers-table").getByRole("row", { name: "Harish B" })).toBeVisible();
  expect(errors).toEqual([]);
});
