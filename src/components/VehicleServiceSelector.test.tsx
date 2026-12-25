import DynamicPricingStep from "./technician/DynamicPricingStep";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api";

const env = vi.hoisted(() => ({ mobile: true, token: "token" as string | null }));

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => env.mobile }));
vi.mock("@/lib/api", () => ({
  getUserToken: () => env.token,
  apiUrl: (url: string) => url,
  apiFetch: vi.fn(async () => ({ ok: true, json: async () => signupPricingProps })),
}));
vi.mock("@/lib/mapProvider/PlatformLegacyMap", () => ({
  PlatformLegacyMap: () => null,
  useLegacyMapCamera: () => undefined,
}));

import VehicleServiceSelector from "./VehicleServiceSelector";
import TechnicianSignupWizard from "./technician/TechnicianSignupWizard";
import AdminAddTechnicianWizard from "./admin/AdminAddTechnicianWizard";

const LocationProbe = () => {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
};

const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/request-service/:serviceId" element={<VehicleServiceSelector />} />
      <Route path="*" element={<LocationProbe />} />
    </Routes>
  </MemoryRouter>,
);

const card = (name: RegExp) => screen.getByRole("button", { name });

describe("VehicleServiceSelector", () => {
  beforeEach(() => {
    env.mobile = true;
    env.token = "token";
    sessionStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the service and the four vehicle types with their studio images", () => {
    renderAt("/request-service/towing");

    expect(screen.getByText("Towing Services")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /which vehicle\s*needs help\?/i })).toBeInTheDocument();
    expect(screen.getByText("Then 3 quick steps")).toBeInTheDocument();

    const expected: Array<[RegExp, string]> = [
      [/^car:/i, "/images/vehicles/car.webp"],
      [/^bike:/i, "/images/vehicles/bike.webp"],
      [/^commercial vehicle:/i, "/images/vehicles/truck.webp"],
      [/^electric vehicle:/i, "/images/vehicles/ev.webp"],
    ];
    for (const [name, src] of expected) {
      const button = card(name);
      expect(button).toHaveAttribute("aria-pressed", "false");
      expect(button.querySelector("img")).toHaveAttribute("src", src);
    }
  });

  it("on mobile, marks the tapped card selected and then opens that vehicle's form", () => {
    vi.useFakeTimers();
    renderAt("/request-service/towing");

    fireEvent.click(card(/^car:/i));

    expect(card(/^car:/i)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Selected")).toBeInTheDocument();
    expect(screen.queryByTestId("location")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByTestId("location")).toHaveTextContent("/request-service/towing/car");
  });

  it("sends signed-out customers to login and remembers where they were going", () => {
    vi.useFakeTimers();
    env.token = null;
    renderAt("/request-service/battery");

    fireEvent.click(card(/^bike:/i));
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByTestId("location")).toHaveTextContent("/login");
    expect(sessionStorage.getItem("returnUrl")).toBe("/request-service/battery/bike");
  });

  it("keeps a technician picked from the map", () => {
    vi.useFakeTimers();
    window.history.replaceState(null, "", "/request-service/towing?techId=tech-9");
    renderAt("/request-service/towing");

    fireEvent.click(card(/^commercial vehicle:/i));
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByTestId("location")).toHaveTextContent("/request-service/towing/commercial?techId=tech-9");
  });

  it("on desktop, waits for Continue instead of moving on by itself", () => {
    vi.useFakeTimers();
    env.mobile = false;
    renderAt("/request-service/towing");

    const continueButton = screen.getByRole("button", { name: /continue/i });
    expect(continueButton).toBeDisabled();

    fireEvent.click(card(/^electric vehicle:/i));
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(screen.queryByTestId("location")).not.toBeInTheDocument();
    expect(continueButton).toBeEnabled();
    expect(continueButton).toHaveTextContent("Continue with EV");

    fireEvent.click(continueButton);
    expect(screen.getByTestId("location")).toHaveTextContent("/request-service/towing/ev");
  });

  it("goes home from the back button when there is no page to go back to", () => {
    renderAt("/request-service/towing");

    fireEvent.click(screen.getByRole("button", { name: /go back/i }));

    expect(screen.getByTestId("location")).toHaveTextContent(/^\/$/);
  });
});


const signupPricingProps = {
  services: [{ id: 1, service_name: 'Flat Tire Repair', service_slug: 'flat_tire_repair' }],
  categories: [{ id: 1, category_name: 'Bike' }, { id: 2, category_name: 'Car' }],
  subcategories: [],
  pricingFields: [{ id: 1, service_id: 1, field_key: 'visit_charge', field_label: 'Visit charge', required: true }],
  selectedServiceNames: ['Flat Tire Repair'],
  selectedServiceIds: ['flat-tire'],
  selectedVehicleTypes: ['bike'],
  value: [],
  onChange: vi.fn(),
};

describe('signup pricing', () => {
  it('shows only selected vehicles and asks for the subtype before prices', () => {
    render(<DynamicPricingStep {...signupPricingProps} />);
    expect(screen.queryByText('Car')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Visit charge/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Bike$/ }));
    for (const name of ['Economy', 'Sports', 'Bullet', 'Scooter']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Economy' }).querySelector('svg')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Economy' }));
    expect(signupPricingProps.onChange).toHaveBeenCalledWith(expect.arrayContaining([
      expect.objectContaining({ service_id: 1, vehicle_category_id: 1,
        pricing_json: expect.objectContaining({ vehicle_subtype: 'commuter-bike', vehicle_subtype_label: 'Economy' }) }),
    ]));
  });

  it('restores saved subtype prices after leaving and revisiting pricing', () => {
    const value = [{ service_id: 1, vehicle_category_id: 1, pricing_json: {
      vehicle_subtype: 'sports-bike', vehicle_subtype_label: 'Sports', visit_charge: 0,
    } }];
    render(<DynamicPricingStep {...signupPricingProps} value={value} />);
    fireEvent.click(screen.getByRole('button', { name: /^Bike$/ }));
    expect(screen.getByLabelText(/Visit charge/)).toHaveValue(0);
  });

  it('offers bike and detailed car classes under EV without the generic Car choice', () => {
    render(<DynamicPricingStep {...signupPricingProps} categories={[{ id: 4, category_name: 'EV' }]} selectedVehicleTypes={['ev']} />);
    fireEvent.click(screen.getByRole('button', { name: 'EV' }));
    for (const name of ['Economy', 'Sports', 'Bullet', 'Scooter', 'Bike', 'Bus', 'Sedan', 'SUV', 'MPV', 'Hatchback']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Car' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sports' }));
    expect(signupPricingProps.onChange).toHaveBeenCalledWith(expect.arrayContaining([
      expect.objectContaining({ vehicle_category_id: 4, pricing_json: expect.objectContaining({ vehicle_type: 'ev', vehicle_subtype: 'sports-bike' }) }),
    ]));
    fireEvent.click(screen.getByRole('button', { name: 'Sedan' }));
    expect(signupPricingProps.onChange).toHaveBeenCalledWith(expect.arrayContaining([
      expect.objectContaining({ vehicle_category_id: 4, pricing_json: expect.objectContaining({ vehicle_type: 'ev', vehicle_subtype: 'sedan' }) }),
    ]));
  });
});

describe('technician application preview', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    // Finding a button by its name asks for the style of everything on the page. jsdom works that out
    // from its built-in style sheet each time, which was three quarters of these tests' time: about
    // 10 seconds each, past the limit on a busy computer. No app CSS is loaded here, so an element's
    // own style is all there is to read; `hidden` and `aria-hidden` are still respected.
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => (element as HTMLElement).style);
  });
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'geolocation');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  it.each([
    { variant: 'public', locationEntry: 'manual' },
    { variant: 'public', locationEntry: 'GPS autofill' },
    { variant: 'public', locationEntry: 'manual after failed address lookup' },
    { variant: 'admin', locationEntry: 'GPS autofill' },
  ])('$variant registration supports $locationEntry through preview and submission', async ({ variant, locationEntry }) => {
    const scrollSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    vi.mocked(apiFetch).mockClear();
    const point = { latitude: 11.025, longitude: 77.005 };
    const getCurrentPosition = vi.fn((onSuccess: PositionCallback) => onSuccess({ coords: point } as GeolocationPosition));
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    const gpsAddress = '14 Avinashi Road, Coimbatore';
    const manualAddress = '20 Trichy Road, Singanallur, 641005';
    const addressLookupFailed = locationEntry === 'manual after failed address lookup';
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: !addressLookupFailed,
      json: async () => ({
        display_name: gpsAddress,
        address: { suburb: 'Peelamedu', city: 'Coimbatore', county: 'Coimbatore', state: 'Tamil Nadu', postcode: '641001' },
      }),
    })));
    render(<MemoryRouter initialEntries={[variant === 'admin' ? '/admin/technicians/add' : '/technician/signup']}>
      <Routes>
        <Route path="/admin/technicians/add" element={<AdminAddTechnicianWizard />} />
        <Route path="/technician/signup" element={<TechnicianSignupWizard />} />
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>);
    fireEvent.change(screen.getByLabelText(/Your Name/), { target: { value: 'Arun Kumar' } });
    fireEvent.change(screen.getByLabelText(/Shop Name/), { target: { value: 'Arun Auto Care' } });
    fireEvent.change(screen.getByLabelText(/Mobile Number/), { target: { value: '9876543210' } });
    const next = () => fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    if (variant !== 'admin') {
      fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'road-side-9' } });
      fireEvent.change(screen.getByLabelText(/Confirm Password/), { target: { value: 'road-side-9' } });
    }
    const address = screen.getByLabelText(/Full Address/);
    const city = screen.getByLabelText('City/Town');
    const state = screen.getByLabelText(/State/);
    if (locationEntry !== 'GPS autofill') {
      next();
      expect(await screen.findByText('Address required')).toBeInTheDocument();
      fireEvent.change(address, { target: { value: manualAddress } });
      fireEvent.change(city, { target: { value: 'Coimbatore' } });
      fireEvent.change(state, { target: { value: 'Tamil Nadu' } });
    }
    if (locationEntry === 'manual') {
      // Jobs go to the garages near the customer, so the shop needs its place on the map (T-55).
      next();
      expect(await screen.findByText(/Place your shop on the map: use GPS/)).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'What do you work on?' })).not.toBeInTheDocument();
      // A tap on the map does it too, and leaves the typed address alone.
      fireEvent.click(document.querySelector('.leaflet-container')!);
      await waitFor(() => expect(screen.queryByText(/Place your shop on the map: use GPS/)).not.toBeInTheDocument());
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'Detect My Location (GPS)' }));
      if (addressLookupFailed) await screen.findByText(/could not fill in the address/);
      else await screen.findByDisplayValue(gpsAddress);
    }
    const expectedAddress = locationEntry === 'GPS autofill' ? gpsAddress : manualAddress;
    expect(address).toHaveValue(expectedAddress);
    expect(city).toHaveValue('Coimbatore');
    expect(state).toHaveValue('Tamil Nadu');
    expect(getCurrentPosition).toHaveBeenCalledTimes(locationEntry === 'manual' ? 0 : 1);
    next();
    await screen.findByRole('heading', { name: 'What do you work on?' });
    fireEvent.click(screen.getByRole('button', { name: 'Car' }));
    fireEvent.click(screen.getByRole('button', { name: 'Flat tyre' }));
    next();
    fireEvent.change(await screen.findByLabelText(/Aadhaar Number/), { target: { value: '123412341234' } });
    next();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'I am available 24 × 7' }));
    next();
    await screen.findByRole('heading', { name: 'Your expertise. Your rates.' });
    fireEvent.click(screen.getByRole('button', { name: 'Car' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sedan' }));
    fireEvent.change(screen.getByLabelText(/Visit charge/), { target: { value: '299' } });
    next();
    fireEvent.change(await screen.findByLabelText('UPI ID'), { target: { value: 'arun@upi' } });
    next();
    await screen.findByRole('heading', { name: 'Review your application.' });
    expect(screen.getByText(expectedAddress)).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Registration progress' })).getAllByRole('button')).toHaveLength(8);
    for (const section of ['Personal details', 'Services', 'Verification', 'Operations', 'Pricing', 'Banking']) expect(screen.getByRole('button', { name: `Edit ${section}` })).toBeInTheDocument();
    expect(screen.getByText('Arun Kumar')).toBeInTheDocument();
    expect(screen.getByText('arun@upi')).toBeInTheDocument();
    expect(screen.getByText('₹299')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit Application' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Services' }));
    await screen.findByRole('heading', { name: 'What do you work on?' });
    fireEvent.click(screen.getByRole('button', { name: 'Bike' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save & return to preview' }));
    await screen.findByRole('heading', { name: 'Review your application.' });
    next();
    await screen.findByText(/Choose a bike subtype/);
    fireEvent.click(screen.getByRole('button', { name: 'Edit Pricing' }));
    await screen.findByRole('heading', { name: 'Your expertise. Your rates.' });
    fireEvent.click(screen.getByRole('button', { name: 'Bike' }));
    fireEvent.click(screen.getByRole('button', { name: 'Economy' }));
    fireEvent.change(screen.getByLabelText(/Visit charge/), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save & return to preview' }));
    await screen.findByRole('heading', { name: 'Review your application.' });
    expect(screen.getByText('₹0')).toBeInTheDocument();
    next();
    await screen.findByRole('heading', { name: "You're almost on the road." });
    const submitName = variant === 'admin' ? 'Add Technician' : 'Submit Application';
    expect(screen.getByRole('button', { name: submitName })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'I confirm my details and agree to the Terms *' }));
    expect(screen.getByRole('button', { name: submitName })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'I have read and agree to the ResQNow Technician Agreement *' }));
    fireEvent.click(screen.getByRole('button', { name: submitName }));
    expect(await screen.findByTestId('location')).toHaveTextContent(variant === 'admin' ? '/admin/technicians' : '/technician/login');
    const endpoint = variant === 'admin' ? '/api/technicians/create' : '/api/technicians/register';
    const request = vi.mocked(apiFetch).mock.calls.find(([path]) => path === endpoint)?.[1];
    expect(JSON.parse(String(request?.body))).toMatchObject({
      address: expectedAddress,
      region: 'Coimbatore',
      state: 'Tamil Nadu',
      ...(locationEntry === 'manual' ? { latitude: expect.any(Number), longitude: expect.any(Number) } : point),
    });
    scrollSpy.mockRestore();
  }, 15_000);
});
