// Lists of bookings come one page at a time, newest first (LOAD-014, 015). The first page also holds every booking
// that is still open, however old it is, and how many bookings there are.
import { apiFetch } from "@/lib/api";
import { isCancelled, isPast, isWorkDone, newestFirst, requestId, requestStatus, requestTime, type MyRequest } from "@/lib/myRequests";

/** past: cancelled, or done and paid. past-done: the same without the cancelled ones. */
export type Show = "past" | "past-done" | "done" | "cancelled";
export type BookingCounts = { all: number; past: number; done: number; cancelled: number };
export type BookingPage<Booking = MyRequest> = { items: Booking[]; next: string | null; counts: BookingCounts | null };
export type PageOptions = { limit: number; before?: string | null; show?: Show };

export const PAGE_SIZE = 30;

const PART: Record<Show, (booking: MyRequest) => boolean> = {
  past: isPast,
  "past-done": (booking) => isPast(booking) && !isCancelled(booking),
  done: isWorkDone,
  cancelled: isCancelled,
};
// A job the technician turned down is not a cancelled one: their list says "You said no" and keeps it under All.
const JOB_PART: typeof PART = { ...PART, cancelled: (job) => isCancelled(job) && requestStatus(job) !== "rejected" };

export function pagePath(path: string, { limit, before, show }: PageOptions): string {
  const params = new URLSearchParams({ limit: String(limit) });
  if (show) params.set("show", show);
  if (before) params.set("before", before);
  return `${path}?${params.toString()}`;
}

/** Reads one page. A server from before this change sends the whole list, which is then the only page. */
export function readPage<Booking extends MyRequest>(data: unknown, { show, before }: Pick<PageOptions, "show" | "before"> = {}, parts = PART): BookingPage<Booking> {
  if (Array.isArray(data)) {
    const all = data as Booking[];
    const counts = { all: all.length, past: all.filter(parts.past).length, done: all.filter(parts.done).length, cancelled: all.filter(parts.cancelled).length };
    return { items: before ? [] : show ? all.filter(parts[show]) : all, next: null, counts };
  }
  const page = (data && typeof data === "object" ? data : {}) as Partial<BookingPage<Booking>>;
  return { items: Array.isArray(page.items) ? page.items : [], next: page.next || null, counts: page.counts ?? null };
}

async function fetchPage<Booking extends MyRequest>(path: string, options: PageOptions, init: RequestInit & { technician?: boolean }) {
  const response = await apiFetch(pagePath(path, options), init);
  if (!response.ok) throw new Error(`Requests failed (${response.status})`);
  return readPage<Booking>(await response.json(), options, init.technician ? JOB_PART : PART);
}

/** The signed-in customer's requests. */
export const fetchRequestPage = (options: PageOptions, signal?: AbortSignal) =>
  fetchPage<MyRequest>("/api/service-requests", options, { signal });

/** The signed-in technician's jobs. */
export const fetchJobPage = <Job extends MyRequest>(options: PageOptions, signal?: AbortSignal) =>
  fetchPage<Job>("/api/technicians/jobs/history", options, { signal, technician: true });

/** Every request the customer made since `since`, for the chart of the last months. */
export async function fetchRequestsSince(since: Date, signal?: AbortSignal): Promise<MyRequest[]> {
  const pages: BookingPage[] = [];
  let before: string | null = null;
  do {
    const page: BookingPage = await fetchRequestPage({ limit: 100, before }, signal);
    pages.push(page);
    // Newest first, so the last one of the page tells whether older pages can still matter.
    const last = page.items.find((request) => requestId(request) === page.next);
    before = last && requestTime(last) >= since.getTime() ? page.next : null;
  } while (before);
  return joinPages(pages).filter((request) => requestTime(request) >= since.getTime());
}

/** Every booking on the loaded pages once, newest first. */
export function joinPages<Booking extends MyRequest>(pages: BookingPage<Booking>[] = []): Booking[] {
  const seen = new Map<string, Booking>();
  for (const page of pages) for (const booking of page.items) if (!seen.has(requestId(booking))) seen.set(requestId(booking), booking);
  return newestFirst([...seen.values()]) as Booking[];
}
