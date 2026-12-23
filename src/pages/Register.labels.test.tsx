import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, test, vi } from "vitest";
import Register from "./Register";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null, isAuthenticated: false, sendOtp: vi.fn(), register: vi.fn() }) }));

test("a screen reader hears the name of every sign-up field", () => {
  render(<MemoryRouter><Register /></MemoryRouter>);
  for (const name of ["Full name", "Email address", "Password", "Confirm password"]) {
    expect(screen.getByLabelText(name).tagName, name).toBe("INPUT");
  }
});
