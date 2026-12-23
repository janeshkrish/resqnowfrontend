import { expect, it } from "vitest";

import { csvCell } from "./csv";
import { indianMobile, profileProblem } from "./profileChecks";

it("accepts an Indian mobile number however it is typed, and nothing else", () => {
  for (const typed of ["9843122760", "+91 98431 22760", "098431-22760"]) expect(indianMobile(typed)).toBe("9843122760");
  for (const typed of ["12345", "abc", "", "5843122760", "98431227601"]) expect(indianMobile(typed)).toBe("");
});

it("names what is wrong with a detail", () => {
  const today = new Date(2026, 11, 23);
  expect(profileProblem("phone", "12345")).toMatch(/valid 10-digit/);
  expect(profileProblem("phone", "")).toBe("");
  expect(profileProblem("birthday", "2090-01-01", today)).toMatch(/future/);
  expect(profileProblem("birthday", "2026-12-23", today)).toBe("");
  expect(profileProblem("birthday", "1800-01-01", today)).toMatch(/year/);
  expect(profileProblem("name", "a".repeat(121))).toMatch(/too long/);
  expect(profileProblem("name", "Asha")).toBe("");
});

it("exports text that starts like a formula as text", () => {
  expect(csvCell("=1+1")).toBe("'=1+1");
  expect(csvCell("@SUM(A1),2")).toBe("\"'@SUM(A1),2\"");
  expect([-5, "12.5", "Asha", null].map(csvCell)).toEqual(["-5", "12.5", "Asha", ""]);
});
