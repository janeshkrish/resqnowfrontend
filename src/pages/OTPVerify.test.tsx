import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import OTPVerify from "./OTPVerify";

const auth = vi.hoisted(() => ({ register: vi.fn(), verifyOtp: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }));

const open = () => render(
  <MemoryRouter initialEntries={[{ pathname: "/otp-verify", state: { name: "Asha", email: "asha@example.com", password: "Test-password-1" } }]}>
    <Routes><Route path="/otp-verify" element={<OTPVerify />} /></Routes>
  </MemoryRouter>,
);
const wait = (seconds: number) => act(async () => { await vi.advanceTimersByTimeAsync(seconds * 1000); });

beforeEach(() => { vi.useFakeTimers(); auth.register.mockReset().mockResolvedValue({ message: "sent" }); });
afterEach(() => { vi.useRealTimers(); });

it("offers a new code after 60 seconds, and counts down again after sending one", async () => {
  open();
  expect(screen.getByRole("button", { name: "Resend code in 60 s" })).toBeDisabled();
  await wait(59);
  expect(screen.getByRole("button", { name: "Resend code in 1 s" })).toBeDisabled();
  await wait(1);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Resend code" })); });
  expect(auth.register).toHaveBeenCalledWith("Asha", "asha@example.com", "Test-password-1");
  expect(screen.getByRole("status")).toHaveTextContent("We sent a new code");
  expect(screen.getByRole("button", { name: "Resend code in 60 s" })).toBeDisabled();
});

it("says why when a new code could not be sent, and lets the customer try again", async () => {
  auth.register.mockRejectedValue(new Error("Please wait 20 seconds before requesting another OTP."));
  open();
  await wait(60);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Resend code" })); });
  expect(screen.getByRole("alert")).toHaveTextContent("Please wait 20 seconds");
  expect(screen.getByRole("button", { name: "Resend code" })).toBeEnabled();
  expect(document.body.textContent).not.toMatch(/significantly/);
});
