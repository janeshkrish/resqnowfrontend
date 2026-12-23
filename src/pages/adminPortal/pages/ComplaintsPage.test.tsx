import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ComplaintsPage from "./ComplaintsPage";

const api = vi.hoisted(() => ({ create: vi.fn(), search: vi.fn(), assign: vi.fn(), complaints: [] as unknown[] }));
const ME = "99999999-9999-4999-8999-999999999999";
vi.mock("@/contexts/AdminAuthContext", () => ({ useAdminAuth: () => ({ adminUser: { id: ME, email: "kavya@resqnow.test" } }) }));
vi.mock("../api/portalApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/portalApi")>()),
  listComplaints: async () => ({ complaints: api.complaints }),
  getComplaint: async () => ({ complaint: api.complaints[0], updates: [] }),
  assignComplaintTo: api.assign,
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

describe("who looks after a complaint", () => {
  const complaint = { id: "33333333-3333-4333-8333-333333333333", title: "Came late", description: null, severity: "low", status: "open",
    assigned_admin_id: null, created_by: ME, created_by_email: "kavya@resqnow.test", created_at: "2026-12-23T05:00:00Z", updated_at: null };
  const open = async (row: Record<string, unknown>) => {
    api.complaints = [row];
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><ComplaintsPage /></MemoryRouter></QueryClientProvider>);
    return within(await screen.findByTestId("complaint"));
  };
  beforeEach(() => { api.assign.mockReset().mockResolvedValue({ success: true }); });
  afterEach(() => { api.complaints = []; });

  it("Take it sends this admin's id, which is what the database keeps", async () => {
    const detail = await open(complaint);
    fireEvent.click(detail.getByRole("button", { name: /take it/i }));
    await waitFor(() => expect(api.assign).toHaveBeenCalledWith(complaint.id, ME, "Taken"));
  });

  it("shows a complaint I have as mine, with a name and not an id", async () => {
    const detail = await open({ ...complaint, status: "assigned", assigned_admin_id: ME, assigned_admin_email: "kavya@resqnow.test" });
    expect(detail.getByText("With kavya")).toBeInTheDocument();
    expect(detail.queryByRole("button", { name: /take it/i })).toBeNull();
    expect(screen.getByRole("radio", { name: "Mine · 1" })).toBeInTheDocument();
  });

  it("shows the server's reason when it can't be handed over", async () => {
    api.assign.mockRejectedValue(new Error("There is no admin with that email address."));
    const detail = await open(complaint);
    fireEvent.click(detail.getByRole("button", { name: /hand over/i }));
    fireEvent.change(detail.getByLabelText("Hand to"), { target: { value: "nobody@resqnow.test" } });
    fireEvent.click(detail.getByRole("button", { name: /hand over/i }));
    expect(await detail.findByText("There is no admin with that email address.")).toBeInTheDocument();
  });
});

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
