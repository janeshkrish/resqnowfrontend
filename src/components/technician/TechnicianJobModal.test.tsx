import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { readJobDetails } from "@/lib/technicianJobDetails";
import { toJobRequest } from "@/lib/technicianJobOffer";
import { TechnicianJobModal, type JobRequest } from "./TechnicianJobModal";

// A socket offer as resqnowbackend/services/dispatchQueueService.js sends it.
const offer = {
  requestId: "6101",
  customerName: "Asha",
  serviceType: "flat-tyre",
  vehicleType: "car",
  location: { lat: 11.0168, lng: 76.9558, address: "21, Race Course Road, Coimbatore" },
  address: "21, Race Course Road, Coimbatore",
  distance: "2.4 km",
  eta: "8 mins",
  technicianEstimatedEarning: 350,
  vehicleLine: "Honda City · Sedan",
  problem: ["Tubeless", "Front left"],
  landmark: "Opposite the petrol bunk",
  customerNote: "Jack is in the boot",
};

const job = (extra: Record<string, unknown> = {}) => toJobRequest({ ...offer, ...extra }) as JobRequest;

function show(request: JobRequest, props: Partial<React.ComponentProps<typeof TechnicianJobModal>> = {}) {
  const onAccept = vi.fn();
  const onReject = vi.fn();
  const onDismissUnavailable = vi.fn();
  render(
    <TechnicianJobModal job={request} isOpen onAccept={onAccept} onReject={onReject} onDismissUnavailable={onDismissUnavailable} {...props} />,
  );
  return { onAccept, onReject, onDismissUnavailable, card: screen.getByRole("dialog") };
}

afterEach(() => vi.useRealTimers());

describe("the new-request card", () => {
  it('does not reject an acceptance whose result is still being checked', () => {
    vi.useFakeTimers();
    const { onReject } = show(job(), { isProcessing: true });
    act(() => vi.advanceTimersByTime(31_000));
    expect(onReject).not.toHaveBeenCalled();
  });
  it("shows the earnings, distance, time, address, landmark and vehicle from the offer", () => {
    const { card } = show(job());
    expect(within(card).getByRole("heading", { name: "flat tyre" })).toBeInTheDocument();
    expect(card).toHaveTextContent("Honda City · Sedan");
    expect(within(card).getByText("You earn").nextSibling).toHaveTextContent("₹350");
    expect(within(card).getByText("Distance").nextSibling).toHaveTextContent("2.4 km");
    expect(within(card).getByText("Reach in").nextSibling).toHaveTextContent("8 min");
    const location = within(card).getByTestId("job-location");
    expect(location).toHaveTextContent("Customer location");
    expect(location).toHaveTextContent("21, Race Course Road, Coimbatore");
    expect(location).toHaveTextContent("Opposite the petrol bunk");
    expect(within(card).getByRole("list", { name: "Customer says" })).toHaveTextContent("TubelessFront left");
    expect(card).toHaveTextContent("“Jack is in the boot”");
  });

  it("shows a dash, never a guess, when dispatch sent no time or distance", () => {
    const { card } = show(job({ eta: "", distance: "Nearby", locationDistance: "Nearby" }));
    expect(within(card).getByText("Reach in").nextSibling).toHaveTextContent("—");
    expect(within(card).getByText("Distance").nextSibling).toHaveTextContent("—");
  });

  it("keeps the way to the pickup apart from the tow to the drop point", () => {
    const { card } = show(job({
      isTowing: true, serviceType: "car-towing", towTruckType: "flatbed", towTruckLabel: "Flatbed",
      dropLocation: { lat: 11.02, lng: 76.96, address: "Ganapathy workshop, Sathy Road" },
      routeDistanceKm: 4.2, estimatedDuration: 14,
    }));
    expect(card).toHaveTextContent("New request · Flatbed needed");
    expect(within(card).getByText("Distance").nextSibling).toHaveTextContent("2.4 km");
    const location = within(card).getByTestId("job-location");
    expect(location).toHaveTextContent("Pickup location");
    expect(location).toHaveTextContent("Drop · 4.2 km · 14 min");
    expect(location).toHaveTextContent("Ganapathy workshop, Sathy Road");
  });

  it("flags an urgent request", () => {
    const urgent = job({ answers: [{ id: "inside", value: "yes", label: "Someone inside" }], problem: ["Someone inside"] });
    expect(readJobDetails({ ...offer, answers: [{ id: "inside", value: "yes", label: "Someone inside" }] })?.urgent).toBe(true);
    const { card } = show(urgent);
    expect(within(card).getByRole("alert")).toHaveTextContent("Urgent · Someone is stuck inside the vehicle");
  });

  it("accepts from the slide and rejects from the button", () => {
    const { onAccept, onReject, card } = show(job());
    fireEvent.keyDown(within(card).getByRole("button", { name: "Slide to accept" }), { key: "Enter" });
    expect(onAccept).toHaveBeenCalledWith("6101");
    fireEvent.click(within(card).getByRole("button", { name: "Reject" }));
    expect(onReject).toHaveBeenCalledWith("6101");
  });

  it("sends the priced offer identity when accepting", () => {
    const { onAccept, card } = show(job({ offerId: 81 }));
    fireEvent.keyDown(within(card).getByRole("button", { name: "Slide to accept" }), { key: "Enter" });
    expect(onAccept).toHaveBeenCalledWith("6101", "81");
  });

  it("restarts the countdown when a replacement priced offer is shown for the same job", () => {
    vi.useFakeTimers();
    const onAccept = vi.fn();
    const onReject = vi.fn();
    const view = render(<TechnicianJobModal job={job({ offerId: 81 })} isOpen onAccept={onAccept} onReject={onReject} />);
    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.getByRole("timer")).toHaveTextContent("20 sec");
    view.rerender(<TechnicianJobModal job={job({ offerId: 82, technicianEstimatedEarning: 400 })} isOpen onAccept={onAccept} onReject={onReject} />);
    expect(screen.getByRole("timer")).toHaveTextContent("30 sec");
    expect(screen.getByText("You earn").nextSibling).toHaveTextContent("₹400");
  });

  it("counts down 30 seconds and then lets the request go", () => {
    vi.useFakeTimers();
    const { onReject, card } = show(job());
    expect(within(card).getByRole("timer")).toHaveTextContent("30 sec");
    act(() => { vi.advanceTimersByTime(8000); });
    expect(within(card).getByRole("timer")).toHaveTextContent("22 sec");
    act(() => { vi.advanceTimersByTime(22000); });
    expect(onReject).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenCalledWith("6101");
  });

  it("counts down the time the server gave the offer, and ends just before the server does", () => {
    vi.useFakeTimers();
    const { onAccept, card } = show(job({ offerId: 81, expiresIn: 25 }));
    expect(within(card).getByRole("timer")).toHaveTextContent("24 sec");
    act(() => { vi.advanceTimersByTime(23_000); });
    expect(within(card).getByRole("timer")).toHaveTextContent("1 sec");
    fireEvent.keyDown(within(card).getByRole("button", { name: "Slide to accept" }), { key: "Enter" });
    expect(onAccept).toHaveBeenCalledWith("6101", "81");
  });

  it("time running out closes the card without turning the job down", () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();
    const { onReject } = show(job({ expiresIn: 25 }), { onExpire });
    act(() => { vi.advanceTimersByTime(24_000); });
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(onExpire).toHaveBeenCalledWith("6101");
    expect(onReject).not.toHaveBeenCalled();
  });

  it("an offer read late shows only what is left, and the clock keeps running while the phone sleeps", () => {
    vi.useFakeTimers();
    const late = job({ expiresIn: 9 });
    const { card } = show(late);
    expect(within(card).getByRole("timer")).toHaveTextContent("8 sec");
    vi.setSystemTime(Date.now() + 5000);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(within(card).getByRole("timer")).toHaveTextContent("2 sec");
  });

  it("a new offer after one that ran out is not turned down at once", () => {
    vi.useFakeTimers();
    const onReject = vi.fn();
    const card = (request: JobRequest, isOpen = true) => <TechnicianJobModal job={request} isOpen={isOpen} onAccept={vi.fn()} onReject={onReject} />;
    const view = render(card(job()));
    act(() => { vi.advanceTimersByTime(30_000); });
    expect(onReject).toHaveBeenCalledTimes(1);
    view.rerender(card(job(), false));
    view.rerender(card(job({ requestId: "6102", offerId: 90 })));
    expect(onReject).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("timer")).toHaveTextContent("30 sec");
  });

  it("says the offer is closed once another technician has taken it", () => {
    const { onDismissUnavailable, onAccept, card } = show(job(), { isUnavailable: true, unavailableMessage: "This job has already been taken by another technician." });
    expect(card).toHaveTextContent("Offer closed");
    expect(card).toHaveTextContent("This job has already been taken by another technician.");
    expect(within(card).queryByRole("button", { name: "Slide to accept" })).not.toBeInTheDocument();
    fireEvent.click(within(card).getByRole("button", { name: "Dismiss" }));
    expect(onDismissUnavailable).toHaveBeenCalledWith("6101");
    expect(onAccept).not.toHaveBeenCalled();
  });
});
