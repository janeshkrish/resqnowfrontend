import { useContext } from "react";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate, type NavigateFunction } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThozhanVisitContext } from "@/hooks/useThozhanVisit";
import ThozhanVisits from "./ThozhanVisits";

let go: NavigateFunction;
let homeDraws = 0;
function Home() { homeDraws++; return <p>Home screen</p>; }
function Outside() { go = useNavigate(); return null; }
function Thozhan() {
  const { from, leaving } = useContext(ThozhanVisitContext);
  return <p data-testid="thozhan">{from ? `from ${from.join()}` : "opened"}{leaving ? " leaving" : ""}</p>;
}
const open = (at: string, state?: unknown) => render(
  <MemoryRouter initialEntries={[{ pathname: at, state }]}>
    <Outside />
    <ThozhanVisits thozhan={<Thozhan />}>
      <Routes><Route path="/" element={<Home />} /><Route path="/fuel" element={<p>Fuel form</p>} /><Route path="/thozhan" element={null} /></Routes>
    </ThozhanVisits>
  </MemoryRouter>,
);
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const called = () => act(async () => { go("/thozhan?wake=1", { state: { wokeFrom: [70, 615] } }); });
const home = () => screen.queryByText("Home screen");
const thozhan = () => screen.queryByTestId("thozhan");
const reduceMotion = (on: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({ matches: on && query.includes("reduce"), addEventListener() {}, removeEventListener() {} }));

describe("Thozhan opens over the page the customer is on", () => {
  beforeEach(() => { vi.useFakeTimers(); homeDraws = 0; reduceMotion(false); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("called by name: he is there at once, and the page stays underneath, untouched, until he has opened", async () => {
    open("/");
    await later(1000);
    const draws = homeDraws;
    await called();
    expect(thozhan()).toHaveTextContent("from 70,615");
    expect(home()).toBeInTheDocument();
    expect(homeDraws).toBe(draws);
    await later(1800);
    expect(home()).toBeInTheDocument();
    await later(200);
    expect(home()).toBeNull();
    expect(thozhan()).toHaveTextContent("from 70,615");
  });

  it("opened by a tap, or by loading its own address again: straight to Thozhan", async () => {
    const { unmount } = open("/");
    await act(async () => { go("/thozhan"); });
    expect(home()).toBeNull();
    expect(thozhan()).toHaveTextContent("opened");
    unmount();
    open("/thozhan", { wokeFrom: [70, 615] });
    expect(thozhan()).toHaveTextContent("opened");
  });

  it("fades off the next page, which is there at once", async () => {
    open("/");
    await called();
    await later(2000);
    await act(async () => { go("/fuel"); });
    expect(screen.getByText("Fuel form")).toBeInTheDocument();
    expect(thozhan()).toHaveTextContent("leaving");
    await later(400);
    expect(thozhan()).toBeNull();
    await act(async () => { go("/"); });
    expect(thozhan()).toBeNull();
  });

  it("closed before he has opened, and called again while he fades", async () => {
    open("/");
    await called();
    await later(500);
    await act(async () => { go(-1); });
    expect(home()).toBeInTheDocument();
    expect(thozhan()).toHaveTextContent("leaving");
    await called();
    expect(thozhan()).toHaveTextContent("from 70,615");
    expect(thozhan()).not.toHaveTextContent("leaving");
    expect(home()).toBeInTheDocument();
    await later(2000);
    expect(home()).toBeNull();
    expect(thozhan()).toHaveTextContent("from 70,615");
  });

  it("with Reduce Motion, nothing is held and nothing fades", async () => {
    reduceMotion(true);
    open("/");
    await called();
    expect(home()).toBeNull();
    expect(thozhan()).toHaveTextContent("opened");
    await act(async () => { go("/fuel"); });
    expect(thozhan()).toBeNull();
  });
});
