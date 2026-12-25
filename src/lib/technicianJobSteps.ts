import { normalizeTechnicianStatus } from "@/utils/technicianStatus";

// The job steps where the technician may have to say why: handing the job over (T-11), and marking an arrival
// from far away (T-12). The rules are the server's (resqnowbackend/routes/service_requests.js).

/** On the way or at the vehicle, before any work or loading: the job can still go to another technician. */
export const canHandJobOver = (status: unknown) =>
  ["accepted", "en-route", "arrived", "en_route_pickup", "arrived_pickup"].includes(normalizeTechnicianStatus(status));

export const isArrivalStep = (status: string) => ["arrived", "arrived_pickup", "arrived_drop"].includes(status);

/** What is sent for a step. `asksReason` tells the server that this app can ask, so it may stop a far-away arrival. */
export const jobStepBody = (status: string, reason?: string) => ({
  status,
  ...(isArrivalStep(status) ? { asksReason: true } : {}),
  ...(reason ? { reason } : {}),
});

/** Why the technician is asked for a reason. `status` is the arrival they tried to mark, `note` what the server said. */
export type ReasonAsk = { kind: "hand-over" } | { kind: "too-far"; status: string; note: string };

/** The server refused an arrival because the phone is far from the place. */
export const tooFarAsk = (status: string, answer: { code?: unknown; error?: unknown } | null | undefined): ReasonAsk | null =>
  answer?.code === "too_far" ? { kind: "too-far", status, note: String(answer.error || "") } : null;
