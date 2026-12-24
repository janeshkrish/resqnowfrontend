/**
 * "Help Thozhan learn": on the website, on unless the customer turns it off; in the app, off until they say yes. After
 * the notice has been seen on the website, or the question answered with a yes in the app (LearnNotice.tsx), a finished
 * conversation goes to ResQNow's own server as text, so a later Thozhan can learn from it. The server takes names, numbers and places out before
 * saving (resqnowbackend/services/voiceLearning.js); addresses said at the landmark and drop steps never leave the phone.
 */
import { Capacitor } from "@capacitor/core";
import type { AnswerValue, Answers } from "@/lib/requestForm";
import { apiFetch } from "@/lib/api";
import type { VoiceDraft } from "./engine";
import type { Lang } from "./lexicon";

/** The wording of the notice and the choice page (pages/Settings.tsx). Change it together with the server's when the wording changes. */
export const LEARNING_POLICY_VERSION = "2026-12-23";
const SHOWN = `?policy=${LEARNING_POLICY_VERSION}`;
export const LEARNING_KEY = ["voice", "learning"] as const;
const SENT_KEY = "resqnow_thozhan_learning";
const PLACE_STEPS = ["drop", "landmark", "location"];

/**
 * In the app nothing is saved before the customer taps yes. Google Play's User Data policy requires it: a tap to accept,
 * before anything is collected, and leaving the question unanswered is a no.
 */
export const asksFirst = () => Capacitor.isNativePlatform();

/** `chosen`: the customer tapped yes or no themselves. Until then it is on by default on the website and off in the app, and the notice is shown. */
export type LearningStatus = { available: boolean; on: boolean; chosen: boolean; saved: number };
/** One thing the customer said or tapped, and whether Thozhan could read it. */
export type LearningTurn = {
  asked: string;
  via: "voice" | "typed" | "tap";
  lang?: Lang | null;
  result: "understood" | "ai" | "missed" | "question" | "danger" | "tap";
  said?: string;
  /** What the microphone wrote before the customer corrected it. */
  heardAs?: string;
  value?: AnswerValue;
};

async function ask(path = "", init: RequestInit = {}): Promise<LearningStatus> {
  const res = await apiFetch(`/api/voice/learning${path}`, { signal: AbortSignal.timeout(8000), ...init });
  if (!res.ok) throw new Error("Could not reach ResQNow.");
  const data = await res.json();
  const chosen = data?.chosen !== false;
  return { available: data?.available === true, on: data?.on === true && (chosen || !asksFirst()), chosen, saved: Number(data?.saved) || 0 };
}
export const fetchLearning = () => ask(SHOWN);
export const chooseLearning = (on: boolean) => ask("", { method: "PUT", body: JSON.stringify({ on, policyVersion: LEARNING_POLICY_VERSION }) });
export const forgetLearning = () => ask(`/conversations${SHOWN}`, { method: "DELETE" });

/** What was said, without the words of a place. */
export function learningTurn(turn: LearningTurn): LearningTurn {
  if (!PLACE_STEPS.includes(turn.asked)) return turn;
  const { asked, via, lang, result } = turn;
  return { asked, via, lang, result };
}

/** Sends one conversation. It never gets in the customer's way: a failure is simply a lost lesson. */
export function sendConversation(turns: LearningTurn[], draft: VoiceDraft, outcome: "form" | "left") {
  try {
    // A form that comes from this conversation must never be matched to an earlier one.
    if (outcome === "form") sessionStorage.removeItem(SENT_KEY);
    if (!turns.some((turn) => turn.said && !PLACE_STEPS.includes(turn.asked))) return;
    const key = crypto.randomUUID();
    if (outcome === "form") sessionStorage.setItem(SENT_KEY, key);
    void apiFetch("/api/voice/learning/conversations", {
      method: "POST", keepalive: true, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ key, policyVersion: LEARNING_POLICY_VERSION, outcome, turns: turns.slice(0, 40).map(learningTurn), understood: { service: draft.service, family: draft.family, answers: draft.answers } }),
    }).catch(() => {});
  } catch { /* an older phone or a private window: the request goes on as always */ }
}

/** Nothing is being shared, so the form to come belongs to no saved conversation. */
export function dropConversation() {
  try { sessionStorage.removeItem(SENT_KEY); } catch { /* nothing saved */ }
}

/** The customer has checked the form and sent it: what they sent is the right reading of what they said. */
export function confirmConversation(sent: { service: string; family: string; answers: Answers }) {
  try {
    const key = sessionStorage.getItem(SENT_KEY);
    if (!key) return;
    sessionStorage.removeItem(SENT_KEY);
    void apiFetch(`/api/voice/learning/conversations/${key}/sent`, { method: "POST", keepalive: true, signal: AbortSignal.timeout(8000), body: JSON.stringify(sent) }).catch(() => {});
  } catch { /* the request is already sent; only the lesson is lost */ }
}
