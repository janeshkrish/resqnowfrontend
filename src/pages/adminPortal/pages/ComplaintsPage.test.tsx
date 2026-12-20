import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ComplaintsPage from "./ComplaintsPage";

const api = vi.hoisted(() => ({ create: vi.fn(), search: vi.fn() }));
vi.mock("@/contexts/AdminAuthContext", () => ({ useAdminAuth: () => ({ adminUser: { email: "kavya@resqnow.test" } }) }));
vi.mock("../api/portalApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/portalApi")>()),
  listComplaints: async () => ({ complaints: [] }),
  createComplaintEntry: api.create,
  searchEverything: api.search,
}));

const requestId = "0896f096-49af-598c-9c58-336d51b12a81";
const log = async (requestNumber: string) => {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><ComplaintsPage /></MemoryRouter></QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button", { name: /new/i }));
  const dialog = within(screen.getByTestId("new-complaint"));
  fireEvent.change(dialog.getByLabelText("What is the problem?"), { target: { value: "Asked for extra cash" } });
  fireEvent.change(dialog.getByLabelText("Request number"), { target: { value: requestNumber } });
  fireEvent.click(dialog.getByRole("button", { name: /log complaint/i }));
  return dialog;
};

describe("linking a new complaint to its request", () => {
  beforeEach(() => { api.create.mockReset().mockResolvedValue({ complaintId: 9 }); api.search.mockReset(); });

  it("finds the request behind the short number and saves its whole ID", async () => {
    api.search.mockResolvedValue({ requests: [{ id: "3c41ab52-1f0e-4b7a-8d21-5a6b7c8d9e0f" }, { id: requestId }] });
    await log("#0896f0");
    await waitFor(() => expect(api.create).toHaveBeenCalledWith({ title: "Asked for extra cash", description: `Request #${requestId}.`, severity: "medium" }));
  });

  it("says so when no request has that number, and logs nothing", async () => {
    api.search.mockResolvedValue({ requests: [] });
    const dialog = await log("0896F0");
    expect(await dialog.findByText(/No request has that number/)).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
  });
});
