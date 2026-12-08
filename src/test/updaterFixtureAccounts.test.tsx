import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { FixtureAccounts, useAuth, useFixtureAccounts, useTechnicianAuth } from "../../e2e-integration/updater-native/boundaries";

// The Android upgrade test's stand-in sign-in must behave like the real one: the same account object on every
// redraw. A new object each time made the app re-ask "is a request open?" on every redraw, so the emulator
// test's Update now went grey when the real app's would not.
const wrapper = ({ children }: { children: ReactNode }) => <FixtureAccounts>{children}</FixtureAccounts>;

describe("updater test sign-in", () => {
  it("returns the same customer and technician on every redraw", () => {
    const view = renderHook(() => ({ auth: useAuth(), tech: useTechnicianAuth(), accounts: useFixtureAccounts() }), { wrapper });
    const customer = view.result.current.auth.user;
    expect(customer).toEqual({ id: "synthetic-customer" });
    view.rerender();
    expect(view.result.current.auth.user).toBe(customer);

    act(() => view.result.current.accounts.setRole("technician"));
    const technician = view.result.current.tech.technician;
    expect(view.result.current.auth.user).toBeNull();
    view.rerender();
    expect(view.result.current.tech.technician).toBe(technician);

    act(() => view.result.current.accounts.setRole("customer"));
    expect(view.result.current.auth.user).toBe(customer);
  });
});
