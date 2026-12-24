import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/contexts/AuthContext";
import { fetchRequestPage, fetchRequestsSince, type BookingCounts } from "@/lib/bookingPages";
import { MY_REQUESTS_KEY } from "@/lib/myRequests";
import { requestNumbers } from "@/lib/requestNumbers";

const NO_REQUESTS: BookingCounts = { all: 0, past: 0, done: 0, cancelled: 0 };

/**
 * How many requests the customer has made and how they went. The counts come with any page; the requests themselves
 * are only read for the six-month `chart`. Shared by the phone page and the desktop page.
 */
export function useRequestNumbers({ chart }: { chart: boolean }) {
  const { user } = useAuth();
  const counts = useQuery({
    queryKey: [...MY_REQUESTS_KEY, "counts", user?.id],
    queryFn: async ({ signal }) => (await fetchRequestPage({ limit: 1 }, signal)).counts ?? NO_REQUESTS,
    enabled: Boolean(user?.id),
    staleTime: 60_000,
  });
  const sixMonths = useQuery({
    queryKey: [...MY_REQUESTS_KEY, "six-months", user?.id],
    queryFn: ({ signal }) => fetchRequestsSince(new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1), signal),
    enabled: Boolean(user?.id) && chart,
    staleTime: 60_000,
  });
  return { isPending: counts.isPending, made: counts.data?.all, numbers: requestNumbers(counts.data ?? NO_REQUESTS, sixMonths.data ?? []) };
}
