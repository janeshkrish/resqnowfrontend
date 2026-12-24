import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useRequestEvents } from "@/hooks/useRequestEvents";
import { canRate, isEarlier, isInProgress, requestPath, serviceState } from "@/lib/activity";
import { PAGE_SIZE, fetchRequestPage, joinPages, type Show } from "@/lib/bookingPages";
import { MY_REQUESTS_KEY, newestFirst, requestId, type MyRequest } from "@/lib/myRequests";

const KNOWN_STATES = ["pending", "accepted", "technician_assigned", "on_the_way", "arrived", "in_progress", "job_completed", "cancelled"];

export type Shown = "all" | "done" | "cancelled";
// "All" here means every earlier request; the ones in progress stay on the first page.
const SHOWN: Record<Shown, Show> = { all: "past", done: "past-done", cancelled: "cancelled" };

// How often the list is asked for again. The live connection brings changes at once; this is for when it is down.
const REFRESH_MS = 30_000;
const REFRESH_WAITING_MS = 5_000;

/**
 * The customer's requests and what happens when one is opened. The first page holds everything still open and the
 * latest earlier ones; with `wantsEarlier`, the earlier ones come a page at a time. Shared by the phone page and the
 * desktop page.
 */
export function useMyRequestList({ wantsEarlier, shown }: { wantsEarlier: boolean; shown: Shown }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [rated, setRated] = useState<string[]>([]);

  const listKey = [...MY_REQUESTS_KEY, "pages", user?.id];
  const { live } = useRequestEvents(() => void queryClient.invalidateQueries({ queryKey: listKey }));
  const recent = useQuery({
    queryKey: [...listKey, "recent"],
    queryFn: ({ signal }) => fetchRequestPage({ limit: PAGE_SIZE }, signal),
    enabled: Boolean(user),
    refetchInterval: ({ state }) => (!live && state.data?.items.some(isInProgress) ? REFRESH_WAITING_MS : REFRESH_MS),
  });
  const list = useInfiniteQuery({
    queryKey: [...listKey, "earlier", shown],
    queryFn: ({ pageParam, signal }) => fetchRequestPage({ limit: PAGE_SIZE, show: SHOWN[shown], before: pageParam }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.next,
    enabled: Boolean(user) && wantsEarlier,
    staleTime: REFRESH_MS,
  });

  // A rating just sent shows at once, before the list is read again.
  const withRating = (request: MyRequest): MyRequest => (rated.includes(requestId(request)) ? { ...request, has_review: true } : request);
  const requests = (recent.data?.items ?? []).map(withRating);
  const active = newestFirst(requests.filter(isInProgress));
  const earlier = newestFirst(requests.filter(isEarlier));
  const past = Math.max(earlier.length, recent.data?.counts?.past ?? 0);
  const cancelled = recent.data?.counts?.cancelled ?? 0;

  const open = (request: MyRequest) => {
    if (!requestId(request).trim()) {
      toast.error("Unable to open this service right now.");
      return;
    }
    if (!KNOWN_STATES.includes(serviceState(request))) toast.info("Status updated. Opening live tracking.");
    const path = requestPath(request);
    if (!path) {
      toast.error("Invalid service state. Please refresh and try again.");
      return;
    }
    navigate(path);
  };

  return {
    recent, requests, active, earlier, open,
    toRate: earlier.filter(canRate).slice(0, 3),
    isConnected: recent.failureCount === 0 && !recent.isError,
    /** How many earlier requests there are, by what is shown. */
    earlierCounts: { all: past, done: past - cancelled, cancelled } satisfies Record<Shown, number>,
    /** The earlier requests, a page at a time. */
    list, picked: joinPages(list.data?.pages).map(withRating),
    markRated: (id: string) => setRated((ids) => [...ids, id]),
  };
}
