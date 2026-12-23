import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

// Fix #9 (QA-006): every record in ResQNow has a UUID. Admin pages that turned IDs
// into numbers got NaN and showed "does not exist" (customers), opened nothing
// (requests, complaints, Live), mixed up payment flags and lost the watch list.

const CUSTOMER = "5f3a9c2e-7b1d-4e8a-9c3f-2d6b8a1e4f70";
const REQUEST = "0b7e2c4d-91aa-4f3e-8c2d-6a1b9e7f3c51";
const COMPLAINT = "c2d4e6f8-1a3b-4c5d-8e7f-9a0b1c2d3e4f";

const api = vi.hoisted(() => ({
  getCustomer: vi.fn(),
  listRequests: vi.fn(),
  listComplaints: vi.fn(),
  getComplaint: vi.fn(),
  getPaymentDiagnostics: vi.fn(),
}));
vi.mock("./api/portalApi", async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }));
vi.mock("./RequestPanel", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  default: ({ requestId }: { requestId: unknown }) => <div data-testid="request-panel">{String(requestId)}</div>,
}));
vi.mock("@/pages/adminExtended/monitor/LiveRequestsBoard", () => ({
  default: ({ initialOpenId }: { initialOpenId: unknown }) => <div data-testid="live-board">{String(initialOpenId)}</div>,
}));
vi.mock("@/pages/adminExtended/monitor/adminLive", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useAdminEvents: () => undefined,
}));
vi.mock("@/contexts/AdminAuthContext", () => ({ useAdminAuth: () => ({ adminUser: { email: "ops@resqnow.test" } }) }));

const never = () => new Promise(() => {});

function open(path: string, route: string, Page: () => JSX.Element) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path={route} element={<Page />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe("admin pages open records by their real IDs", () => {
  it("a customer opens instead of 'That customer does not exist'", async () => {
    api.getCustomer.mockImplementation(never);
    const { default: CustomerPage } = await import("./pages/CustomerPage");
    open(`/admin/customers/${CUSTOMER}`, "/admin/customers/:customerId", CustomerPage);
    await waitFor(() => expect(api.getCustomer).toHaveBeenCalledWith(CUSTOMER));
    expect(screen.queryByText("That customer does not exist")).toBeNull();
  });

  it("a nonsense customer address still says it does not exist", async () => {
    const { default: CustomerPage } = await import("./pages/CustomerPage");
    open("/admin/customers/not-a-record", "/admin/customers/:customerId", CustomerPage);
    expect(await screen.findByText("That customer does not exist")).toBeInTheDocument();
    expect(api.getCustomer).not.toHaveBeenCalled();
  });

  it("a request link opens that request's panel", async () => {
    api.listRequests.mockImplementation(never);
    const { default: RequestsPage } = await import("./pages/RequestsPage");
    open(`/admin/requests/${REQUEST}`, "/admin/requests/:requestId", RequestsPage);
    expect(await screen.findByTestId("request-panel")).toHaveTextContent(REQUEST);
  });

  it("a complaint link loads that complaint", async () => {
    api.listComplaints.mockResolvedValue({ complaints: [] });
    api.getComplaint.mockImplementation(never);
    const { default: ComplaintsPage } = await import("./pages/ComplaintsPage");
    open(`/admin/complaints/${COMPLAINT}`, "/admin/complaints/:complaintId", ComplaintsPage);
    await waitFor(() => expect(api.getComplaint).toHaveBeenCalledWith(COMPLAINT));
  });

  it.each(["request", "refund"])("a payment link (?%s=) loads that request's payment", async (kind) => {
    api.getPaymentDiagnostics.mockImplementation(never);
    const { default: PaymentsPage } = await import("./pages/PaymentsPage");
    open(`/admin/payments?${kind}=${REQUEST}`, "/admin/payments", PaymentsPage);
    await waitFor(() => expect(api.getPaymentDiagnostics).toHaveBeenCalledWith(REQUEST));
    expect(screen.queryByText(/NaN/)).toBeNull();
  });

  it("the Live page opens the request named in its link", async () => {
    const { default: LivePage } = await import("./pages/LivePage");
    open(`/admin/live?open=${REQUEST}`, "/admin/live", LivePage);
    expect(await screen.findByTestId("live-board")).toHaveTextContent(REQUEST);
  });
});

describe("the watch list survives a reload", () => {
  it("keeps pinned request IDs and drops junk left by the old number-only version", async () => {
    const { readWatchList } = await vi.importActual<typeof import("@/pages/adminExtended/monitor/adminLive")>(
      "@/pages/adminExtended/monitor/adminLive");
    // NaN from the old version was saved as null; the same request in capitals is a duplicate.
    window.localStorage.setItem("resqnow_admin_watch_list", JSON.stringify([REQUEST, null, "not a record", REQUEST.toUpperCase()]));
    expect(readWatchList()).toEqual([REQUEST]);
  });
});

// Regression guard: no reachable admin code may turn a record ID into a number.
const ADMIN_DIRS = ["src/pages/adminPortal", "src/pages/adminExtended"];
const NUMERIC_ID_PATTERNS = [
  /\b(?:Number|parseInt)\(\s*params\.get\(/, // Number(params.get("open"))
  // Number(x.id), Number(row.payment_id), Number(params.requestId), Number((data as …)?.requestId)
  /\b(?:Number|parseInt)\((?:[^()]|\([^()]*\))*?(?:\b(?:id|[a-z]\w*Id)|\w+_id)\s*\)/,
  // Number(openRequest), Number(selectedTechnician): a link's ID kept in a variable
  /\b(?:Number|parseInt)\(\s*(?:\w*(?:Request|Payment|Technician|Customer|Complaint)|request|payment|technician|customer|complaint)\s*\)/,
  /\.map\(Number\)/, // pasted or stored ID lists turned into numbers
];
const NUMERIC_ID = { test: (line: string) => NUMERIC_ID_PATTERNS.some((pattern) => pattern.test(line)) };

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

it("no admin page converts a record ID to a number", () => {
  const offenders = ADMIN_DIRS.flatMap((dir) => sourceFiles(join(process.cwd(), dir)))
    .flatMap((file) => readFileSync(file, "utf8").split("\n")
      .map((line, index) => ({ file: relative(process.cwd(), file), line: index + 1, text: line.trim() }))
      .filter(({ text }) => NUMERIC_ID.test(text)));
  expect(offenders).toEqual([]);
});
