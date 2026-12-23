import { apiFetch } from "@/lib/api";
import { recordId } from "@/lib/recordId";

/** Saves the customer's rating of a finished booking. Throws with a message a person can read. */
export async function sendReview({ technicianId, requestId, rating, comment }: { technicianId: unknown; requestId: unknown; rating: number; comment: string }): Promise<string> {
  const technician = recordId(technicianId);
  const request = recordId(requestId);
  if (technician === null || request === null) throw new Error("This booking can't be rated.");
  const res = await apiFetch("/api/users/reviews", {
    method: "POST",
    body: JSON.stringify({ technician_id: technician, rating, comment, request_id: request }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || body?.message || "Your rating was not sent. Please try again.");
  return body?.message || "Thank you for your feedback!";
}
