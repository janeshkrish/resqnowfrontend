import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";

import Chatbot from "./Chatbot";

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ apiFetch }));
const say = (body: object) => apiFetch.mockResolvedValue({ ok: true, json: async () => body });
const ask = async (words: string) => {
  render(<MemoryRouter><Chatbot /><Routes><Route path="/my-requests" element={<p>my requests page</p>} /><Route path="*" element={null} /></Routes></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Open Chatbot" }));
  fireEvent.change(screen.getByPlaceholderText("Ask for help..."), { target: { value: words } });
  fireEvent.submit(screen.getByPlaceholderText("Ask for help...").closest("form")!);
};
beforeEach(() => apiFetch.mockReset());

// T-22: the chat only said where to cancel. Now it opens the page.
it("opens the page that belongs to the answer, and closes", async () => {
  say({ text: "Open Activity and tap your request.", link: "/my-requests" });
  await ask("cancel my request");
  fireEvent.click(await screen.findByRole("link", { name: "Open my requests" }));
  expect(screen.getByText("my requests page")).toBeInTheDocument();
  expect(screen.queryByPlaceholderText("Ask for help...")).toBeNull();
});

it.each(["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", 7, undefined])("never links to another site: %s", async (link) => {
  say({ text: "Hello there.", link });
  await ask("hello");
  expect(await screen.findByText("Hello there.")).toBeInTheDocument();
  expect(screen.queryByRole("link")).toBeNull();
});
