import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, test, vi } from "vitest";
import { RequestUnavailable } from "./RequestUnavailable";

test("a wrong tracking link says so and leads home", () => {
  render(<MemoryRouter><RequestUnavailable reason="not_found" onRetry={vi.fn()} /></MemoryRouter>);
  expect(screen.getByRole("heading", { name: "Request not found" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Go to home" })).toHaveAttribute("href", "/");
  expect(screen.getByRole("link", { name: "My requests" })).toHaveAttribute("href", "/my-requests");
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
});

test("when the server gives no answer the customer can try again", () => {
  const onRetry = vi.fn();
  render(<MemoryRouter><RequestUnavailable reason="failed" onRetry={onRetry} /></MemoryRouter>);
  expect(screen.getByRole("alert")).toHaveTextContent("We could not open this request");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});
