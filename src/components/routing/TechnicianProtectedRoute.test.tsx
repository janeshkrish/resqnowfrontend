import { act, render, screen } from "@testing-library/react";
import { lazy, Suspense, useState } from "react";
import { BrowserRouter, Route, Routes, useNavigate } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import TechnicianProtectedRoute from "./TechnicianProtectedRoute";

const auth = vi.hoisted(() => ({ signedIn: true }));
vi.mock("@/contexts/TechnicianAuthContext", () => ({
  useTechnicianAuth: () => ({ technician: null, isAuthenticated: auth.signedIn, isLoading: false }),
}));

let homeArrives: () => void = () => {};
const Home = lazy(() => new Promise<{ default: () => JSX.Element }>((resolve) => {
  homeArrives = () => resolve({ default: () => <h1>Home</h1> });
}));

function Me() {
  const navigate = useNavigate();
  const [, again] = useState(0);
  return (
    <>
      <button type="button" onClick={() => navigate("/")}>Log out</button>
      <button type="button" onClick={() => again((n) => n + 1)}>Again</button>
    </>
  );
}

const app = () => (
  <BrowserRouter>
    <Suspense fallback={<p>Opening</p>}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/technician/login" element={<h1>Log in</h1>} />
        <Route path="/technician/profile" element={<TechnicianProtectedRoute><Me /></TechnicianProtectedRoute>} />
      </Routes>
    </Suspense>
  </BrowserRouter>
);

afterEach(() => { auth.signedIn = true; window.history.replaceState(null, "", "/"); });

it("logging out goes home, also when the home page's code still has to come", async () => {
  window.history.replaceState(null, "", "/technician/profile");
  const view = render(app());
  await act(async () => { screen.getByRole("button", { name: "Log out" }).click(); });
  // The home page is on its way; now the login ends and the old page is drawn once more.
  auth.signedIn = false;
  await act(async () => { view.rerender(app()); });
  expect(window.location.pathname).toBe("/");
  await act(async () => { homeArrives(); });
  expect(await screen.findByRole("heading", { name: "Home" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/");
});

it("a page that needs a login still sends a visitor to the login page", async () => {
  auth.signedIn = false;
  window.history.replaceState(null, "", "/technician/profile");
  render(app());
  expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
  expect(sessionStorage.getItem("technicianReturnUrl")).toBe("/technician/profile");
});
