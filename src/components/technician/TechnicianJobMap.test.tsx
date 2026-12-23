import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import TechnicianJobMap from "./TechnicianJobMap";

const fetchRoute = vi.hoisted(() => vi.fn());
const fitBounds = vi.hoisted(() => vi.fn());
vi.mock("@/lib/geo", async (original) => ({ ...(await original<typeof import("@/lib/geo")>()), fetchRoute }));
vi.mock("react-leaflet", () => {
  const map = { fitBounds, setView: vi.fn() };
  const Box = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return { MapContainer: Box, TileLayer: () => null, Marker: Box, Popup: Box, Polyline: () => <i data-testid="route" />, useMap: () => map };
});

const at = (lat: number) => ({ lat, lng: 76.9558 });
const show = (lat: number) => <TechnicianJobMap techLocation={at(lat)} jobLocation={at(11.05)} destinationLocation={null} showRoute />;
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  fitBounds.mockReset();
  fetchRoute.mockReset().mockResolvedValue({ polyline: [[11.01, 76.95], [11.05, 76.95]] });
});
afterEach(() => vi.useRealTimers());

it("asks for the route once, however often the dashboard draws the map again", async () => {
  const view = render(show(11.0168));
  for (let i = 0; i < 10; i += 1) { view.rerender(show(11.0168)); await wait(5000); }
  expect(fetchRoute).toHaveBeenCalledTimes(1);
  expect(fitBounds).toHaveBeenCalledTimes(1);
  expect(view.getByTestId("route")).toBeTruthy();
});

it("asks again after the technician has covered some ground, not at every step", async () => {
  const view = render(show(11.0168));
  await wait(5000);
  view.rerender(show(11.0170)); // about 20 m
  await wait(15_000);
  expect(fetchRoute).toHaveBeenCalledTimes(1);
  view.rerender(show(11.0190)); // about 240 m
  await wait(0);
  expect(fetchRoute).toHaveBeenCalledTimes(2);
});

it("a failed route is tried again later, not in a loop", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  fetchRoute.mockRejectedValue(new Error("Too many route requests"));
  const view = render(show(11.0168));
  for (let i = 0; i < 4; i += 1) { await wait(5000); view.rerender(show(11.0168 + i / 1e6)); }
  expect(fetchRoute.mock.calls.length).toBeLessThanOrEqual(2);
});
