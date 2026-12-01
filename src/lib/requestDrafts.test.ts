import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { clearRequestDrafts, readRequestDraft, requestDraftKey, writeRequestDraft } from "./requestDrafts";

// Fix #7 (QA-016): a half-filled request (name, phone, addresses, photos) is saved per
// account, never shown to another person on the same device, and cleared on sign-out.

const A = "5f3a9c2e-7b1d-4e8a-9c3f-2d6b8a1e4f70";
const B = "0b7e2c4d-91aa-4f3e-8c2d-6a1b9e7f3c51";
const draft = (name: string) => ({ currentStep: 2, formData: { name, phone: "9000000001", location: "Avinashi Road" } });

beforeEach(() => localStorage.clear());

describe("draft keys", () => {
  it("belong to one account", () => {
    expect(requestDraftKey(A, "towing", "car")).toBe(`resqnow_service_request_v2:${A}:towing_car`);
    expect(requestDraftKey(A, "towing", "car")).not.toBe(requestDraftKey(B, "towing", "car"));
  });

  it("are not made without a signed-in account", () => {
    for (const account of [null, undefined, "", "  "]) expect(requestDraftKey(account, "towing", "car")).toBeNull();
  });
});

describe("reading and writing", () => {
  it("brings back the account's own draft", () => {
    const key = requestDraftKey(A, "flat-tire", "bike");
    writeRequestDraft(key, draft("Asha"));
    expect(readRequestDraft(key)).toEqual(draft("Asha"));
  });

  it("does nothing without a key", () => {
    writeRequestDraft(null, draft("Asha"));
    expect(localStorage.length).toBe(0);
    expect(readRequestDraft(null)).toBeNull();
  });

  it("ignores and removes a broken or unrecognisable draft", () => {
    const key = requestDraftKey(A, "towing", "car")!;
    for (const stored of ["{not json", JSON.stringify({ formData: "x" }), JSON.stringify([1, 2]), JSON.stringify(null)]) {
      localStorage.setItem(key, stored);
      expect(readRequestDraft(key)).toBeNull();
      expect(localStorage.getItem(key)).toBeNull();
    }
  });

  it("starts at step 1 when the saved step is missing or nonsense", () => {
    const key = requestDraftKey(A, "towing", "car")!;
    localStorage.setItem(key, JSON.stringify({ formData: { name: "Asha" }, currentStep: "three" }));
    expect(readRequestDraft(key)?.currentStep).toBe(1);
  });
});

describe("clearing", () => {
  const seed = () => {
    writeRequestDraft(requestDraftKey(A, "towing", "car"), draft("Asha"));
    writeRequestDraft(requestDraftKey(B, "towing", "car"), draft("Bala"));
    localStorage.setItem(`${requestDraftKey(A, "towing", "car")}:submission:${A}`, "{}");
    localStorage.setItem(`${requestDraftKey(B, "towing", "car")}:submission:${B}`, "{}");
    // Drafts saved before this fix, with no account in the key.
    localStorage.setItem("resqnow_service_request_towing_car", JSON.stringify(draft("Old")));
    localStorage.setItem("resqnow_service_request_towing_car:submission:guest", "{}");
    // Unrelated settings stay.
    localStorage.setItem("vite-ui-theme", "dark");
    localStorage.setItem("resqnow_user_token", "token");
  };

  it("on sign-out removes every draft, old or new, and nothing else", () => {
    seed();
    clearRequestDrafts();
    expect(Object.keys({ ...localStorage }).sort()).toEqual(["resqnow_user_token", "vite-ui-theme"]);
  });

  it("when someone signs in keeps only their own drafts", () => {
    seed();
    clearRequestDrafts({ keepAccount: B });
    expect(readRequestDraft(requestDraftKey(B, "towing", "car"))).toEqual(draft("Bala"));
    expect(localStorage.getItem(`${requestDraftKey(B, "towing", "car")}:submission:${B}`)).toBe("{}");
    expect(readRequestDraft(requestDraftKey(A, "towing", "car"))).toBeNull();
    expect(localStorage.getItem("resqnow_service_request_towing_car")).toBeNull();
    expect(localStorage.getItem("resqnow_service_request_towing_car:submission:guest")).toBeNull();
    expect(localStorage.getItem("vite-ui-theme")).toBe("dark");
  });
});

// Regression guard: drafts are only ever saved through this module.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

it("no other code builds a request-draft storage key by hand", () => {
  const offenders = sourceFiles(join(process.cwd(), "src"))
    .filter((file) => !file.replace(/\\/g, "/").endsWith("src/lib/requestDrafts.ts"))
    .filter((file) => readFileSync(file, "utf8").includes("resqnow_service_request_"))
    .map((file) => relative(process.cwd(), file));
  expect(offenders).toEqual([]);
});
