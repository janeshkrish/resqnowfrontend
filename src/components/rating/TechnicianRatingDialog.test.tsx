import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import TechnicianRatingDialog from "./TechnicianRatingDialog";

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ apiFetch }));

describe("rating a technician", () => {
  it("sends the rating when the request and technician have UUIDs", async () => {
    apiFetch.mockResolvedValue({ ok: true, json: async () => ({}) });
    const requestId = "0896f096-49af-598c-9c58-336d51b12a81";
    const technicianId = "3c41ab52-1f0e-4b7a-8d21-5a6b7c8d9e0f";
    const onSuccess = vi.fn();
    render(<TechnicianRatingDialog isOpen onOpenChange={vi.fn()} requestId={requestId} technicianId={technicianId}
      technicianName="Arun" initialRating={4} onSuccess={onSuccess} />);
    fireEvent.click(screen.getByRole("button", { name: /send/i }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(JSON.parse(apiFetch.mock.calls[0][1].body)).toEqual({ technician_id: technicianId, rating: 4, comment: "", request_id: requestId });
  });
});
