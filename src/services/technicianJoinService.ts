import { apiUrl } from "@/lib/api";
import { isIndianMobile } from "@/lib/phoneLogin";

// Technician sign-up, first step: a name, a number, the services and where they work. The office sees it in
// Applications and calls. The server's rules are in resqnowbackend/services/technicianJoinRequests.js.

export type JoinDetails = {
  name: string;
  /** Ten digits, without +91. */
  phone: string;
  services: string[];
  area: string;
  point: { lat: number; lng: number } | null;
};
export type JoinField = "name" | "phone" | "services" | "area";
export type JoinProblem = "wait" | "offline" | "failed";

/** What is still missing, in the order the page shows it. */
export function missingDetails(details: JoinDetails): JoinField[] {
  return ([
    ["name", details.name.trim() !== ""],
    ["phone", isIndianMobile(details.phone)],
    ["services", details.services.length > 0],
    ["area", details.area.trim() !== "" || details.point !== null],
  ] as [JoinField, boolean][]).filter(([, given]) => !given).map(([field]) => field);
}

const fail = (problem: JoinProblem) => Object.assign(new Error(problem), { problem });
export const joinProblem = (error: unknown): JoinProblem => (error as { problem?: JoinProblem } | null)?.problem ?? "failed";

export async function askToJoin(details: JoinDetails, options: { language: string; signal?: AbortSignal }) {
  let res: Response;
  try {
    res = await fetch(apiUrl("/api/technicians/join"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: details.name.trim(),
        phone: details.phone,
        services: details.services,
        area: details.area.trim(),
        lat: details.point?.lat ?? null,
        lng: details.point?.lng ?? null,
        language: options.language,
      }),
      signal: options.signal,
    });
  } catch {
    throw fail("offline");
  }
  if (!res.ok) throw fail(res.status === 429 ? "wait" : "failed");
}
