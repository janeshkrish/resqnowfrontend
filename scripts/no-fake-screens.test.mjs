import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Launch checklist #21: no live screen shows made-up updates or claims a message was sent
// when nothing was sent. A source check, so the fake pages can't quietly come back.

const SRC = new URL("../src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

function appFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return appFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.|\.spec\./.test(entry.name) ? [path] : [];
  });
}

const FAKE = [
  /MOCK_NOTIFICATIONS/,
  /Mock Data for the demonstration/i,
  /has been sent to the service provider/i,
  /TODO: Implement service communications/i,
  /Service Request Completed[\s\S]{0,80}Oct 25th/,
];

test("no app source carries the retired fake updates or the fake 'sent' message", () => {
  for (const file of appFiles(SRC)) {
    const text = readFileSync(file, "utf8");
    for (const pattern of FAKE) assert.doesNotMatch(text, pattern, `${file} matches ${pattern}`);
  }
});

test("the retired addresses lead to My requests, not to a page", () => {
  const app = readFileSync(join(SRC, "App.tsx"), "utf8");
  assert.match(app, /<Route path="notifications" element=\{<Navigate to="\/my-requests" replace \/>\} \/>/);
  assert.match(app, /<Route path="service-communication\/:serviceId" element=\{<Navigate to="\/my-requests" replace \/>\} \/>/);
  assert.doesNotMatch(app, /pages\/Notifications"|ServiceCommunication/);
});
