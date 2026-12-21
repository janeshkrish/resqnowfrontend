import { afterEach, describe, expect, it, vi } from "vitest";
import { askToJoin, joinProblem, missingDetails, type JoinDetails } from "./technicianJoinService";

const FULL: JoinDetails = { name: " Senthil ", phone: "9876543210", services: ["towing"], area: " Annur ", point: null };
afterEach(() => vi.unstubAllGlobals());

describe("technician join request", () => {
  it("says what is missing, in the page's order", () => {
    expect(missingDetails({ name: " ", phone: "12345", services: [], area: "", point: null })).toEqual(["name", "phone", "services", "area"]);
    expect(missingDetails(FULL)).toEqual([]);
    expect(missingDetails({ ...FULL, area: "", point: { lat: 11, lng: 77 } })).toEqual([]);
  });

  it("sends only the four details and the language", async () => {
    const send = vi.fn(async () => new Response("{}", { status: 202 }));
    vi.stubGlobal("fetch", send);
    await askToJoin(FULL, { language: "ta" });
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/api\/technicians\/join$/);
    expect(JSON.parse(String(init.body))).toEqual({ name: "Senthil", phone: "9876543210", services: ["towing"], area: "Annur", lat: null, lng: null, language: "ta" });
  });

  it("knows why it could not be sent", async () => {
    const reason = async (answer: () => Promise<Response>) => { vi.stubGlobal("fetch", answer); return joinProblem(await askToJoin(FULL, { language: "en" }).catch((error) => error)); };
    expect(await reason(async () => { throw new TypeError("Failed to fetch"); })).toBe("offline");
    expect(await reason(async () => new Response("{}", { status: 429 }))).toBe("wait");
    expect(await reason(async () => new Response("{}", { status: 503 }))).toBe("failed");
  });
});
