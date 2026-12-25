import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";

import DeleteAccount from "./DeleteAccount";

// T-44: a signed-in customer's account is really deleted; it used to send a mail to the office only.

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), status: vi.fn(), endSession: vi.fn(), user: null as object | null, technician: null as object | null }));
vi.mock("@/lib/api", () => ({ apiFetch: mocks.apiFetch, readJsonSafely: (response: Response) => response.json() }));
vi.mock("@/lib/passwordRecovery", () => ({ recoveryRequest: mocks.status }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: mocks.user, endSession: mocks.endSession }) }));
vi.mock("@/contexts/TechnicianAuthContext", () => ({ useTechnicianAuth: () => ({ technician: mocks.technician }) }));

const answer = (status: number, body: object = {}) => mocks.apiFetch.mockImplementation(async () => new Response(JSON.stringify(body), { status }));
const sent = () => mocks.apiFetch.mock.calls.map(([path, init]) => [path, JSON.parse(init.body)]);
const start = (path = "/delete-account") => {
  render(<MemoryRouter initialEntries={[path]}><DeleteAccount /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
};
const confirm = () => fireEvent.click(screen.getByRole("button", { name: "Yes, delete it" }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user = { id: "41", name: "Asha Raman", phone: "9876543210", email: "asha@example.test" };
  mocks.technician = null;
  mocks.status.mockResolvedValue({ hasPassword: true });
  answer(200, { success: true });
});

it("asks for the password, deletes the account and forgets the customer on this phone", async () => {
  start();
  const field = await screen.findByLabelText("Your password");
  expect(screen.getByRole("button", { name: "Yes, delete it" })).toBeDisabled();
  fireEvent.change(field, { target: { value: "road-side-9" } });
  confirm();
  expect(await screen.findByText("Your account is deleted")).toBeInTheDocument();
  expect(sent()).toEqual([["/api/users/me/delete", { password: "road-side-9" }]]);
  expect(mocks.endSession).toHaveBeenCalledTimes(1);
});

it("asks for the word DELETE when the account has no password", async () => {
  mocks.status.mockResolvedValue({ hasPassword: false });
  start();
  fireEvent.change(await screen.findByLabelText("Type DELETE to confirm"), { target: { value: " DELETE " } });
  confirm();
  await screen.findByText("Your account is deleted");
  expect(sent()).toEqual([["/api/users/me/delete", { confirm: "DELETE" }]]);
});

it("says what is in the way and deletes nothing", async () => {
  answer(409, { code: "BOOKING_OPEN", error: "You have a request that is still open." });
  start();
  fireEvent.change(await screen.findByLabelText("Your password"), { target: { value: "road-side-9" } });
  confirm();
  expect(await screen.findByRole("alert")).toHaveTextContent("You have a request that is still open.");
  expect(screen.getByRole("link", { name: "Open my requests" })).toHaveAttribute("href", "/my-requests");
  expect(mocks.endSession).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Keep my account" }));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("asks for the password after all when the server wants it", async () => {
  mocks.status.mockRejectedValue(new Error("offline"));
  answer(400, { code: "PASSWORD_REQUIRED", error: "Enter your password." });
  start();
  fireEvent.change(await screen.findByLabelText("Type DELETE to confirm"), { target: { value: "DELETE" } });
  confirm();
  expect(await screen.findByLabelText("Your password")).toHaveValue("");
});

it("still sends a technician's wish to the office", async () => {
  mocks.user = null;
  mocks.technician = { id: "7", name: "Arun Kumar", phone: "9000000007", email: "" };
  start("/delete-account?for=technician");
  confirm();
  expect(await screen.findByText("We have your request")).toBeInTheDocument();
  expect(sent()[0][0]).toBe("/api/public/contact");
  await waitFor(() => expect(mocks.endSession).not.toHaveBeenCalled());
});
