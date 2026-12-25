import axios from "axios";
import { apiUrl } from "@/lib/api";
import { adminApi } from "@/pages/adminExtended/api/adminExtendedApi";
import { announceAdminSessionEnded } from "@/lib/adminSession";
import type { RecordId } from "@/lib/recordId";

// The admin portal's reads. Every value comes from the backend; things that are not recorded come back as null.

/** Calls outside /api/admin (technician sign-up and approval routes) with the same admin token. */
export const rootApi = axios.create({ baseURL: apiUrl("/api"), timeout: 30000, headers: { "Content-Type": "application/json" } });
rootApi.interceptors.request.use((config) => {
  const token = window.localStorage.getItem("resqnow_admin_token") || window.localStorage.getItem("adminToken") || "";
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
rootApi.interceptors.response.use((response) => response, (error) => {
  if (error?.response?.status === 401) announceAdminSessionEnded();
  const message = error?.response?.data?.error || error?.response?.data?.message || error?.message || "Request failed.";
  return Promise.reject(new Error(message));
});

export type Paged<T> = { rows: T[]; total: number; page: number; limit: number; totalPages: number };

export type NavCounts = { live: number; alerts: number; applications: number; payouts: number; complaints: number; prospects?: number; passwordRequests?: number };
export const getNavCounts = async () => (await adminApi.get<NavCounts>("/portal/nav-counts")).data;

/** A technician who forgot their password and asked for a call. `technician` is null when nobody has the number. */
export type PasswordRequest = {
  id: RecordId;
  status: "open" | "done" | "closed";
  outcome: "temporary_password" | "self" | "not_them" | "remembered" | "duplicate" | "unknown_number" | "other" | null;
  phone: string;
  askedCount: number;
  callAttempts: number;
  createdAt: string | null;
  lastAskedAt: string | null;
  lastCallAt: string | null;
  handledAt: string | null;
  handledBy: string | null;
  technician: null | {
    id: RecordId; shopName: string; ownerName: string; phone: string; alternatePhone: string | null; area: string | null;
    services: string[]; experience: number | null; status: string; joinedAt: string | null; lastLoginAt: string | null;
  };
};
export type PasswordCloseReason = "not_them" | "remembered" | "duplicate" | "unknown_number" | "other";
/** Shown once, to read out on the call. Never kept: only its hash is stored. */
export type TemporaryPassword = { password: string; expiresAt: string; hours: number };
export const listPasswordRequests = async (status: "open" | "done") =>
  (await adminApi.get<{ rows: PasswordRequest[]; counts: { open: number; done: number } }>("/portal/password-requests", { params: { status } })).data;
export const markPasswordCallUnanswered = async (id: RecordId) => (await adminApi.post(`/portal/password-requests/${id}/no-answer`)).data;
export const givePasswordForRequest = async (id: RecordId) =>
  (await adminApi.post<TemporaryPassword>(`/portal/password-requests/${id}/temporary-password`, { checked: true })).data;
export const giveTechnicianTemporaryPassword = async (technicianId: RecordId) =>
  (await adminApi.post<TemporaryPassword>(`/portal/technicians/${technicianId}/temporary-password`, { checked: true })).data;
export const closePasswordRequest = async (id: RecordId, reason: PasswordCloseReason) =>
  (await adminApi.post(`/portal/password-requests/${id}/close`, { reason })).data;

/** Someone who left their details on the technician sign-up page and is waiting for a call. They are not a technician yet. */
export type JoinRequest = {
  id: RecordId;
  name: string;
  phone: string;
  services: string[];
  area: string | null;
  lat: number | null;
  lng: number | null;
  language: string | null;
  status: "waiting" | "selected" | "rejected";
  note: string | null;
  askedCount: number;
  askedAt: string | null;
  decidedAt: string | null;
  decidedBy: string | null;
  /** Set when a technician record already has this number. */
  technician: null | { id: RecordId; name: string; status: string };
};
export const listJoinRequests = async () => (await adminApi.get<{ rows: JoinRequest[] }>("/portal/join-requests")).data.rows;
/** Select: they get the link to the full form. Reject: not now, with the reason kept on record. */
export const decideJoinRequest = async (id: RecordId, decision: "select" | "reject", note: string) =>
  (await adminApi.post<JoinRequest>(`/portal/join-requests/${id}/decision`, { decision, note })).data;

export type TodayAlert = { requestId: RecordId; code: string; text: string; level: string; since: string | null; service: string | null; customer: string | null; technician: string | null };
export type Today = {
  generatedAt: string;
  completed: { today: number; sameTimeLastWeek: number };
  cancelledToday: number;
  requestsToday: number;
  requestsByHour: { today: number[]; lastWeek: number[]; currentHour: number };
  serviceMix: { service: string; count: number }[];
  money: {
    collected: number; payments: number; online: { amount: number; count: number }; cash: { amount: number; count: number };
    toTechnicians: number; toResqnow: number; payoutsWaiting: { amount: number; count: number }; cashDues: { amount: number; technicians: number };
  };
  technicians: { approved: number; onDuty: number; onJob: number; free: number; freePositions: { id: RecordId; name: string; position: { lat: number; lng: number } }[] };
  needs: {
    alerts: TodayAlert[];
    applications: { count: number; oldest: { id: RecordId; name: string; since: string | null } | null };
    payouts: { count: number; amount: number; names: string[] };
    complaints: { count: number; olderThanDay: number; latest: { id: RecordId; title: string } | null };
  };
};
export const getToday = async () => (await adminApi.get<Today>("/portal/today")).data;

export type SearchResults = {
  query: string;
  requests: { id: RecordId; status: string; phase: string; searchEndedAt?: string | null; service: string | null; vehicleType: string | null; vehicleModel: string | null; area: string | null; createdAt: string | null; fare: number | null; customer: string | null; technician: string | null }[];
  customers: { id: RecordId; name: string | null; email: string | null; phoneMasked: string | null; joinedAt: string | null; plan: string | null; requests: number }[];
  technicians: { id: RecordId; name: string; owner: string | null; phoneMasked: string | null; status: string; onDuty: boolean; currentJobId: RecordId | null; service: string | null }[];
  payments: { kind: "payment" | "payout"; id: RecordId; requestId?: RecordId; technicianId?: RecordId; technician?: string | null; method?: string; status: string; amount: number | null; reference: string | null; at: string | null }[];
};
export const searchEverything = async (q: string) => (await adminApi.get<SearchResults>("/portal/search", { params: { q } })).data;

export type RequestRow = {
  id: RecordId; status: string; phase: string; searchEndedAt?: string | null; createdAt: string | null; completedAt: string | null;
  service: string | null; vehicleType: string | null; vehicleModel: string | null; area: string | null; drop: string | null;
  customer: { id: RecordId; name: string | null } | null;
  technician: { id: RecordId; name: string | null; rating: number | null } | null;
  promisedAt: string | null; arrivedAt: string | null; lateMinutes: number | null; workMinutes: number | null;
  fare: number | null; margin: number | null;
  payment: { method: string | null; state: string | null; paid: boolean; refunded: number };
  priority: "high" | "normal";
};
export type RequestTab = "all" | "live" | "completed" | "cancelled" | "payment_due" | "refunded";
export type RequestList = Paged<RequestRow> & { counts: Record<RequestTab, number>; from: string; to: string };
export type RequestQuery = { tab?: RequestTab; days?: number; service?: string; payment?: string; priority?: string; technicianId?: RecordId; customerId?: RecordId; search?: string; page?: number; limit?: number };
export const listRequests = async (params: RequestQuery) => (await adminApi.get<RequestList>("/portal/requests", { params })).data;

export type TechnicianRow = {
  id: RecordId; name: string; owner: string | null; phoneMasked: string | null; area: string | null; services: string[]; vehicles: string[];
  now: { state: "on_job"; jobId: RecordId; jobStatus: string | null; jobService: string | null; alert: { code: string; text: string } | null }
    | { state: "free" } | { state: "offline"; lastSeenAt: string | null };
  hidden: boolean; jobs30: number; onTimeRate: number | null; rating: number | null; reviews: number; acceptRate: number | null; offers30: number;
  onDutyTodayMinutes: number; dues: number; joinedAt: string | null; needsLook: boolean;
  place?: { state: string; district: string; area: string }; baseSource?: "admin" | "signup" | "last_seen" | "none"; radiusKm?: number | null;
};
export type Facet = { value: string; count: number };
export type TechnicianFacets = { states: Facet[]; districts: Facet[]; areas: Facet[]; services: Facet[]; totals: { states: number; districts: number; areas: number; services: number } };
export type TechnicianTab = "all" | "on_duty" | "on_job" | "offline" | "hidden" | "needs_look";
export type TechnicianList = Paged<TechnicianRow> & { counts: Record<TechnicianTab, number>; facets?: TechnicianFacets };
export const listTechnicians = async (params: { tab?: TechnicianTab; search?: string; service?: string; state?: string; district?: string; area?: string; page?: number; limit?: number }) =>
  (await adminApi.get<TechnicianList>("/portal/technicians", { params })).data;

export type TechnicianPayouts = {
  wallet: { totalEarned: number; withdrawable: number; paidOut: number; onHold: number; lastActivityAt: string | null };
  requests: { id: RecordId; amount: number; status: string; upi: string | null; reason: string | null; utr: string | null; at: string | null; paidAt: string | null }[];
  payouts: { id: RecordId; amount: number; status: string; method: string | null; utr: string | null; to: string | null; at: string | null }[];
  dues: { id: RecordId; requestId: RecordId | null; amount: number; status: string; at: string | null }[];
};
export const getTechnicianPayouts = async (id: RecordId) => (await adminApi.get<TechnicianPayouts>(`/portal/technicians/${id}/payouts`)).data;

export type CustomerRow = {
  id: RecordId; name: string | null; email: string | null; phoneMasked: string | null; joinedAt: string | null; plan: string | null; status: string | null;
  vehicles: string[]; requests: number; cancelled: number; spent: number; lastRequestAt: string | null; liveRequestId: RecordId | null;
  area: CustomerArea | null; lastRequestMissed: boolean;
};
export type CustomerTab = "all" | "active" | "members" | "live" | "missed";
/** One of the coverage map's places. A customer's area is where they last asked for help. */
export type CustomerArea = { ref: string; name: string; district: string; state: string };
export type AreaCover = "none" | "few" | "ok";
/** `technicians` have their shop here; `reach` is how many the coverage map says can reach it (null when the map could not be read). */
export type CustomerAreaRow = CustomerArea & { customers: number; requests: number; missed: number; technicians: number; reach: number | null; cover: AreaCover };
export type MissedOutcome = "waiting" | "searching" | "cancelled" | "given" | "found" | "closed";
/** A request that found no technician: who asked, where, and what happened after. */
export type MissedRequest = {
  id: RecordId; at: string; service: string | null; vehicle: string | null; area: CustomerArea | null;
  customer: { id: RecordId; name: string | null; phoneMasked: string | null }; outcome: MissedOutcome; technician: string | null;
};
export type CustomerNumbers = { all: number; today: number; todayBefore: number; week: number; weekBefore: number; month: number; monthBefore: number; asked: number };
export type CustomerJoined = "today" | "week" | "month" | "asked";
export type CustomerList = Paged<CustomerRow> & {
  tab: CustomerTab; counts: Record<CustomerTab, number>; joinedThisMonth: number; numbers: CustomerNumbers;
  areas: CustomerAreaRow[]; unknownArea: number; unknownAsked: number; enough: number; noTechnicianDays: number; missed: MissedRequest[];
};
export type CustomerQuery = { tab?: CustomerTab; joined?: CustomerJoined; area?: string; search?: string; page?: number; limit?: number };
export const listCustomers = async (params: CustomerQuery) =>
  (await adminApi.get<CustomerList>("/portal/customers", { params })).data;

export type CustomerDetail = {
  id: RecordId; name: string | null; email: string | null; phoneMasked: string | null; phone: string | null; joinedAt: string | null; plan: string | null; status: string | null;
  signsInWith: "phone" | "email" | "google";
  live: { id: RecordId; status: string; phase: string; searchEndedAt?: string | null; service: string | null; technician: string | null } | null;
  totals: { requests: number; cancelled: number; spent: number; paidJobs: number; ratingGiven: number | null; ratings: number };
  requests: { id: RecordId; status: string; phase: string; searchEndedAt?: string | null; service: string | null; vehicleType: string | null; vehicleModel: string | null; createdAt: string | null; fare: number | null; technician: { id: RecordId; name: string } | null; rating: number | null }[];
  payments: { id: RecordId; requestId: RecordId | null; method: string | null; status: string; amount: number | null; refunded: number; reference: string | null; at: string | null }[];
  vehicles: { id: RecordId; type: string; make: string | null; model: string | null; plate: string | null }[];
  notes: { id: RecordId; by: string; text: string; at: string | null }[];
};
export const getCustomer = async (id: RecordId) => (await adminApi.get<CustomerDetail>(`/portal/customers/${id}`)).data;
export const addCustomerNote = async (id: RecordId, note: string) => (await adminApi.post(`/portal/customers/${id}/notes`, { note })).data;

export type Reports = {
  days: number; from: string; to: string;
  kpis: { requests: number; previousRequests: number; completed: number; completedRate: number | null; averageArrivalMinutes: number | null;
    collected: number; previousCollected: number; margin: number; cancelledRate: number | null; previousCancelledRate: number | null };
  perDay: { date: string; completed: number; cancelled: number; other: number }[];
  funnel: { step: string; count: number }[];
  busyHours: number[][];
  serviceMix: { service: string; count: number }[];
  cancellations: { total: number; reasons: { reason: string; count: number }[] };
};
export const getReports = async (days: number) => (await adminApi.get<Reports>("/portal/reports", { params: { days } })).data;

export type ServiceStat = { id: RecordId; name: string; slug: string; domain: string; active: boolean; technicians: number; priceMin: number | null; priceMax: number | null; requests30: number };
export const getServiceStats = async () => (await adminApi.get<ServiceStat[]>("/portal/services/stats")).data;

export type PriceMedian = { serviceId: RecordId; vehicleType: string; subtype: string; field: string; median: number; technicians: number };
export const getPriceMedians = async () => (await adminApi.get<PriceMedian[]>("/portal/prices/medians")).data;

export type CashDue = { technicianId: RecordId; name: string | null; phoneMasked: string | null; jobs: number; amount: number; oldest: string | null };
export const getCashDues = async () => (await adminApi.get<CashDue[]>("/portal/cash-dues")).data;

export type HandledAlert = { id: RecordId; requestId: RecordId; code: string; text: string; technician: string | null; flaggedAt: string | null; resolvedAt: string | null; actions: { type: string; by: string; at: string | null }[] };
export const getHandledAlerts = async () => (await adminApi.get<HandledAlert[]>("/portal/alerts/handled")).data;
export type MonitoringRules = { intervalSeconds: number; rules: { code: string; label: string; threshold: string }[] };
export const getAlertRules = async () => (await adminApi.get<MonitoringRules>("/portal/alerts/rules")).data;

export type AuditRow = { id: RecordId; by: string; type: string; group: string; targetType: string | null; targetId: string | null; metadata: Record<string, unknown> | null; at: string | null };
export type AuditList = Paged<AuditRow> & { days: number; counts: Record<string, number> };
export const listAudit = async (params: { group?: string; days?: number; search?: string; page?: number; limit?: number }) => (await adminApi.get<AuditList>("/portal/audit", { params })).data;

export const markAllNotificationsRead = async () => (await adminApi.post("/portal/notifications/read-all")).data;

export type PortalSettings = {
  admin: { email: string | null };
  dispatch: { offerTimeoutSeconds: number; retryDelaySeconds: number; maxRetries: number; recoveryWindowMinutes: number };
  monitoring: MonitoringRules;
  phoneSignIn: { configured: boolean };
};
export const getPortalSettings = async () => (await adminApi.get<PortalSettings>("/portal/settings")).data;

/** What the office decides about the company website. A link that is null is not shown there. */
export type WebsiteSettings = {
  nextCities: string[];
  email: string;
  address: string;
  playStoreUrl: string | null;
  instagram: string | null;
  linkedin: string | null;
  youtube: string | null;
  facebook: string | null;
  x: string | null;
};
export const getWebsiteSettings = async () => (await adminApi.get<WebsiteSettings>("/portal/website")).data;
export const saveWebsiteSettings = async (changes: Partial<WebsiteSettings>) => (await adminApi.put<WebsiteSettings>("/portal/website", changes)).data;

// --- Technician sign-up, approval and editing (the app's own routes) ---
export const getTechnicianProfile = async (id: RecordId) => (await rootApi.get<Record<string, unknown>>(`/technicians/${id}`)).data;
export const getTechnicianApprovalAudit = async (id: RecordId) => (await rootApi.get<unknown>(`/technicians/${id}/approval-audit`)).data;
export const getTechnicianServicePricing = async (id: RecordId) => (await rootApi.get<unknown[]>(`/technicians/${id}/service-pricing`)).data;
export const createTechnician = async (payload: Record<string, unknown>) => (await rootApi.post<{ id: string; status: string }>("/technicians/create", payload)).data;
export const updateTechnicianProfile = async (id: RecordId, payload: Record<string, unknown>) => (await rootApi.put(`/technicians/${id}/profile`, payload)).data;
export const approveTechnician = async (id: RecordId, reason: string) => (await rootApi.patch(`/technicians/${id}/approve`, { reason })).data;
export const rejectTechnician = async (id: RecordId, reason: string) => (await rootApi.patch(`/technicians/${id}/reject`, { reason })).data;
export const listPendingTechnicians = async () => (await rootApi.get<unknown>("/technicians/pending")).data;

export type ApplicationStatus = "pending" | "approved" | "rejected";
export type ApplicationPage = { items: Record<string, unknown>[]; counts: Record<ApplicationStatus, number>; next: number | null };
export const APPLICATIONS_PER_PAGE = 50;
export const applicationStatus = (row: Record<string, unknown>): ApplicationStatus =>
  row.verification_status === "verified" ? "approved" : row.verification_status === "rejected" ? "rejected" : "pending";

/** One page of the full sign-up forms: those who wait, longest waiting first; the others newest first. */
export async function listApplications(status: ApplicationStatus, page: number): Promise<ApplicationPage> {
  const limit = APPLICATIONS_PER_PAGE;
  const { data } = await rootApi.get<unknown>("/technicians/list", { params: { status, limit, page } });
  if (Array.isArray(data)) {
    // A server from before the pages answers with everyone.
    const rows = data as Record<string, unknown>[];
    const count = (key: ApplicationStatus) => rows.filter((row) => applicationStatus(row) === key).length;
    return { items: rows.filter((row) => applicationStatus(row) === status), counts: { pending: count("pending"), approved: count("approved"), rejected: count("rejected") }, next: null };
  }
  const answer = data as { items: Record<string, unknown>[]; total: number; counts: ApplicationPage["counts"] };
  return { items: answer.items, counts: answer.counts, next: page * limit < answer.total ? page + 1 : null };
}

export type PricingTemplate = {
  services: { id: RecordId; service_name: string; service_slug?: string }[];
  categories: { id: RecordId; category_name: string }[];
  subcategories: { id: RecordId; vehicle_category_id: RecordId; subcategory_name: string }[];
  pricingFields: { id: RecordId; service_id: RecordId; field_key: string; field_label: string; field_type?: string; required?: boolean | number }[];
  fleets?: { id: RecordId; fleet_name: string }[];
};
export const getPricingTemplate = async () => (await rootApi.get<PricingTemplate>("/technicians/pricing-template")).data;
export type ServicePricingRow = { id?: RecordId; service_id: RecordId; vehicle_category_id: RecordId; vehicle_subcategory_id?: RecordId | null; pricing_json: Record<string, string | number> | string };
export type AdminNote = { id: RecordId; adminId: string; /** The admin's name. */ by?: string | null; noteType: string; note: string; metadata: Record<string, unknown> | null; createdAt: string | null };
export const getTechnicianNotes = async (id: RecordId) => (await rootApi.get<{ notes: AdminNote[] }>(`/admin-extended/technicians/${id}/admin-notes`)).data.notes;
export const deleteTechnician = async (id: RecordId) => (await adminApi.delete(`/technicians/${id}`)).data;

// --- One request: the full record, who dispatch could offer it to, and its payment checks ---
export type RequestDetails = {
  request: { id: RecordId; createdTime: string | null; status: string; priority: "High" | "Normal"; serviceType: string; description: string; paymentStatus: string; cancellationReason: string | null };
  customer: { id: RecordId; name: string; phone: string; email: string; notes: string | null };
  vehicle: { number: string | null; type: string | null; category: string | null; model: string | null };
  location: { pickupAddress: string; destinationAddress: string | null; distanceKm: number | null };
  fare: { customerFare: number; technicianEarnings: number; platformMargin: number; tax: number; total: number; breakdown: Record<string, unknown> };
  attachments: { id: RecordId; fileName: string | null; url: string; mimeType: string | null; type: string; uploadedByType: string | null; createdAt: string | null }[];
};
export const getRequestDetails = async (id: RecordId) => (await adminApi.get<RequestDetails>(`/requests/${id}`)).data;

export type DispatchAudit = {
  request: { id: RecordId; status: string; service_type: string; vehicle_type: string | null; canonical_service_domain: string; canonical_vehicle_type: string; address: string | null; created_at: string | null };
  criteria: Record<string, unknown>;
  summary: { total_technicians: number; eligible_count: number; rejected_count: number; rejection_reason_counts: Record<string, number> };
  technicians: {
    technician_id: RecordId; name: string | null; status: string | null; is_active: unknown; is_available: unknown; service_type: string | null; service_area_range: number | null;
    distance_km: number | null; eligible: boolean; reject_reasons: string[]; dispatch_offer_status: string | null; dispatch_offer_sent_at: string | null; dispatch_offer_expires_at: string | null;
  }[];
};
export const getDispatchAudit = async (requestId: RecordId) => (await adminApi.get<DispatchAudit>(`/dispatch-audit/${requestId}`)).data;

export type PaymentDiagnostics = {
  requestId: string; generatedAt: string;
  request: { id: RecordId; status: string; payment_status: string | null; payment_method: string | null; amount: number | null; service_type: string | null; updated_at: string | null };
  payments: { id: RecordId; payment_method: string | null; status: string; amount: number | string | null; platform_fee: number | string | null; technician_amount: number | string | null; is_settled: unknown; created_at: string | null; razorpay_order_id: string | null; razorpay_payment_id: string | null }[];
  invoices: { id: RecordId; total_amount: number | string | null; status: string | null; has_invoice_pdf: unknown; created_at: string | null }[];
  technicianDues: { id: RecordId; technician_id: RecordId; amount: number | string; status: string; created_at: string | null }[];
  checks: Record<"request_exists" | "paid_status_consistent" | "payment_row_exists_if_paid" | "invoice_exists_if_paid" | "invoice_pdf_present" | "cash_due_record_present", boolean>;
};
export const getPaymentDiagnostics = async (requestId: RecordId) => (await rootApi.get<PaymentDiagnostics>(`/payments/diagnostics/request/${requestId}`)).data;

export type Candidate = { technicianId: RecordId; name: string; phone: string; location: string; distanceKm: number | null; rating: number; jobsCompleted: number; availability: string; status: string; services: string[]; matchesService: boolean };
export const getAssignCandidates = async (requestId: RecordId, search = "") =>
  (await adminApi.get<{ requestId: RecordId; data: Candidate[] }>(`/requests/${requestId}/candidates`, { params: { search: search || undefined, limit: 30 } })).data.data;

// --- Customer accounts (the old portal's add, edit and delete) ---
export const createCustomer = async (payload: { name: string; email: string; phone: string; password: string }) => (await adminApi.post<{ id: RecordId; message: string }>("/users", payload)).data;
export const updateCustomer = async (id: RecordId, payload: { name: string; password?: string }) => (await adminApi.put(`/users/${id}`, payload)).data;
export const deleteCustomer = async (id: RecordId) => (await adminApi.delete(`/users/${id}`)).data;

// --- Payments: the same payment records and checks the old Payment Logs page used ---
export type PaymentRecord = {
  payment_id: RecordId; service_request_id: RecordId; payment_method: string | null; payment_row_status: string | null; payment_total_amount: number | string | null;
  platform_fee: number | string | null; technician_amount: number | string | null; is_settled: unknown; payment_created_at: string | null;
  razorpay_order_id: string | null; razorpay_payment_id: string | null; request_status: string | null; request_payment_status: string | null; request_payment_method: string | null;
  service_type: string | null; customer_name: string | null; technician_name: string | null;
  checks: { request_paid_consistent: boolean; payment_method_consistent: boolean };
};
export const getPaymentOverview = async (limit = 200) =>
  (await rootApi.get<{ generatedAt: string; stats: Record<string, number | string | null>; records: PaymentRecord[] }>("/payments/diagnostics/overview", { params: { limit } })).data;
export type FlaggedPayment = { payment_id: RecordId; service_request_id: RecordId; flag_reason: string };
export const getFlaggedPayments = async () => (await rootApi.get<{ flaggedPayments: FlaggedPayment[] }>("/admin-extended/finance/flagged-payments", { params: { limit: 200 } })).data.flaggedPayments;
/** started: saved, Razorpay has not confirmed it yet. pending: accepted, the bank is working on it. failed: no money was sent. */
export type RefundStatus = "started" | "pending" | "processed" | "failed";
export type RefundHistory = {
  paymentId: RecordId; totalAmount: number; refundedAmount: number; remainingRefundable: number; refundStatus: string; paymentStatus: string | null; paymentMethod: string | null;
  refunds: { id: RecordId; refundReference: string | null; amount: number; technicianAdjustmentAmount: number; status: RefundStatus; reason: string | null; requestedBy: string | null; createdAt: string | null; metadata?: { failure?: { reason?: string } | null } | null }[];
};
export const getRefundHistory = async (paymentId: RecordId) => (await adminApi.get<RefundHistory>(`/finance/refunds/${paymentId}`)).data;
export const refundPayment = async (paymentId: RecordId, body: { refundAmount: number; reason: string; idempotencyKey: string }) =>
  // The server itself waits up to 20 seconds for Razorpay.
  (await adminApi.post<{ status: RefundStatus; refundedAmount: number }>(`/finance/refund/${paymentId}`, body, { timeout: 60_000 })).data;
export const downloadFinanceCsv = async (days = 30) => (await adminApi.get<Blob>("/finance/export", { params: { days }, responseType: "blob" })).data;

// --- Payouts: withdrawal requests, wallets, settling one payment, payout history ---
export type Withdrawal = {
  id: RecordId; technicianId: RecordId; technicianName: string | null; amount: number; status: string; upiId: string | null; beneficiaryName: string | null;
  note: string | null; rejectionReason: string | null; externalReference: string | null; paidAt: string | null; createdAt: string | null; upiLink: string | null;
};
type PagedData<T> = { data: T[]; pagination: { page: number; limit: number; total: number; totalPages: number } };
export const listWithdrawals = async (status: string) => (await adminApi.get<PagedData<Withdrawal>>("/finance/withdrawal-requests", { params: { status, limit: 100 } })).data;
export const markWithdrawalPaid = async (id: RecordId, body: { externalReference: string; notes?: string }) => (await adminApi.post(`/finance/withdrawal-requests/${id}/mark-paid`, body)).data;
export const rejectWithdrawal = async (id: RecordId, reason: string) => (await adminApi.post(`/finance/withdrawal-requests/${id}/reject`, { reason })).data;
export type Wallet = { technicianId: RecordId; technicianName: string | null; upiId: string | null; upiName: string | null; totalEarned: number; withdrawableBalance: number; totalPaidOut: number; onHoldBalance: number; lastTransactionAt: string | null };
export const listWallets = async () => (await adminApi.get<PagedData<Wallet>>("/finance/wallets", { params: { page: 1, limit: 100, onlyPositiveBalance: true } })).data;
export const payWholeWallet = async (body: { technicianId: RecordId; amount: number; externalReference: string; notes?: string; idempotencyKey: string }) => (await adminApi.post("/finance/payouts", body)).data;
export type Payout = { id: RecordId; technicianId: RecordId; technicianName: string | null; upiId: string | null; amount: number; status: string; payoutMethod: string | null; externalReference: string | null; processedBy: string | null; processedAt: string | null; createdAt: string | null };
export const listPayouts = async () => (await adminApi.get<PagedData<Payout>>("/finance/payouts", { params: { page: 1, limit: 100 } })).data;
export type UnsettledPayment = { transactionId: RecordId; requestId: RecordId | null; user: string | null; technician: string | null; upiId: string | null; amount: number; technicianAmount: number; platformFee: number; paymentToTechnicianStatus: string; status: string; date: string | null };
export const listUnsettled = async () => (await adminApi.get<PagedData<UnsettledPayment>>("/finance/transactions", { params: { status: "payment_pending", page: 1, limit: 100 } })).data;
/** The payment as it stands now, or null when nothing is due for it any more: asked again before the admin sends money (T-52). */
export const findUnsettled = async (transactionId: RecordId): Promise<UnsettledPayment | null> => {
  for (let page = 1; ; page += 1) {
    const { data, pagination } = (await adminApi.get<PagedData<UnsettledPayment>>("/finance/transactions", { params: { status: "payment_pending", page, limit: 100 } })).data;
    const row = data.find((item) => String(item.transactionId) === String(transactionId));
    if (row) return row;
    if (page >= pagination.totalPages) return null;
  }
};
export const settleOnePayment = async (transactionId: RecordId, body: { externalReference: string; notes?: string }) => (await adminApi.post(`/pay-technician/${transactionId}`, { ...body, idempotencyKey: `portal-settle-${transactionId}` })).data;
export const downloadPayoutCsv = async () => (await adminApi.get<Blob>("/finance/payout-queue/export", { responseType: "blob" })).data;

// --- Complaints (the admin complaint log) ---
export type Complaint = { id: RecordId; title: string; description: string | null; severity: string; status: string; assigned_admin_id: string | null; assigned_admin_email?: string | null; created_by: string | null; created_by_email?: string | null; created_at: string | null; updated_at: string | null; updates_count?: number };
export type ComplaintUpdate = { id: RecordId; update_type: string; note_text: string | null; metadata: Record<string, unknown> | null; created_by: string | null; created_by_email?: string | null; created_at: string | null };
export const listComplaints = async (status?: string) =>
  (await rootApi.get<{ complaints: Complaint[]; pagination: { total: number } }>("/admin-extended/complaints", { params: { status: status || undefined, limit: 200 } })).data;
export const getComplaint = async (id: RecordId) => (await rootApi.get<{ complaint: Complaint; updates: ComplaintUpdate[] }>(`/admin-extended/complaints/${id}`)).data;
export const createComplaintEntry = async (body: { title: string; description?: string; severity: string }) => (await rootApi.post<{ complaintId: RecordId }>("/admin-extended/complaints", body)).data;
export const assignComplaintTo = async (id: RecordId, assignedAdminId: string, note?: string) => (await rootApi.post(`/admin-extended/complaints/${id}/assign`, { assignedAdminId, note })).data;
export const resolveComplaintWith = async (id: RecordId, resolutionNote: string) => (await rootApi.post(`/admin-extended/complaints/${id}/resolve`, { resolutionNote })).data;
export const addComplaintNote = async (id: RecordId, note: string) => (await rootApi.post(`/admin-extended/complaints/${id}/internal-note`, { note })).data;

// --- Messages to technicians (logged in the audit log with their title) ---
type Sent = { success: boolean; payload: { technicianIds: RecordId[]; targetCount: number; title: string } };
export const sendAnnouncement = async (title: string, message: string) => (await rootApi.post<Sent>("/admin-extended/notifications/system-announcement", { title, message })).data;
export const sendToTechnicians = async (title: string, message: string, technicianIds: RecordId[]) => (await rootApi.post<Sent>("/admin-extended/notifications/technician-broadcast", { title, message, technicianIds })).data;
export const sendUrgent = async (title: string, message: string) => (await rootApi.post<Sent>("/admin-extended/notifications/emergency-message", { title, message })).data;

// --- Services, vehicle types, sub-types, price fields and tow trucks (the price setup technicians fill in) ---
export type ServiceMaster = { id: RecordId; service_name: string; service_slug: string; description: string | null; icon: string | null; active: number | boolean };
export type VehicleCategory = { id: RecordId; category_name: string; description?: string | null; active?: number | boolean };
export type VehicleSubcategory = { id: RecordId; vehicle_category_id: RecordId; subcategory_name: string; active?: number | boolean };
export type PricingField = { id: RecordId; service_id: RecordId; field_key: string; field_label: string; field_type: string | null; required: number | boolean; sort_order: number | null };
export type Fleet = { id: RecordId; fleet_name: string; description?: string | null; active?: number | boolean };
export const listServiceMaster = async () => (await adminApi.get<ServiceMaster[]>("/services")).data;
export const createServiceMaster = async (body: { service_name: string; description?: string; active?: boolean }) => (await adminApi.post("/services", body)).data;
export const updateServiceMaster = async (id: RecordId, body: { service_name: string; description?: string | null; icon?: string | null; active: boolean }) => (await adminApi.put(`/services/${id}`, body)).data;
export const deleteServiceMaster = async (id: RecordId) => (await adminApi.delete(`/services/${id}`)).data;
export const listVehicleCategories = async () => (await adminApi.get<VehicleCategory[]>("/vehicle-categories")).data;
export const createVehicleCategory = async (category_name: string) => (await adminApi.post("/vehicle-categories", { category_name, active: true })).data;
export const deleteVehicleCategory = async (id: RecordId) => (await adminApi.delete(`/vehicle-categories/${id}`)).data;
export const listVehicleSubcategories = async () => (await adminApi.get<VehicleSubcategory[]>("/vehicle-subcategories")).data;
export const createVehicleSubcategory = async (vehicle_category_id: RecordId, subcategory_name: string) => (await adminApi.post("/vehicle-subcategories", { vehicle_category_id, subcategory_name, active: true })).data;
export const deleteVehicleSubcategory = async (id: RecordId) => (await adminApi.delete(`/vehicle-subcategories/${id}`)).data;
export const listPricingFields = async () => (await adminApi.get<PricingField[]>("/pricing-fields")).data;
export const createPricingField = async (body: { service_id: RecordId; field_key: string; field_label: string; required: boolean; sort_order: number }) => (await adminApi.post("/pricing-fields", { ...body, field_type: "Number" })).data;
export const deletePricingField = async (id: RecordId) => (await adminApi.delete(`/pricing-fields/${id}`)).data;
export const listFleets = async () => (await adminApi.get<Fleet[]>("/fleets")).data;
export const createFleet = async (fleet_name: string) => (await adminApi.post("/fleets", { fleet_name, active: true })).data;
export const deleteFleet = async (id: RecordId) => (await adminApi.delete(`/fleets/${id}`)).data;

// --- Email templates ---
export type EmailTemplate = { eventType: string; subject: string; content: string; updatedAt?: string | null; updated_at?: string | null };
export const listEmailTemplates = async () => (await adminApi.get<EmailTemplate[]>("/email-templates")).data;
export const saveEmailTemplate = async (eventType: string, body: { subject: string; content: string }) => (await adminApi.put<EmailTemplate>(`/email-templates/${encodeURIComponent(eventType)}`, body)).data;
