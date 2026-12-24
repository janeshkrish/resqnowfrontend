import { expect, test, type Page } from "@playwright/test";

import { openPortal } from "./fixtures/adminPortal";
import { onPhone } from "./fixtures/layout";
import { TECHNICIAN, fakeSocketServer } from "./fixtures/technicianPortal";
import { serveTestMap } from "./fixtures/testMap";

// Every photo is made smaller on the phone before it is uploaded. The photos are drawn here, in the
// browser, and each test looks at the file the app hands to /api/upload.

test.use({ geolocation: { latitude: 11.0168, longitude: 76.9558 }, permissions: ["geolocation"] });

const MB = 1024 * 1024;
type Sent = { name: string; type: string; size: number; start: number[]; hasExif: boolean; width: number; height: number; corners: number[][] };

type TestWindow = Window & { __uploads: File[]; __open: typeof createImageBitmap };

/** Keeps every file sent to /api/upload, before the test's own stand-in server answers. */
const keepUploads = (page: Page) => page.addInitScript(() => {
  const kept: File[] = [];
  Object.assign(window, { __uploads: kept, __open: window.createImageBitmap.bind(window) });
  const send = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (String(input instanceof Request ? input.url : input).endsWith("/api/upload") && init?.body instanceof FormData) kept.push(init.body.get("file") as File);
    return send(input, init);
  };
});

async function sent(page: Page, count: number): Promise<Sent> {
  await expect.poll(() => page.evaluate(() => (window as unknown as TestWindow).__uploads.length), { timeout: 30_000 }).toBe(count);
  return page.evaluate(async () => {
    const { __uploads, __open } = window as unknown as TestWindow;
    const file = __uploads.at(-1)!;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const picture = await __open(file, { imageOrientation: "from-image" });
    const { width, height } = picture;
    const context = Object.assign(document.createElement("canvas"), { width, height }).getContext("2d")!;
    context.drawImage(picture, 0, 0);
    const at = (x: number, y: number) => [...context.getImageData(x, y, 1, 1).data.slice(0, 3)];
    return {
      name: file.name, type: file.type, size: file.size, start: [...bytes.slice(0, 3)],
      hasExif: new TextDecoder("latin1").decode(bytes.slice(0, 4096)).includes("Exif"),
      width, height, corners: [at(20, 20), at(width - 20, 20), at(20, height - 20), at(width - 20, height - 20)],
    };
  });
}

/** A street-like picture with a camera's grain; `grain` 255 is pure noise, the heaviest a photo can be. */
async function cameraPhoto(page: Page, { width = 4000, height = 3000, grain = 14, quality = 0.95 } = {}) {
  const base64 = await page.evaluate(async (wanted) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: wanted.width, height: wanted.height });
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    const sky = context.createLinearGradient(0, 0, 0, wanted.height);
    sky.addColorStop(0, "#7fb2e5");
    sky.addColorStop(0.5, "#e8dcc8");
    sky.addColorStop(1, "#4a4a4d");
    context.fillStyle = sky;
    context.fillRect(0, 0, wanted.width, wanted.height);
    for (let index = 0; index < 260; index += 1) {
      context.fillStyle = `hsl(${(index * 47) % 360} 45% ${25 + (index % 50)}%)`;
      context.fillRect((index * 977) % wanted.width, (index * 613) % wanted.height, 40 + (index * 31) % 420, 30 + (index * 17) % 300);
    }
    const pixels = context.getImageData(0, 0, wanted.width, wanted.height);
    for (let index = 0; index < pixels.data.length; index += 1) if (index % 4 !== 3) pixels.data[index] += (Math.random() - 0.5) * 2 * wanted.grain;
    context.putImageData(pixels, 0, 0);
    const file = await new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob!), "image/jpeg", wanted.quality));
    const url = await new Promise<string>((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.readAsDataURL(file); });
    return url.split(",")[1];
  }, { width, height, grain, quality });
  return Buffer.from(base64, "base64");
}

/** A picture in two halves: left red, or see-through in a PNG, and right blue with a little grain. */
async function halves(page: Page, type: "image/png" | "image/jpeg", width = 4000, height = 3000) {
  const base64 = await page.evaluate(({ type, width, height }) => {
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const context = canvas.getContext("2d")!;
    if (type === "image/jpeg") { context.fillStyle = "#f00"; context.fillRect(0, 0, width / 2, height); }
    const right = context.createImageData(width / 2, height);
    for (let index = 0; index < right.data.length; index += 4) right.data.set([Math.random() * 8, Math.random() * 8, 247 + Math.random() * 8, 255], index);
    context.putImageData(right, width / 2, 0);
    return canvas.toDataURL(type, 1).split(",")[1];
  }, { type, width, height });
  return Buffer.from(base64, "base64");
}

/** The EXIF note a phone held upright writes: "turn me a quarter to the right" (6), and where it was taken. */
function turnedPhoto(jpeg: Buffer) {
  const tiff = Buffer.alloc(56);
  tiff.write("MM\0*", 0, "latin1");
  tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(2, 8);
  const entry = (at: number, tag: number, type: number, count: number) => { tiff.writeUInt16BE(tag, at); tiff.writeUInt16BE(type, at + 2); tiff.writeUInt32BE(count, at + 4); };
  entry(10, 0x0112, 3, 1);
  tiff.writeUInt16BE(6, 18);
  entry(22, 0x8825, 4, 1);
  tiff.writeUInt32BE(38, 30);
  tiff.writeUInt16BE(1, 38);
  entry(40, 0x0001, 2, 2);
  tiff.write("N\0", 48, "latin1");
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const length = Buffer.alloc(2);
  length.writeUInt16BE(body.length + 2);
  return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1]), length, body, jpeg.subarray(2)]);
}

const COLOURS = { red: [255, 0, 0], blue: [0, 0, 255], white: [255, 255, 255] };
const named = (colour: number[]) => Object.entries(COLOURS).find(([, wanted]) => colour.every((value, index) => Math.abs(value - wanted[index]) < 16))?.[0] ?? String(colour);

/** Our own server is answered here, and nothing else on the internet is asked. */
async function answer(page: Page, answers: Record<string, unknown>) {
  await page.route((url) => !["localhost", "api.e2e.test"].includes(url.hostname) && url.protocol.startsWith("http"), (route) => route.abort());
  await page.route((url) => url.hostname === "api.e2e.test", (route) => {
    const path = new URL(route.request().url()).pathname;
    const body = path === "/api/upload" ? { url: `/api/upload/files/${Date.now()}-photo.jpg` } : answers[path];
    return route.fulfill({ status: body === undefined ? 404 : 200, contentType: "application/json", body: JSON.stringify(body ?? {}) });
  });
}

test("asking for help: a camera photo over 10 MB is sent small, and a photo taken upright stays upright", async ({ page }) => {
  await keepUploads(page);
  await page.addInitScript(() => localStorage.setItem("resqnow_user_token", "e2e-customer-token"));
  await answer(page, {
    "/api/auth/me": { id: 41, name: "Asha", email: "asha@example.test", phone: "9876543210", isVerified: true },
    "/api/vehicles": [{ id: 1, type: "car", make: "Tata Motors", model: "Nexon", license_plate: "KA 01 AB 1234", status: "ready", created_at: "2026-09-01T10:00:00Z" }],
    "/api/public/vehicle-photo": { photo: null },
    "/api/public/reverse-geocode": { display_name: "21, Race Course Road, Coimbatore", address: { suburb: "Race Course", road: "Race Course Road", city: "Coimbatore" } },
    "/api/technicians/nearby": [],
  });
  await serveTestMap(page);
  await page.goto("/request-service/lockout/car?vehicle=1");
  // A phone has the button in a bar along the bottom, a computer in the summary beside the questions.
  const next = onPhone() ? page.locator(".rqf-cta") : page.getByTestId("request-next");
  await page.getByRole("radio", { name: "No", exact: true }).click();
  await page.getByRole("radio", { name: /Locked inside/ }).click();
  await next.click();
  await expect(page.getByLabel("Help comes to")).toHaveValue("21, Race Course Road, Coimbatore");
  await next.click();
  const input = page.locator('input[type="file"]');
  const chips = page.locator(".rqf-attach-chip");

  const heavy = await cameraPhoto(page, { grain: 255 });
  expect(heavy.length).toBeGreaterThan(10 * MB);
  await input.setInputFiles({ name: "IMG_20260901.jpg", mimeType: "image/jpeg", buffer: heavy });
  const small = await sent(page, 1);
  expect(small).toMatchObject({ name: "IMG_20260901.jpg", type: "image/jpeg", start: [0xff, 0xd8, 0xff], width: 1600, height: 1200 });
  expect(small.size).toBeLessThan(heavy.length / 5);
  await expect(chips).toHaveText([/Photo/]);

  // Stored lying down, left half red. Turned upright, red is the top half.
  const upright = turnedPhoto(await halves(page, "image/jpeg"));
  await input.setInputFiles({ name: "upright.jpg", mimeType: "image/jpeg", buffer: upright });
  const turned = await sent(page, 2);
  expect(turned).toMatchObject({ type: "image/jpeg", start: [0xff, 0xd8, 0xff], width: 1200, height: 1600, hasExif: false });
  expect(turned.corners.map(named)).toEqual(["red", "red", "blue", "blue"]);
  await expect(chips).toHaveText([/Photo 1/, /Photo 2/]);

  // An older Android refuses the "turn it upright" option; an image element does the same work there.
  await page.evaluate(() => { window.createImageBitmap = () => Promise.reject(new TypeError("'from-image' is not a valid enum value")); });
  await input.setInputFiles({ name: "older-phone.jpg", mimeType: "image/jpeg", buffer: upright });
  const older = await sent(page, 3);
  expect(older).toMatchObject({ name: "older-phone.jpg", type: "image/jpeg", width: 1200, height: 1600, hasExif: false });
  expect(older.corners.map(named)).toEqual(["red", "red", "blue", "blue"]);
});

test("technician profile: a normal camera photo is sent at a fraction of its size", async ({ page }) => {
  await keepUploads(page);
  await fakeSocketServer(page);
  await page.addInitScript((me) => {
    localStorage.setItem("resqnow_technician_token", "e2e-technician-token");
    localStorage.setItem("resqnow_technician", JSON.stringify(me));
  }, TECHNICIAN);
  await answer(page, { "/api/technicians/me": TECHNICIAN, "/api/technicians/me/profile": { technician: TECHNICIAN }, "/api/technicians/me/settings": {} });
  await page.goto("/technician/profile?tab=profile");
  await expect(page.getByTestId("technician-details")).toBeVisible();

  const photo = await cameraPhoto(page, { width: 3000, height: 4000 });
  await page.locator('input[type="file"][capture]').setInputFiles({ name: "selfie.jpg", mimeType: "image/jpeg", buffer: photo });
  const small = await sent(page, 1);
  expect(small).toMatchObject({ name: "selfie.jpg", type: "image/jpeg", start: [0xff, 0xd8, 0xff], width: 1200, height: 1600 });
  expect(small.size).toBeLessThan(photo.length / 5);
  expect(small.size).toBeLessThan(MB);
  await expect(page.getByText("Profile photo updated")).toBeVisible();
});

test("technician sign-up: shop photos stay large enough to read, and a see-through PNG gets a white background", async ({ page }) => {
  await keepUploads(page);
  await fakeSocketServer(page);
  await answer(page, { "/api/public/reverse-geocode": { display_name: "14 Avinashi Road, Coimbatore", address: { suburb: "Peelamedu", city: "Coimbatore", county: "Coimbatore", state: "Tamil Nadu", postcode: "641001" } } });
  await serveTestMap(page);
  await page.goto("/technician/register/form");
  await page.getByLabel(/Your Name/).fill("Arun Kumar");
  await page.getByLabel(/Shop Name/).first().fill("Arun Auto Care");
  await page.getByLabel(/Mobile Number/).fill("9876543210");
  await page.getByLabel(/^Password/).fill("road-side-9");
  await page.getByLabel(/Confirm Password/).fill("road-side-9");
  await page.getByRole("button", { name: "Detect My Location (GPS)" }).click();
  await expect(page.getByLabel(/^Full Address/)).toHaveValue("14 Avinashi Road, Coimbatore");
  const next = page.getByRole("button", { name: "Continue", exact: true });
  await next.click();
  await page.getByRole("button", { name: "Car", exact: true }).click();
  await page.getByRole("button", { name: "Flat tyre", exact: true }).click();
  await next.click();

  const photo = await cameraPhoto(page);
  await page.getByLabel("Upload Shop Front").setInputFiles({ name: "shop.jpg", mimeType: "image/jpeg", buffer: photo });
  const shop = await sent(page, 1);
  expect(shop).toMatchObject({ name: "shop.jpg", type: "image/jpeg", start: [0xff, 0xd8, 0xff], width: 2200, height: 1650 });
  expect(shop.size).toBeLessThan(photo.length / 3);
  await expect(page.getByAltText("Shop Front preview")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Shop Front" })).toBeVisible();

  const seeThrough = await halves(page, "image/png");
  await page.getByLabel("Upload Facilities").setInputFiles({ name: "board.png", mimeType: "image/png", buffer: seeThrough });
  await expect(page.getByRole("button", { name: "Remove Facilities" })).toBeVisible();
  const board = await sent(page, 2);
  expect(board).toMatchObject({ name: "board.jpg", type: "image/jpeg", start: [0xff, 0xd8, 0xff], width: 2200, height: 1650 });
  expect(board.corners.map(named)).toEqual(["white", "blue", "white", "blue"]);
  await expect(next).toBeEnabled();
});

test("admin portal: a technician's shop photo is made smaller too", async ({ page }) => {
  await keepUploads(page);
  const { w } = await openPortal(page, "/admin/technicians/42/edit");
  const form = page.getByTestId("technician-form");
  await form.locator(".ad-step").nth(2).click();
  const photo = await cameraPhoto(page);
  await form.getByLabel("Upload Tools / bay").setInputFiles({ name: "tools.jpg", mimeType: "image/jpeg", buffer: photo });
  const small = await sent(page, 1);
  expect(small).toMatchObject({ name: "tools.jpg", type: "image/jpeg", start: [0xff, 0xd8, 0xff], width: 2200, height: 1650 });
  expect(small.size).toBeLessThan(photo.length / 3);
  await expect(form.getByRole("button", { name: "Remove Tools / bay" })).toBeVisible();
  expect(w.calls.some((call) => call.path === "/api/upload")).toBe(true);
});
