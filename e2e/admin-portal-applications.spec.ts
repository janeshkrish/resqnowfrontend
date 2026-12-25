import { expect, test } from "@playwright/test";
import { iso, noSideScroll, openPortal, portalWorld, shot } from "./fixtures/adminPortal";

// Applications: who is waiting, the checks on each application, their prices next to the city usual, and the decision.

test("check an application, ask for documents, approve it, then reject the next with a reason", async ({ page }, info) => {
  const { w, errors } = await openPortal(page, "/admin/applications");
  const list = page.getByTestId("applications-page");
  const seg = list.getByRole("radiogroup", { name: "Applications" });
  await expect(seg.getByRole("radio", { name: /Waiting · 2/ })).toBeChecked();
  await expect(seg).toContainText("Approved · 1");
  await expect(seg).toContainText("Rejected · 1");
  await expect(list.getByRole("button", { name: "MK Tyre Works" })).toContainText("Ready to decide");
  await expect(list.getByRole("button", { name: "QuickFix Auto" })).toContainText("0 of 3 checks done");

  const app = page.getByTestId("application");
  await expect(app).toContainText("Mani Kandan · MK Tyre Works");
  await expect(app).toContainText("•••• •••• 1234");
  await expect(app).toContainText("2 of 4 added");
  await expect(app).toContainText("in the app, at sign-up");
  await expect(app).toContainText("07:00 to 22:00, every day");
  await expect(app.locator(".pp-mini").filter({ hasText: "SUV" }).filter({ hasText: "Base Charge" })).toContainText("₹800");
  await expect(app.locator(".pp-mini .ap-warn")).toHaveText(["₹950"]);
  await expect(app).toContainText("1 price is more than 15% above");
  await shot(page, "applications", info.project.name);
  expect(await noSideScroll(page)).toBe(true);

  await app.getByRole("button", { name: "Reject" }).click();
  await expect(app).toContainText("Write the reason first. It is sent to the applicant.");

  await app.getByRole("button", { name: "Ask for documents" }).click();
  const ask = page.getByTestId("ask-dialog");
  await expect(ask.getByLabel("Message")).toHaveValue(/shop photos \(2 missing\)/);
  await expect(ask.getByRole("link", { name: "Open WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/919876543210\?text=/);
  await ask.getByRole("button", { name: "Close" }).click();

  await app.getByRole("button", { name: "Approve" }).click();
  await expect(page).toHaveURL(/\/admin\/applications\/91$/);
  expect(w.calls.find((call) => call.path === "/api/technicians/90/approve")?.body).toMatchObject({ reason: "Documents checked" });
  await expect(seg).toContainText("Waiting · 1");

  await expect(app).toContainText("Joseph D · QuickFix Auto");
  await expect(app.locator(".pp-check")).toContainText("missing");
  await expect(app.locator(".pp-check")).toContainText("no pin");
  // Without a pin no job could ever reach this shop: Approve asks for it first (T-55).
  await expect(app).toContainText("No shop location.");
  await app.getByRole("button", { name: "Approve" }).click();
  const pin = page.getByTestId("shop-pin-dialog");
  await expect(pin).toContainText("Where is QuickFix Auto?");
  await expect(pin.getByRole("button", { name: "Save the pin" })).toBeDisabled();
  await shot(page, "applications-pin", info.project.name);
  await pin.getByLabel("Find the shop").fill("Singanallur");
  await pin.getByRole("option", { name: /Singanallur/ }).click();
  await expect(pin.getByTestId("pin-found")).toContainText("10.9989, 77.027");
  await pin.getByRole("button", { name: "Save the pin" }).click();
  await expect(pin).toHaveCount(0);
  expect(w.calls.find((call) => call.path === "/api/technicians/91/profile")?.body).toMatchObject({ name: "QuickFix Auto", latitude: 10.9989, longitude: 77.027 });
  expect(w.calls.some((call) => call.path === "/api/technicians/91/approve")).toBe(false);
  await expect(app).not.toContainText("No shop location.");
  await app.getByLabel("Note for the record").fill("Could not verify the shop address.");
  await app.getByRole("button", { name: "Reject" }).click();
  await expect.poll(() => w.calls.find((call) => call.path === "/api/technicians/91/reject")?.body).toMatchObject({ reason: "Could not verify the shop address." });
  await expect(page.getByText("Nobody is waiting")).toBeVisible();

  await seg.getByRole("radio", { name: /Approved/ }).click();
  await expect(list.getByRole("button", { name: "MK Tyre Works" })).toBeVisible();
  await list.getByRole("button", { name: "Squad Recovery" }).click();
  await expect(app.getByRole("link", { name: "Open their record" })).toHaveAttribute("href", "/admin/technicians/42?tab=profile");
  expect(errors).toEqual([]);
});

test("applications keep UUIDs for decisions, pricing, and audit history", async ({ page }) => {
  const approveId = "10000000-0000-4000-8000-000000000001";
  const rejectId = "10000000-0000-4000-8000-000000000002";
  const serviceId = "10000000-0000-4000-8000-000000000003";
  const categoryId = "10000000-0000-4000-8000-000000000004";
  const subtypeId = "10000000-0000-4000-8000-000000000005";
  const technicianPath = (id: string) => `/api/technicians/${id}`;
  const world = portalWorld();
  world.applicants = world.applicants.map((row) => ({ ...row, id: row.id === "90" ? approveId : row.id === "91" ? rejectId : row.id }));
  const auditReads = new Set<string>();
  const { w, errors } = await openPortal(page, `/admin/applications/${approveId}`, {
    world,
    extra: async ({ path, method, reply }) => {
      if (path === "/api/technicians/pricing-template") {
        await reply(200, {
          services: [{ ...world.template.services[1], id: serviceId }],
          categories: [{ ...world.template.categories[1], id: categoryId }],
          subcategories: [{ id: subtypeId, vehicle_category_id: categoryId, subcategory_name: "Sedan" }],
          pricingFields: [{ ...world.template.pricingFields[5], service_id: serviceId }],
        });
      } else if (path === `${technicianPath(approveId)}/service-pricing`) {
        await reply(200, [{ ...world.pricing[0], service_id: serviceId, vehicle_category_id: categoryId, vehicle_subcategory_id: subtypeId }]);
      } else if (path === `${technicianPath(rejectId)}/service-pricing`) {
        await reply(200, []);
      } else if ([approveId, rejectId].some((id) => path === `${technicianPath(id)}/approval-audit`)) {
        auditReads.add(path);
        await reply(200, []);
      } else if (method === "PATCH" && (path === `${technicianPath(approveId)}/approve` || path === `${technicianPath(rejectId)}/reject`)) {
        const approved = path.endsWith("/approve");
        const id = approved ? approveId : rejectId;
        world.applicants = world.applicants.map((row) => row.id === id ? {
          ...row, status: approved ? "approved" : "rejected", verification_status: approved ? "verified" : "rejected",
        } : row);
        await reply(200, { success: true });
      } else {
        return false;
      }
      return true;
    },
  });

  const app = page.getByTestId("application");
  await expect(app.getByText("₹700", { exact: true })).toBeVisible();
  await expect.poll(() => auditReads.has(`${technicianPath(approveId)}/approval-audit`)).toBe(true);
  await app.getByRole("button", { name: "Approve" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/applications/${rejectId}$`));
  expect(w.calls.find((call) => call.path === `${technicianPath(approveId)}/approve`)).toMatchObject({ method: "PATCH", body: { reason: "Documents checked" } });

  await app.getByLabel("Note for the record").fill("Please verify the shop address.");
  await app.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByText("Nobody is waiting")).toBeVisible();
  expect(w.calls.find((call) => call.path === `${technicianPath(rejectId)}/reject`)).toMatchObject({ method: "PATCH", body: { reason: "Please verify the shop address." } });
  expect(errors).toEqual([]);
});

const JOIN_ID = "20000000-0000-4000-8000-000000000001";
const joinRequest = (over: Record<string, unknown> = {}) => ({
  id: JOIN_ID, name: "Senthil Kumar", phone: "9876543210", services: ["towing", "battery"], area: "Gandhipuram, Coimbatore 641012", lat: 11.018, lng: 76.972,
  language: "ta", status: "waiting", note: null, askedCount: 1, askedAt: iso(-5 * 86_400_000), decidedAt: null, decidedBy: null, technician: null, ...over,
});

test("a short sign-up request waits in Applications: call, approve and send the full form", async ({ page }, info) => {
  const world = portalWorld();
  world.joinRequests = [joinRequest(), joinRequest({ id: JOIN_ID.replace(/1$/, "2"), name: "Kavitha R", phone: "9000000002", askedCount: 3, askedAt: iso(-60_000), technician: { id: "42", name: "Squad Recovery", status: "approved" } })];
  const { w, errors } = await openPortal(page, "/admin/applications", { world });
  const list = page.getByTestId("applications-page");
  const seg = list.getByRole("radiogroup", { name: "Applications" });
  await expect(seg.getByRole("radio", { name: /Waiting · 4/ })).toBeChecked();
  // The one who has waited longest is first, whichever way they asked.
  await expect(list.locator(".pp-li").first()).toContainText("Senthil Kumar");
  await expect(list.getByRole("button", { name: "Senthil Kumar" })).toContainText("Call them");
  await expect(list.getByRole("button", { name: "Kavitha R" })).toContainText("Asked 3 times");
  await expect(list.getByRole("button", { name: "MK Tyre Works" })).toContainText("Ready to decide");

  const request = page.getByTestId("join-request");
  for (const text of ["+91 98765 43210", "Towing, Battery", "Gandhipuram, Coimbatore 641012", "Tamil", "cannot take jobs yet"]) await expect(request).toContainText(text);
  await expect(request.getByRole("link", { name: "Call Senthil" })).toHaveAttribute("href", "tel:+919876543210");
  expect(await noSideScroll(page)).toBe(true);
  await shot(page, "join-request", info.project.name);

  await page.context().route(/wa\.me/, (route) => route.fulfill({ contentType: "text/html", body: "chat" }));
  const approve = request.getByRole("link", { name: "Approve and send form" });
  const href = new URL((await approve.getAttribute("href"))!);
  expect(href.host + href.pathname).toBe("wa.me/919876543210");
  expect(href.searchParams.get("text")).toMatch(/Hello Senthil Kumar.*\/technician\/register\/form$/);
  await request.getByLabel("Note for the record").fill("Spoke, has a flatbed");
  const [chat] = await Promise.all([page.context().waitForEvent("page"), approve.click()]);
  await chat.close();
  await expect(seg.getByRole("radio", { name: /Approved · 2/ })).toBeChecked();
  await expect(request).toContainText("Waiting for them to fill the full form.");
  await expect(request).toContainText("Spoke, has a flatbed");
  await expect(request.getByRole("link", { name: "Send the form again" })).toBeVisible();
  expect(w.calls.find((call) => call.path.endsWith("/decision"))).toMatchObject({ method: "POST", path: `/api/admin/portal/join-requests/${JOIN_ID}/decision`, body: { decision: "select", note: "Spoke, has a flatbed" } });
  expect(w.calls.filter((call) => /\/approve$/.test(call.path))).toEqual([]);
  await shot(page, "join-request-approved", info.project.name);
  expect(errors).toEqual([]);
});

test("a short request is rejected only with a reason; a number already with us is pointed out", async ({ page }) => {
  const world = portalWorld();
  world.applicants = [];
  world.joinRequests = [joinRequest({ technician: { id: "42", name: "Squad Recovery", status: "approved" } })];
  const { w } = await openPortal(page, `/admin/applications/${JOIN_ID}`, { world });
  const request = page.getByTestId("join-request");
  await expect(request).toContainText("This number is already with us: Squad Recovery, approved.");
  await expect(request.getByRole("link", { name: "Open their record" })).toHaveAttribute("href", "/admin/technicians/42");
  await request.getByRole("button", { name: "Reject" }).click();
  await expect(request).toContainText("Write the reason first.");
  expect(w.calls.filter((call) => call.path.endsWith("/decision"))).toEqual([]);
  await request.getByLabel("Note for the record").fill("Too far from our areas");
  await request.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByText("Nobody is waiting")).toBeVisible();
  await page.getByRole("radio", { name: /Rejected · 1/ }).click();
  await expect(request).toContainText("Too far from our areas");
  await expect(request.getByRole("link", { name: "Approve and send form" })).toBeVisible();
});

test("the bell opens the new request, and a failed read of the requests leaves the full forms working", async ({ page }) => {
  const world = portalWorld();
  world.joinRequests = [joinRequest()];
  world.notifications = [{ ...world.notifications[0], id: "900", type: "NEW_TECHNICIAN_APPLICATION", title: "New Technician Application", message: "Senthil Kumar from Gandhipuram wants to join and asked for a call.", is_read: 0 }];
  let down = false;
  await openPortal(page, "/admin/today", { world, extra: async ({ path, reply }) => {
    if (!down || path !== "/api/admin/portal/join-requests") return false;
    await reply(500, { error: "Could not load this. Try again." });
    return true;
  } });
  await page.getByRole("button", { name: /notification/i }).first().click();
  await page.getByText("Senthil Kumar from Gandhipuram wants to join and asked for a call.").click();
  await expect(page).toHaveURL(/\/admin\/applications$/);
  await expect(page.getByTestId("join-request")).toContainText("Senthil Kumar");

  down = true;
  await page.reload();
  await expect(page.getByText("Could not load the call requests from the sign-up page.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("application")).toContainText("MK Tyre Works");
});
