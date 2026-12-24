// How a customer's requests went, with a count for each of the last six months.
import type { BookingCounts } from "@/lib/bookingPages";
import { MONTHS, requestTime, type MyRequest } from "@/lib/myRequests";

export function requestNumbers({ all, done, cancelled }: BookingCounts, requests: MyRequest[], now = new Date()) {
  const months = Array.from({ length: 6 }, (_, index) => {
    const month = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    const count = requests.filter((request) => {
      const made = new Date(requestTime(request));
      return requestTime(request) > 0 && made.getFullYear() === month.getFullYear() && made.getMonth() === month.getMonth();
    }).length;
    return { name: MONTHS[month.getMonth()], count };
  });
  const most = Math.max(1, ...months.map((month) => month.count));
  return { completed: done, cancelled, inProgress: all - done - cancelled, months, most };
}
