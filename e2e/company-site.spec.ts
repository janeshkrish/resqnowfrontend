import { expect, test, type Locator, type Page, type Route } from "@playwright/test";

import { noSideScroll, onPhone, SITE } from "./fixtures/layout";

// The company website a computer shows at www.resqnow.org. Everything it says about prices, cities, plans and how to
// reach us comes from the server. A phone keeps the app at the same addresses, so every test looks at both.

const SHOTS = process.env.COMPANY_SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
};

/** How many dots of two pictures differ by more than a shade, and where. */
const changedDots = (page: Page, one: Buffer, two: Buffer) =>
  page.evaluate(async (pictures) => {
    const [a, b, width] = await Promise.all(pictures.map(async (data) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
      const context = canvas.getContext("2d")!;
      context.drawImage(img, 0, 0);
      return context.getImageData(0, 0, img.width, img.height);
    })).then((both) => [...both.map((each) => each.data), both[0].width] as const);
    let count = Math.abs(a.length - b.length);
    const box = [Infinity, Infinity, 0, 0];
    for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 24) {
      const [x, y] = [(i / 4) % width, Math.floor(i / 4 / width)];
      box.splice(0, 4, Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y));
      count += 1;
    }
    return count ? `${count} dots changed, from ${box[0]},${box[1]} to ${box[2]},${box[3]}` : "";
  }, [one.toString("base64"), two.toString("base64")]);

const PRICES: Record<string, Record<string, number | null>> = {
  car: { towing: 611, "flat-tire": 352, battery: 407, mechanical: 508, fuel: 309, lockout: 406, winching: 607, "ev-charging": null },
  bike: { towing: 402, "flat-tire": 101, battery: 203, mechanical: null, fuel: 104, lockout: 205, winching: 406, "ev-charging": null },
};
const PLANS = [
  { id: "free", name: "PAY-AS-YOU-GO", amount: 0, period: "per month", description: "Use only when you need it", features: ["Live technician tracking"], active: true, display_order: 0 },
  { id: "gold", name: "ROAD READY", amount: 231, period: "per month", description: "Made up for this test", features: ["A plan only the server knows"], active: true, display_order: 1 },
];
const CUSTOMER = { id: 41, name: "Asha Raman", email: "asha@example.test", phone: "9876543210", role: "user", isVerified: true, subscription: "free" };

type World = { signedIn?: boolean; site?: typeof SITE; down?: boolean; /** The server answers, but with nothing in it. */ hollow?: boolean; latePictures?: boolean };

async function openSite(page: Page, path: string, { signedIn = false, site = structuredClone(SITE), down = false, hollow = false, latePictures = false }: World = {}) {
  const errors: string[] = [];
  const sent: { path: string; body: unknown }[] = [];
  const files: string[] = [];
  const world = { site, down, code: "482913" };
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => { if (/\/src\/company\/(?!pages\.tsx)|:\d+\/company\//.test(request.url())) files.push(request.url()); });
  await page.addInitScript((yes) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    if (!yes) return;
    localStorage.setItem("resqnow_user_token", "e2e-customer-token");
    localStorage.setItem("isAuthenticated", "true");
  }, signedIn);
  await page.route("**/vendor/web/**", (route) => route.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  await page.route("**://api.e2e.test/**", (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const reply = (status: number, body: unknown) => route.fulfill({ status, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, contentType: "application/json", body: JSON.stringify(body) });
    if (request.method() === "OPTIONS") return reply(204, {});
    if (world.down) return reply(503, { error: "Down for this test" });
    if (hollow && url.pathname.startsWith("/api/public/")) return reply(200, {});
    if (request.method() === "POST" && !/socket|telemetry|analytics|visit/.test(url.pathname)) sent.push({ path: url.pathname, body: request.postDataJSON() });
    switch (url.pathname) {
      case "/api/public/site": return reply(200, world.site);
      case "/api/public/stats": return reply(200, { users: 68, technicians: 23, incidents: 469, completedServices: 116 });
      case "/api/public/service-prices": {
        const vehicle = url.searchParams.get("vehicle") || "car";
        return reply(200, { vehicle, currency: "INR", services: Object.entries(PRICES[vehicle] ?? PRICES.car).map(([service, startingPrice]) => ({ service, startingPrice, technicianMinimum: startingPrice && Math.round(startingPrice / 1.1), technicians: startingPrice ? 3 : 0 })) });
      }
      case "/api/payments/config": return reply(200, { subscription_plans: PLANS });
      case "/api/public/contact": return reply(200, { message: "Sent" });
      case "/api/technicians/join": return reply(201, { ok: true });
      case "/api/users/send-otp": return reply(200, { message: "OTP sent" });
      case "/api/users/verify-otp":
        return (request.postDataJSON() as { otp: string }).otp === world.code ? reply(200, { token: "e2e-customer-token", user: CUSTOMER }) : reply(400, { error: "That code is not right" });
      case "/api/auth/me": return signedIn || sent.some((each) => each.path === "/api/users/verify-otp") ? reply(200, CUSTOMER) : reply(401, { error: "Not signed in" });
      case "/api/users/me/settings": return reply(200, { settings: {} });
      case "/api/vehicles": case "/api/service-requests": return reply(200, []);
      default: return reply(url.pathname.startsWith("/socket") ? 400 : 404, {});
    }
  });
  // With pictures held back the page never counts as fully loaded, so only the page itself is waited for.
  await page.goto(path, { waitUntil: latePictures ? "domcontentloaded" : "load" });
  return { errors, sent, files, world };
}

const PAGES: [path: string, name: string, heading: RegExp][] = [
  ["/", "home", /Say it once/],
  ["/platform", "platform", /./],
  ["/meet-thozhan", "thozhan", /./],
  ["/services", "services", /Whatever stopped you/],
  ["/solutions", "solutions", /./],
  ["/insurance-and-brands", "connect", /./],
  ["/technicians", "technicians", /./],
  ["/about", "story", /./],
  ["/coming-soon", "next", /./],
  ["/cities", "cities", /Kovai/],
  ["/contact", "contact", /./],
  ["/privacy-policy", "legal", /Privacy policy/i],
  ["/terms-of-service", "legal", /Terms of service/i],
  ["/delete-account", "delete", /Delete your ResQNow account/],
];

test("each address: a computer opens the website's page, a phone keeps the app's own", async ({ page }) => {
  const { errors, files } = await openSite(page, "/");
  if (onPhone()) {
    await expect(page.getByRole("navigation").filter({ hasText: "Home" }).last()).toBeVisible();
    // Pages only the website has open the app's home; the others are the app's own.
    for (const path of ["/platform", "/meet-thozhan", "/solutions", "/insurance-and-brands", "/coming-soon"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/$/);
    }
    for (const [path, words] of [["/services", "Get help"], ["/about", "Enterprise Mission"], ["/contact", "Send a message"], ["/privacy-policy", "Privacy Policy"], ["/terms-of-service", "Terms of Service"]]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: words }).first(), path).toBeVisible();
    }
    await page.goto("/technicians");
    await expect(page).toHaveURL(/\/technician\/landing$/);
    // Nothing of the website is ever fetched by a phone.
    expect(files).toEqual([]);
    expect(errors).toEqual([]);
    return;
  }
  test.setTimeout(120_000);
  const links = new Set<string>();
  for (const [path, name, heading] of PAGES) {
    await page.goto(path);
    const body = page.getByTestId(`company-${name}`);
    await expect(body, path).toBeVisible();
    await expect(body.getByRole("heading", { level: 1 }), path).toHaveText(heading);
    await expect(page, path).toHaveTitle(/ResQNow/);
    await expect(page.locator("footer"), path).toContainText("Udyam registered");
    expect(await noSideScroll(page), path).toBe(true);
    // Every picture that has been asked for is there.
    expect(await page.locator("img").evaluateAll((all) => (all as HTMLImageElement[]).filter((img) => img.complete && !img.naturalWidth).map((img) => img.src)), path).toEqual([]);
    const words = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    // The office's mobile numbers, talk of raising money and unfinished words stay off the website.
    expect(words, path).not.toMatch(/95665 ?10080|99948 ?06667|\binvest|pitch deck|market size|\bNaN\b|undefined|\[object|lorem/i);
    for (const href of await page.locator("a[href^='/']").evaluateAll((all) => all.map((a) => a.getAttribute("href")!))) links.add(href);
  }
  // Every link on the website leads to a page, and one that ends in #part to a part that is there.
  const known = new Set(PAGES.map(([path]) => path));
  for (const link of links) {
    const [path, part] = link.split("#");
    if (part) {
      await page.goto(link);
      await expect(page.locator(`[id="${part}"]`), link).toBeAttached();
    } else if (!known.has(path)) {
      await page.goto(link);
      await expect(page.locator("h1").first(), link).toBeVisible();
      await expect(page.getByText(/404|Page not found/i), link).toHaveCount(0);
    }
  }
  expect(errors).toEqual([]);
});

test("the prices are the server's, for the vehicle that is picked", async ({ page }) => {
  const { errors } = await openSite(page, onPhone() ? "/services" : "/");
  if (onPhone()) {
    await expect(page.locator("body")).toContainText("₹611");
    return;
  }
  const price = (service: string) => page.getByTestId(`price-${service}`);
  const vehicle = page.getByRole("group", { name: "Your vehicle" });
  await expect(price("towing")).toContainText("From ₹611");
  await expect(price("ev-charging")).toContainText("For EVs");
  await vehicle.getByRole("button", { name: "Two-wheeler" }).click();
  await expect(price("towing")).toContainText("From ₹402");
  await expect(price("mechanical")).toContainText("Not offered yet");
  await page.goto("/services");
  await expect(price("flat-tire")).toContainText("₹352");
  // Also inside Thozhan's film.
  await page.goto("/meet-thozhan");
  await expect(page.locator("[data-film]")).toContainText("Starts from ₹352");
  // The plans are the server's too: this one exists only there.
  const account = await page.context().newPage();
  await openSite(account, "/subscription", { signedIn: true });
  await expect(account.getByRole("article", { name: "Road Ready" })).toContainText("₹231");
  await expect(account.getByRole("article")).toHaveCount(2);
  await account.close();
  expect(errors).toEqual([]);
});

test("cities, address, email, links and Google Play follow what the office chose", async ({ page }) => {
  const { errors, world } = await openSite(page, "/cities");
  if (onPhone()) {
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    return;
  }
  const footer = page.locator("footer");
  const cities = page.getByTestId("company-cities");
  await expect(cities.getByRole("listitem").filter({ hasText: "Live today" })).toHaveText([/^Coimbatore/]);
  await expect(cities.getByRole("listitem").filter({ hasText: "Coming soon" })).toHaveText([/^Madurai/, /^Trichy/]);
  await expect(footer.getByRole("link", { name: "hello@resqnow.test" })).toHaveAttribute("href", "mailto:hello@resqnow.test");
  await expect(footer).toContainText("12 Test Road, Coimbatore 641 035");
  await expect(footer.getByRole("link", { name: "Instagram" })).toHaveCount(0);
  await shot(page, "cities");
  await page.goto("/");
  await expect(page.locator("#app")).toContainText("launching soon on Google Play");

  // The office opens a city, moves, adds an account and the app reaches Google Play.
  world.site = {
    ...world.site,
    cities: [...world.site.cities, { ...world.site.cities[0], name: "Erode" }],
    nextCities: ["Salem"],
    contact: { email: "care@resqnow.test", address: "7 New Street, Erode" },
    playStoreUrl: "https://play.google.com/store/apps/details?id=test",
    social: { instagram: "https://www.instagram.com/resqnow.test" },
  };
  await page.goto("/cities");
  await expect(cities.getByRole("listitem").filter({ hasText: "Live today" })).toHaveText([/^Coimbatore/, /^Erode/]);
  await expect(cities.getByRole("listitem").filter({ hasText: "Coming soon" })).toHaveText([/^Salem/]);
  await expect(cities.getByRole("heading", { name: "What you get in Coimbatore and Erode today" })).toBeVisible();
  await expect(footer).toContainText("7 New Street, Erode");
  await expect(footer.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", "https://www.instagram.com/resqnow.test");
  await page.goto("/");
  await expect(page.locator("#app").getByRole("link", { name: "Get it on Google Play" })).toHaveAttribute("href", /play\.google\.com/);
  expect(errors).toEqual([]);
});

test("a message from the contact page reaches the office", async ({ page }) => {
  const { errors, sent } = await openSite(page, "/contact");
  if (onPhone()) {
    await page.getByLabel("Full Name").fill("Priya");
    await page.getByLabel("Email Address").fill("priya@example.test");
    await page.getByLabel("Subject").fill("Insurance");
    await page.getByLabel("Message").fill("Please call");
    await page.getByRole("button", { name: /Send/ }).click();
    await expect.poll(() => sent).toEqual([{ path: "/api/public/contact", body: { name: "Priya", email: "priya@example.test", subject: "Insurance", message: "Please call" } }]);
    return;
  }
  const form = page.getByTestId("contact-form");
  await form.getByRole("button", { name: "Insurance" }).click();
  await form.getByLabel("Email address").fill("priya@");
  await form.getByRole("button", { name: "Send message" }).click();
  await expect(form.getByRole("alert")).toHaveText(["Please write your name", "Please write an email address we can reply to", "Please write a short message"]);
  expect(sent).toEqual([]);
  await form.getByLabel("Full name").fill("Priya");
  await form.getByLabel("Email address").fill("priya@example.test");
  await form.getByLabel("Your message").fill("Please call");
  await shot(page, "contact");
  await form.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByRole("heading", { name: "Message sent" })).toBeVisible();
  expect(sent).toEqual([{ path: "/api/public/contact", body: { name: "Priya", email: "priya@example.test", subject: "Insurance", message: "Please call" } }]);
  expect(errors).toEqual([]);
});

test("a technician asks to join from the technicians page", async ({ page }) => {
  const { errors, sent } = await openSite(page, "/technicians");
  if (onPhone()) {
    // The app's own page and its own short form, covered in technician-join.spec.ts.
    await page.locator('a[href="/technician/register"]').first().click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    return;
  }
  const form = page.getByTestId("join-form");
  await form.locator("button[type=submit]").click();
  await expect(form.getByRole("alert")).toHaveCount(4);
  await form.getByLabel("Your name").fill("Murugan");
  await form.getByLabel("Mobile number").fill("98765 43210");
  await form.getByRole("group", { name: "What do you do?" }).getByRole("button").first().click();
  await form.getByLabel("Your area").fill("Annur");
  await shot(page, "join");
  await form.locator("button[type=submit]").click();
  await expect(page.getByText("Thank you. We will call you back")).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0].path).toBe("/api/technicians/join");
  expect(sent[0].body).toMatchObject({ name: "Murugan", phone: "9876543210", area: "Annur", language: "en" });
  expect((sent[0].body as { services: string[] }).services).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("signing up: name, email and password, then the code from the email", async ({ page }) => {
  const { errors, sent } = await openSite(page, "/register");
  const phone = onPhone();
  const submit = page.locator("form button[type=submit]");
  const ASKS: Record<string, string> = { "Full name": "Enter your full name", "Email address": "Enter your email", Password: "Create a password", "Confirm password": "Confirm your password" };
  const label = (text: string) => (phone ? page.getByPlaceholder(ASKS[text]) : page.getByLabel(text, { exact: true }));
  if (!phone) {
    await submit.click();
    await expect(page.getByRole("alert")).toHaveCount(4);
    await expect(page.getByText("Please tick the box to agree")).toBeVisible();
  }
  await label("Full name").fill("Asha Raman");
  await label("Email address").fill("asha@example.test");
  await label("Password").fill("a-long-test-password");
  await label("Confirm password").fill("another-password");
  await page.getByRole("checkbox").check({ force: true });
  await submit.click();
  await expect(page.getByText("Passwords do not match")).toBeVisible();
  expect(sent).toEqual([]);
  await label("Confirm password").fill("a-long-test-password");
  await shot(page, "sign-up");
  await submit.click();
  await expect(page).toHaveURL(/\/otp-verify$/);
  expect(sent.map((each) => each.path)).toEqual(["/api/users/send-otp"]);
  expect(sent[0].body).toEqual({ name: "Asha Raman", email: "asha@example.test", password: "a-long-test-password" });

  const code = phone ? page.getByPlaceholder("123456") : page.getByLabel("6-digit code");
  await code.fill("111111");
  await submit.click();
  await expect(page.getByText("That code is not right")).toBeVisible();
  await code.fill("482913");
  await shot(page, "email-code");
  await submit.click();
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => localStorage.getItem("resqnow_user_token"))).toBe("e2e-customer-token");
  if (!phone) await expect(page.locator("header").getByRole("button", { name: "Your account" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("SOS opens the emergency request on a computer, and the emergency page on a phone", async ({ page }) => {
  await openSite(page, "/emergency");
  if (onPhone()) {
    await expect(page.getByRole("heading", { name: "Emergency help" })).toBeVisible();
    return;
  }
  await expect(page).toHaveURL(/\/request-service\/emergency$/);
  await expect(page.getByTestId("request-page")).toContainText("112");
  await page.goto("/");
  await page.locator("header").getByRole("link", { name: "SOS" }).click();
  await expect(page).toHaveURL(/\/request-service\/emergency$/);
});

test("when the server is down nothing is made up", async ({ page }) => {
  const { errors } = await openSite(page, "/", { down: true });
  if (onPhone()) {
    await expect(page.getByRole("navigation").filter({ hasText: "Home" }).last()).toBeVisible();
    return;
  }
  await expect(page.getByTestId("price-towing")).toContainText("Shown before you send");
  await expect(page.locator("#root")).not.toContainText("₹");
  await page.goto("/cities");
  const cities = page.getByTestId("company-cities");
  await expect(cities.getByRole("heading", { name: "What you get today" })).toBeVisible();
  await expect(cities.getByText("Live today")).toHaveCount(0);
  await expect(page.locator("footer a[href^='mailto:']")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("an answer from the server with nothing in it never breaks a page", async ({ page }) => {
  test.setTimeout(120_000);
  const { errors } = await openSite(page, "/", { hollow: true, signedIn: true });
  const paths = onPhone() ? ["/", "/services", "/request-service/towing/car"] : [...PAGES.map(([path]) => path), "/request-service", "/request-service/towing/car"];
  for (const path of paths) {
    const answered = page.waitForResponse(/\/api\/public\//);
    await page.goto(path);
    await answered;
    // A beat for the page to take the empty answer in.
    await page.waitForTimeout(400);
    await expect(page.locator("#root"), path).not.toBeEmpty();
    await expect(page.getByRole("heading", { name: "Something went wrong" }), path).toHaveCount(0);
    await expect(page.locator("#root"), path).not.toContainText(/NaN|undefined/);
  }
  expect(errors).toEqual([]);
});

test("Stay signed in: on a shared computer, closing the browser logs the customer out", async ({ page, context }) => {
  await openSite(page, "/settings", { signedIn: true });
  const token = () => page.evaluate(() => localStorage.getItem("resqnow_user_token"));
  if (onPhone()) {
    // The phone app has no such choice: the customer stays signed in as always.
    await expect(page.getByText("Asha Raman").first()).toBeVisible();
    await expect(page.getByRole("switch", { name: "Stay signed in" })).toHaveCount(0);
    await context.clearCookies();
    await page.reload();
    await expect(page.getByText("Asha Raman").first()).toBeVisible();
    expect(await token()).toBe("e2e-customer-token");
    return;
  }
  const stay = page.getByRole("switch", { name: "Stay signed in" });
  await expect(stay).toBeChecked();
  await stay.click();
  await expect(stay).not.toBeChecked();
  // Another page in the same visit: still signed in.
  await page.reload();
  await expect(stay).not.toBeChecked();
  expect(await token()).toBe("e2e-customer-token");
  // A closed browser takes the visit's cookie with it.
  await context.clearCookies();
  await page.reload();
  await expect(page).toHaveURL(/\/login/);
  expect(await token()).toBeNull();
});

test("the website is light and still for those who ask for it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  // The vehicles in the top picture come late, as they do on a slow connection.
  let send = () => {};
  const asked = new Promise<void>((resolve) => { send = resolve; });
  await page.route(/\/v-(car|tow)\.webp$/, async (route) => { await asked; await route.continue(); });
  const { errors } = await openSite(page, "/", { latePictures: true });
  if (onPhone()) {
    await expect(page.getByRole("navigation").filter({ hasText: "Home" }).last()).toBeVisible();
    return;
  }
  await expect(page.getByTestId("company-home")).toBeVisible();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  // Without motion everything is simply there: nothing waits for a scroll to appear, and nothing keeps moving.
  await expect(async () => {
    const hidden = await page.getByTestId("company-home").locator("h1, h2, .lead, .svs a:not(.na)").evaluateAll((all) => all.filter((each) => Number(getComputedStyle(each).opacity) < 0.99).length);
    expect(hidden).toBe(0);
  }).toPass({ timeout: 10_000 });
  // Only what is in the window: a taller picture would resize the window, and that redraws the road by itself.
  await page.waitForTimeout(1500);
  const without = await page.screenshot();
  send();
  // Drawn once is not enough: they still have to appear when they get here.
  await expect(async () => expect(await changedDots(page, without, await page.screenshot())).toMatch(/^\d{4,} dots/)).toPass({ timeout: 10_000 });
  // Two drawings of the same picture can differ by a shade nobody sees, so only what the eye would notice counts.
  const comesToRest = async () => {
    const first = await page.screenshot();
    await page.waitForTimeout(1500);
    expect(await changedDots(page, first, await page.screenshot())).toBe("");
  };
  await expect(comesToRest).toPass({ timeout: 15_000 });
  await comesToRest();
  expect(errors).toEqual([]);
});

test("the header stays while the next page is on its way", async ({ page }) => {
  const { errors } = await openSite(page, "/");
  if (onPhone()) {
    await expect(page.getByRole("navigation").filter({ hasText: "Home" }).last()).toBeVisible();
    return;
  }
  const header = page.locator("header");
  await expect(page.getByTestId("company-home")).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 1500));
  let arrive = () => {};
  const held = new Promise<void>((resolve) => { arrive = resolve; });
  await page.route("**/src/company/pages/Services.tsx*", async (route) => { await held; await route.continue(); });
  await header.getByRole("link", { name: "Services" }).click();
  // The page before stays, with the thin line above it, until the next one is here.
  await expect(page.getByRole("status", { name: "Opening the page" })).toBeVisible();
  await expect(header.getByRole("link", { name: "Services" })).toBeVisible();
  await expect(page.getByTestId("company-home")).toBeVisible();
  arrive();
  await expect(page.getByTestId("company-services")).toBeVisible();
  await expect(page.getByTestId("company-home")).toHaveCount(0);
  await expect(page.getByRole("status", { name: "Opening the page" })).toHaveCount(0);
  // The new page starts at its top.
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(errors).toEqual([]);
});

test("the chat button never covers the film's controls, or the app's bottom bar", async ({ page }) => {
  const { errors } = await openSite(page, onPhone() ? "/" : "/meet-thozhan");
  const chat = page.getByRole("button", { name: "Open Chatbot" });
  const clear = async (what: Locator) => {
    const [a, b] = [(await chat.boundingBox())!, (await what.boundingBox())!];
    return a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height;
  };
  if (onPhone()) {
    await expect(chat).toBeVisible();
    expect(await clear(page.getByRole("navigation").filter({ hasText: "Home" }).last())).toBe(true);
    return;
  }
  const again = page.getByRole("button", { name: "Start again" });
  for (const [width, height] of [[768, 700], [1024, 768], [1366, 768], [1440, 900], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    // Slide the controls through the whole corner, where the chat button waits.
    for (const down of [4, 24, 48, 80]) {
      await again.evaluate((node, gap) => window.scrollBy(0, node.getBoundingClientRect().bottom - window.innerHeight + gap), down);
      expect(await clear(again), `${width} wide, ${down} from the bottom`).toBe(true);
    }
  }
  await again.click();
  expect(errors).toEqual([]);
});

test("a phone held sideways keeps the app; a computer's narrow window is still a computer from 768 up", async ({ page }) => {
  const phone = onPhone();
  await page.setViewportSize(phone ? { width: 915, height: 412 } : { width: 800, height: 700 });
  const { errors, files } = await openSite(page, "/my-requests", { signedIn: true });
  await expect(page.getByTestId("account-requests")).toHaveCount(phone ? 0 : 1);
  await expect(page.getByText("No requests yet")).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("company-home")).toHaveCount(phone ? 0 : 1);
  if (phone) {
    await expect(page.getByRole("navigation").filter({ hasText: "Home" }).last()).toBeVisible();
    // Turning it back and forth changes nothing about that.
    await page.setViewportSize({ width: 412, height: 915 });
    await expect(page.getByRole("navigation").filter({ hasText: "Home" }).last()).toBeVisible();
    await page.setViewportSize({ width: 915, height: 412 });
    await expect(page.getByRole("navigation").filter({ hasText: "Home" }).last()).toBeVisible();
    expect(files).toEqual([]);
  }
  expect(await noSideScroll(page)).toBe(true);
  expect(errors).toEqual([]);
});
