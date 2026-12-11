import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";

import Marketplace from "./Marketplace";

// Checklist #30: the parts store comes later. Both store addresses show a plain coming-soon
// page (they used to show loading placeholders forever), and the links to it say so.

const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/marketplace" element={<Marketplace />} />
      <Route path="/marketplace/product/:id" element={<Marketplace />} />
    </Routes>
  </MemoryRouter>,
);

describe("Marketplace (coming soon)", () => {
  it.each(["/marketplace", "/marketplace/product/brake-pads-42"])("%s says the store is coming soon, with no loading placeholders", (path) => {
    const { container } = renderAt(path);
    expect(screen.getByRole("heading", { name: "Auto parts store" })).toBeInTheDocument();
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /get roadside help/i })).toHaveAttribute("href", "/services");
    expect(container.querySelector(".animate-pulse")).toBeNull();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("both store addresses use this page, and the links to it say coming soon", () => {
    const source = (path: string) => readFileSync(`src/${path}`, "utf8"); // vitest runs from the project root
    const app = source("App.tsx");
    expect(app).toContain('<Route path="marketplace" element={<Marketplace />} />');
    expect(app).toContain('<Route path="marketplace/product/:id" element={<Marketplace />} />');
    expect(app).not.toMatch(/ProductDetail/);
    expect(source("components/Footer.tsx")).toContain('{ label: "Parts store (coming soon)", to: "/marketplace" }');
    expect(source("components/Hero.tsx")).toMatch(/OEM & Aftermarket Parts · Coming soon/);
  });
});
