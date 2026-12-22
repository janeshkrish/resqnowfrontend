import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api";
import { emptyDraft } from "./engine";
import { confirmConversation, dropConversation, sendConversation, type LearningTurn } from "./learning";

vi.mock("@/lib/api", () => ({ apiFetch: vi.fn(async () => new Response("{}")) }));
const fetched = vi.mocked(apiFetch);
const talk: LearningTurn[] = [
  { asked: "start", via: "voice", lang: "tg", result: "understood", said: "bike puncture" },
  { asked: "drop", via: "voice", result: "understood", said: "12 Gandhi Street", heardAs: "12 Gandhi", value: "12 Gandhi Street" },
];
const body = (call: number) => JSON.parse(String(fetched.mock.calls[call][1]?.body));
beforeEach(() => { sessionStorage.clear(); fetched.mockClear(); });
afterEach(() => vi.restoreAllMocks());

it("never sends the words of a place", () => {
  sendConversation(talk, emptyDraft(), "form");
  expect(body(0).turns[1]).toEqual({ asked: "drop", via: "voice", result: "understood" });
  expect(String(fetched.mock.calls[0][1]?.body)).not.toContain("Gandhi");
});

it("the sent form confirms its own conversation, once", () => {
  sendConversation(talk, emptyDraft(), "form");
  sendConversation([], emptyDraft(), "left"); // Thozhan's page closes behind the form
  const sent = { service: "flat-tire", family: "bike", answers: {} };
  confirmConversation(sent);
  confirmConversation(sent);
  expect(fetched).toHaveBeenCalledTimes(2);
  expect(fetched.mock.calls[1][0]).toBe(`/api/voice/learning/conversations/${body(0).key}/sent`);
});

it("a later talk that shares nothing is never matched to an earlier one", () => {
  const sent = { service: "battery", family: "car", answers: {} };
  sendConversation(talk, emptyDraft(), "form");
  dropConversation();
  confirmConversation(sent);
  sendConversation(talk, emptyDraft(), "form");
  sendConversation([talk[1]], emptyDraft(), "form"); // only a place was said: nothing to learn from
  confirmConversation(sent);
  expect(fetched).toHaveBeenCalledTimes(2);
});

it("a phone that can't do it never disturbs the request", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  expect(() => { sendConversation(talk, emptyDraft(), "form"); confirmConversation({ service: "battery", family: "car", answers: {} }); }).not.toThrow();
});
