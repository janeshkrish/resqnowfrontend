import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import TechMessages from "./TechMessages";

// T-20: a message stayed "new" for ever, however often it was read.

const at = "2026-12-24T06:00:00.000Z";
const news = { id: "m1", type: "info", title: "Office closed on Friday", message: "Payouts go out on Monday.", is_read: false, created_at: at };
const old = { id: "m0", type: "info", title: "Welcome", message: "", is_read: true, created_at: at };
const offer = { id: "offer-9", type: "job_offer", title: "New job request", message: "Service: Towing", is_read: false, created_at: at, request_id: "r-9" };

it("marks the messages on screen as read once, and keeps them under New until the page is left", () => {
  const onSeen = vi.fn();
  const page = (messages: object[]) => <TechMessages messages={messages as never} onBack={() => {}} onSeen={onSeen} onOpenOffer={() => {}} />;
  const view = render(page([offer, news, old]));
  expect(onSeen.mock.calls).toEqual([[["m1"]]]);
  view.rerender(page([offer, { ...news, is_read: true }, old]));
  expect(onSeen).toHaveBeenCalledTimes(1);
  const text = () => screen.getByTestId("technician-messages").textContent || "";
  expect(text().indexOf("Office closed on Friday")).toBeLessThan(text().indexOf("Welcome"));
  expect(screen.getAllByText("New").length).toBeGreaterThan(0);

  // One that arrives while the page is open is read as well.
  view.rerender(page([{ ...news, id: "m2", title: "Rain tomorrow" }, { ...news, is_read: true }, old]));
  expect(onSeen).toHaveBeenLastCalledWith(["m2"]);
});

it("opens the job card from an offer that is still open", () => {
  const onOpenOffer = vi.fn();
  render(<TechMessages messages={[offer] as never} onBack={() => {}} onSeen={() => {}} onOpenOffer={onOpenOffer} />);
  fireEvent.click(screen.getByRole("button", { name: /New job request/ }));
  expect(onOpenOffer).toHaveBeenCalledWith("r-9");
});
