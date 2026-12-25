import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";

import { adminApi } from "@/pages/adminExtended/api/adminExtendedApi";
import { findUnsettled } from "../api/portalApi";
import PayoutsPage from "./PayoutsPage";

// T-52: the page told the admin to pay from the bank first, and only then said there was nothing to pay.

const PAYMENT = "7d1f0a52-3b6c-4d8e-9f20-1a2b3c4d5e6f";
const calls = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/pages/adminExtended/monitor/adminLive", () => ({ useAdminEvents: () => undefined }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const due = (over: object = {}) => ({ transactionId: PAYMENT, requestId: "0b7e2c4d-91aa-4f3e-8c2d-6a1b9e7f3c51", user: "Asha", technician: "Vijay P", upiId: "vijay@upi", amount: 550, technicianAmount: 470, platformFee: 80, paymentToTechnicianStatus: "pending", status: "completed", date: "2026-12-24T06:00:00Z", ...over });
const page = (data: object[], totalPages = 1) => ({ data: { data, pagination: { page: 1, limit: 100, total: data.length, totalPages } } });
let unsettled: () => Promise<object>;

beforeEach(() => {
  vi.restoreAllMocks();
  unsettled = async () => page([due()]);
  calls.get.mockReset().mockImplementation((path: string) => (path === "/finance/transactions" ? unsettled() : Promise.resolve(path === "/portal/cash-dues" ? { data: [] } : page([]))));
  calls.post.mockReset().mockResolvedValue({ data: {} });
  vi.spyOn(adminApi, "get").mockImplementation(calls.get as never);
  vi.spyOn(adminApi, "post").mockImplementation(calls.post as never);
});
const openPayment = async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><PayoutsPage /></MemoryRouter></QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button", { name: /By payment/ }));
  return screen.findByRole("button", { name: "Settle this payment" });
};
const dialog = async () => within(await screen.findByTestId("pay-dialog"));

it("looks again before the bank step, and shows what is due now", async () => {
  const settle = await openPayment();
  unsettled = async () => page([due({ technicianAmount: 300 })]);
  fireEvent.click(settle);
  const pay = await dialog();
  expect(pay.queryByText("Pay from the company account")).toBeNull();
  expect(await pay.findByText("Pay from the company account")).toBeTruthy();
  expect(pay.getByRole("link", { name: /Open UPI app/ }).getAttribute("href")).toContain("am=300.00");
  fireEvent.change(pay.getByLabelText("Paste the UTR from the bank"), { target: { value: "429115306712" } });
  fireEvent.click(pay.getByRole("button", { name: /Mark ₹300 paid/ }));
  await waitFor(() => expect(calls.post).toHaveBeenCalledWith(`/pay-technician/${PAYMENT}`, expect.objectContaining({ externalReference: "429115306712" })));
});

it("tells the admin not to send money when nothing is due any more", async () => {
  const settle = await openPayment();
  unsettled = async () => page([]);
  fireEvent.click(settle);
  const pay = await dialog();
  expect(await pay.findByText("Do not send any money.")).toBeTruthy();
  expect(pay.queryByText("Pay from the company account")).toBeNull();
  expect((pay.getByRole("button", { name: /Mark ₹470 paid/ }) as HTMLButtonElement).disabled).toBe(true);
});

it("does not let the admin pay while it could not check", async () => {
  const settle = await openPayment();
  unsettled = async () => { throw new Error("offline"); };
  fireEvent.click(settle);
  const pay = await dialog();
  expect(await pay.findByText("Do not pay yet.", {}, { timeout: 4000 })).toBeTruthy();
  unsettled = async () => page([due()]);
  fireEvent.click(pay.getByRole("button", { name: "Check again" }));
  expect(await pay.findByText("Pay from the company account")).toBeTruthy();
});

it("looks through every page before it says that nothing is due", async () => {
  calls.get.mockImplementation(async (_path: string, config: { params: { page: number } }) => page(config.params.page === 2 ? [due()] : [due({ transactionId: "other" })], 2));
  expect((await findUnsettled(PAYMENT))?.transactionId).toBe(PAYMENT);
  expect(await findUnsettled("missing")).toBeNull();
  expect(calls.get).toHaveBeenCalledTimes(4);
});
