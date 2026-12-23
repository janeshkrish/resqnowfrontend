import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusyLabel, LoadingLine } from "./LoadingLine";
import PageLoading from "./PageLoading";
import { shapeForPath } from "./pageShape";

// Each test begins long after the one before it, so that none carries on another's wait.
let day = Date.now();
beforeEach(() => { day += 86_400_000; vi.useFakeTimers({ now: day, toFake: ["Date"] }); });
afterEach(() => vi.useRealTimers());

describe("BusyLabel", () => {
  it("keeps the words and the accessible name while it works", () => {
    const view = render(<button type="button"><BusyLabel busy={false}>Pay ₹499</BusyLabel></button>);
    expect(screen.getByRole("button", { name: "Pay ₹499" })).toBeInTheDocument();
    expect(view.container.querySelector(".rq-line")).toBeNull();
    view.rerender(<button type="button"><BusyLabel busy>Pay ₹499</BusyLabel></button>);
    expect(screen.getByRole("button", { name: "Pay ₹499" })).toBeInTheDocument();
    expect(view.container.querySelector(".rq-line")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("LoadingLine", () => {
  it("sits where an icon would when it is inline", () => {
    expect(render(<LoadingLine inline className="!w-4" />).container.firstChild).toHaveClass("rq-line", "is-inline", "!w-4");
  });
});

describe("shapeForPath", () => {
  it.each([
    ["/request-service-tracking/5502", "tracking"],
    ["/payment/5502", "tracking"],
    ["/service-summary/5502", "tracking"],
    ["/my-requests", "list"],
    ["/notifications", "list"],
    ["/my-requests-old", "plain"],
    ["/request-service-tracking", "plain"],
    ["/technician/dashboard", "plain"],
    ["/", "plain"],
  ])("%s opens as %s", (path, shape) => expect(shapeForPath(path)).toBe(shape));
});

describe("PageLoading", () => {
  it("says so only when it is late, and stops counting once the page has opened", () => {
    vi.useFakeTimers();
    const view = render(<PageLoading shape="list" label="Loading your requests" />);
    expect(screen.getByRole("status", { name: "Loading your requests" })).toHaveAttribute("aria-busy", "true");
    act(() => vi.advanceTimersByTime(7900));
    expect(screen.queryByTestId("page-late")).toBeNull();
    act(() => vi.advanceTimersByTime(200));
    expect(screen.getByTestId("page-late")).toHaveTextContent("Taking longer than usual");
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("counts one wait when one step of opening a page follows another", () => {
    vi.useFakeTimers();
    const code = render(<PageLoading shape="list" />);
    act(() => vi.advanceTimersByTime(5000));
    code.unmount();
    const data = render(<PageLoading shape="list" />);
    expect(screen.getByRole("status").style.getPropertyValue("--waited")).toBe("5000ms");
    act(() => vi.advanceTimersByTime(3100));
    expect(screen.getByTestId("page-late")).toBeInTheDocument();
    data.unmount();
    // A wait that comes later is a new one.
    act(() => vi.advanceTimersByTime(2000));
    render(<PageLoading shape="list" />);
    expect(screen.getByRole("status").style.getPropertyValue("--waited")).toBe("0ms");
    expect(screen.queryByTestId("page-late")).toBeNull();
  });

  it("offers the call first in words when the phone has no internet", () => {
    vi.useFakeTimers();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<PageLoading shape="plain" />);
    act(() => vi.advanceTimersByTime(8100));
    expect(screen.getByRole("heading", { name: "No internet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Call ResQNow" })).toHaveAttribute("href", "tel:+919566510080");
    act(() => {
      online.mockReturnValue(true);
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.getByRole("heading", { name: "Taking longer than usual" })).toBeInTheDocument();
    online.mockRestore();
  });
});
