import { expect, it } from "vitest";

import { canHandJobOver, jobStepBody, tooFarAsk } from "./technicianJobSteps";

it("lets a technician hand a job over until the work or the loading starts", () => {
  for (const status of ["accepted", "en-route", "on-the-way", "arrived", "en_route_pickup", "arrived_pickup"]) expect(canHandJobOver(status), status).toBe(true);
  for (const status of ["assigned", "in-progress", "vehicle_loaded", "enroute_drop", "payment_pending", "completed", "paid", "cancelled"]) expect(canHandJobOver(status), status).toBe(false);
});

it("tells the server that this app can ask for a reason, on arrivals only", () => {
  expect(jobStepBody("arrived")).toEqual({ status: "arrived", asksReason: true });
  expect(jobStepBody("arrived_drop", "The pin is wrong")).toEqual({ status: "arrived_drop", asksReason: true, reason: "The pin is wrong" });
  expect(jobStepBody("en-route")).toEqual({ status: "en-route" });
  expect(jobStepBody("cancelled", "My vehicle has a problem")).toEqual({ status: "cancelled", reason: "My vehicle has a problem" });
});

it("asks for a reason only when the server says the phone is too far away", () => {
  expect(tooFarAsk("arrived", { code: "too_far", error: "You are 3 km away." })).toEqual({ kind: "too-far", status: "arrived", note: "You are 3 km away." });
  expect(tooFarAsk("arrived", { code: "job_paid", error: "Paid" })).toBeNull();
  expect(tooFarAsk("arrived", null)).toBeNull();
});
