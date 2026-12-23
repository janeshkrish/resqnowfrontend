import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";

import Emergency from "./Emergency";

it("says that nothing has been sent, and offers two numbers to call", () => {
  render(<MemoryRouter><Emergency /></MemoryRouter>);
  expect(screen.getByRole("status")).toHaveTextContent("Your request is not sent yet");
  expect(screen.getByRole("link", { name: "Call ResQNow" })).toHaveAttribute("href", "tel:+919566510080");
  expect(screen.getByRole("link", { name: /call 112/ })).toHaveAttribute("href", "tel:112");
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(document.body.textContent).not.toMatch(/will contact you|processing|%/i);
});
