import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { TECH_TEXT } from "@/lib/technicianText";
import JobReasonSheet from "./JobReasonSheet";

afterEach(() => localStorage.clear());

it("shows why the arrival was not saved, and sends the picked reason", () => {
  const onSend = vi.fn();
  render(<JobReasonSheet ask={{ kind: "too-far", status: "arrived", note: "You are about 3 km from the vehicle." }} busy={false} onClose={() => {}} onSend={onSend} />);
  expect(screen.getByText("You are about 3 km from the vehicle.")).toBeInTheDocument();
  const send = screen.getByRole("button", { name: TECH_TEXT.en["why.markAnyway"] });
  expect(send).toBeDisabled();
  fireEvent.click(screen.getByRole("radio", { name: TECH_TEXT.en["why.pin"] }));
  fireEvent.click(send);
  expect(onSend).toHaveBeenCalledWith(TECH_TEXT.en["why.pin"]);
});

it("takes the technician's own words, and starts empty the next time", () => {
  const onSend = vi.fn();
  const page = (ask: { kind: "hand-over" } | null) => <JobReasonSheet ask={ask} busy={false} onClose={() => {}} onSend={onSend} />;
  const view = render(page({ kind: "hand-over" }));
  fireEvent.click(screen.getByRole("radio", { name: TECH_TEXT.en["why.other"] }));
  const send = () => screen.getByRole("button", { name: TECH_TEXT.en["why.handOver"] });
  expect(send()).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "  The road is flooded " } });
  fireEvent.click(send());
  expect(onSend).toHaveBeenCalledWith("The road is flooded");
  view.rerender(page(null));
  view.rerender(page({ kind: "hand-over" }));
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(send()).toBeDisabled();
});
