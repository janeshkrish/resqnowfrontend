import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";

import { AddCustomerDialog } from "./CustomerDialogs";

const api = vi.hoisted(() => ({ createCustomer: vi.fn(), updateCustomer: vi.fn(), deleteCustomer: vi.fn() }));
vi.mock("./api/portalApi", () => api);
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const onAdded = vi.fn();
const fill = (phone: string) => {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><AddCustomerDialog onClose={() => {}} onAdded={onAdded} /></MemoryRouter></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("Full name *"), { target: { value: "Asha Raman" } });
  fireEvent.change(screen.getByLabelText("Mobile number *"), { target: { value: phone } });
  fireEvent.change(screen.getByLabelText("Email *"), { target: { value: "Asha@Example.test" } });
  for (const label of ["Password *", "Confirm password *"]) fireEvent.change(screen.getByLabelText(label), { target: { value: "road-side-9" } });
  fireEvent.click(screen.getByRole("button", { name: "Create customer" }));
};
beforeEach(() => { vi.clearAllMocks(); api.createCustomer.mockResolvedValue({ id: "c9" }); });

// T-56: a customer the admin added had no phone number, so no technician could call them.
it("needs a mobile number and sends its 10 digits", async () => {
  fill("+91 98431 22760");
  await waitFor(() => expect(onAdded).toHaveBeenCalledWith("c9"));
  expect(api.createCustomer).toHaveBeenCalledWith({ name: "Asha Raman", email: "asha@example.test", phone: "9843122760", password: "road-side-9" });
});

it.each(["", "12345"])("adds nobody with the number '%s'", (phone) => {
  fill(phone);
  expect(screen.getByText("Write their 10-digit mobile number.")).toBeInTheDocument();
  expect(api.createCustomer).not.toHaveBeenCalled();
});

it("leads to the customer who already has the number", async () => {
  api.createCustomer.mockRejectedValue(Object.assign(new Error("A customer with this mobile number already exists."), { data: { code: "phone_taken", customerId: "c4" } }));
  fill("9843122760");
  expect(await screen.findByRole("link", { name: "Open that customer" })).toHaveAttribute("href", "/admin/customers/c4");
});
