import { describe, expect, it } from "vitest";

import { brandOf, initialsOf } from "@/lib/brands";
import { placeDetail, placePinHtml, placePinSize, technicianPinHtml } from "./pins";
import { byFastest, clock12, etaMinutes, evFilterOptions, formatKm, hoursText, matchesEvFilters, normalizeTechnicians, openStatus, toEvView, toFuelView, toTechnicianView } from "./radarModel";

const resolve = (path: string) => `https://api.test${path}`;

describe("radar model", () => {
  it("keeps technicians with a real position, nearest first, with a usable photo URL", () => {
    const list = normalizeTechnicians([
      { id: "far", name: "Far Away", latitude: 11.1, longitude: 77.1, distance: 9.2 },
      { id: "none", name: "No Position", latitude: 0, longitude: 0 },
      { id: "near", name: "Near By", lat: 11.01, lng: 76.95, distance: "1.2", profile_photo: "/uploads/near.jpg", jobs_completed: 40 },
      { id: "cdn", name: "Cdn Photo", latitude: 11.02, longitude: 76.96, distance: 3, profile_photo: "https://cdn.test/p.jpg" },
    ], [11, 76.9], resolve);

    expect(list.map((t) => t.id)).toEqual(["near", "cdn", "far"]);
    expect(list[0]).toMatchObject({ photo: "https://api.test/uploads/near.jpg", jobs: 40, distance: 1.2 });
    expect(list[1].photo).toBe("https://cdn.test/p.jpg");
    expect(list[2].photo).toBeNull();
    expect(normalizeTechnicians({ not: "a list" }, [11, 77], resolve)).toEqual([]);
  });

  it("describes a technician without making up a rating", () => {
    const [t] = normalizeTechnicians([{ id: "a", name: "Arun Kumar", service_type: "battery", specialties: ["battery", "jump_start"], vehicle_types: { car: true, bike: false }, latitude: 11, longitude: 77, distance: 2 }], [11, 77], resolve);
    const view = toTechnicianView(t);
    expect(view).toMatchObject({ rating: "New", initials: "AK", km: "2.0 km", etaMinutes: 8, services: ["Battery", "Jump Start"] });
    expect(view.vehicles).toEqual([{ label: "Car", icon: "directions_car" }]);
    expect(etaMinutes(10)).toBe(26);
    expect(formatKm(0.42)).toBe("420 m");
    expect(formatKm(undefined)).toBe("—");
  });

  it("only shows prices for the fuels a pump sells", () => {
    const prices = [
      { fuel: "petrol" as const, label: "Petrol", price: 101.94, unit: "L", change: 0.14, effectiveDate: "" },
      { fuel: "diesel" as const, label: "Diesel", price: 93.52, unit: "L", change: null, effectiveDate: "" },
      { fuel: "cng" as const, label: "CNG", price: 86.5, unit: "kg", change: 0, effectiveDate: "" },
    ];
    const base = { id: "p", name: "Shell Station", latitude: 11, longitude: 77, distance: 1500 };
    expect(toFuelView({ ...base, brand: "shell" }, prices).prices.map((p) => p.label)).toEqual(["Petrol", "Diesel"]);
    expect(toFuelView({ ...base, stationTypes: ["cng"] }, prices).prices).toEqual([{ label: "CNG", value: "₹86.50", change: 0 }]);
    expect(toFuelView({ ...base, brand: "shell" }, undefined)).toMatchObject({ prices: [], logo: "/images/brands/shell.png", km: "1.5 km" });
  });

  it("shortens Mappls' long charger names and shows where the charger is", () => {
    const view = toEvView({ id: "e", name: "Tata Power Electric Vehicle Charging Station", brand: "tatapower", latitude: null, longitude: null, address: "JW Marriott Hotel UB City, Vittal Mallya Road, Bengaluru" });
    expect(view).toMatchObject({ name: "Tata Power EV Charging Station", area: "JW Marriott Hotel UB City", sub: "Tata Power EZ Charge · JW Marriott Hotel UB City", initials: "TP" });
  });

  it("marks an EV station's hours as unknown rather than open", () => {
    const view = toEvView({ id: "e", name: "Plug Point", latitude: null, longitude: null, address: "MG Road, Bengaluru" });
    expect(view.status).toEqual({ text: "Hours not listed", tone: "none" });
    expect(view.kw).toBeNull();
    expect(view.directionsUrl).toBe(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent("Plug Point, MG Road, Bengaluru")}`);
  });

  it("knows only the brands it has logos for", () => {
    expect(brandOf("bpcl")).toEqual({ name: "Bharat Petroleum", logo: "/images/brands/bpcl.png" });
    expect(brandOf("toString")).toBeNull();
    expect(brandOf(undefined)).toBeNull();
    expect(initialsOf("  ")).toBe("RN");
    expect(initialsOf("Zeon")).toBe("ZE");
  });

  it("escapes names and addresses in map pins", () => {
    const tech = technicianPinHtml({ name: '<img src=x onerror="alert(1)">', photo: 'x" onerror="alert(1)', initials: "<b>", selected: false });
    expect(tech).not.toContain("<img src=x");
    expect(tech).not.toContain('x" onerror');
    expect(tech).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");

    const place = placePinHtml({ name: "A & B", initials: "AB", label: "<script>", selected: true });
    expect(place).toContain("A &amp; B");
    expect(place).toContain("&lt;script&gt;");
    expect(place).toContain("is-sel");
  });

  it("shows only the logo on a pin when there is no power or price", () => {
    const pin = placePinHtml({ name: "Charger", initials: "CH", label: "", selected: false });
    expect(pin).toContain("rqr-ppin--icon");
    expect(pin).not.toContain("rqr-ppin__val");
    expect(placePinSize("", false)).toEqual({ width: 30, height: 30 });
    expect(placePinSize("60 kW", false).width).toBeGreaterThan(30);
  });

  it("only the chosen pin shows its name card, with how far, whether it is open and the plug", () => {
    const detail = placeDetail({ km: "1.2 km", status: { tone: "open" }, connectors: ["CCS2", "Type 2"] });
    expect(detail).toBe("1.2 km · Open now · CCS2");
    expect(placeDetail({ km: "—", status: { tone: "none" } })).toBe("");

    const chosen = placePinHtml({ name: "Tata Power <EZ>", initials: "TP", label: "60 kW", selected: true, detail });
    expect(chosen).toContain('class="rqr-mcard"');
    expect(chosen).toContain("Tata Power &lt;EZ&gt;");
    expect(chosen).toContain("1.2 km · Open now · CCS2");
    expect(placePinHtml({ name: "Tata Power", initials: "TP", label: "60 kW", selected: false, detail })).not.toContain("rqr-mcard");

    const tech = technicianPinHtml({ name: "Ravi", initials: "RA", selected: true, detail: "9 min away · 2.1 km" });
    expect(tech).toContain("rqr-mcard__name\">Ravi");
    expect(tech).toContain("9 min away · 2.1 km");
  });
});

describe("charger hours, plugs and filters", () => {
  it("reads opening hours the way people say them", () => {
    expect(clock12("22:00")).toBe("10 pm");
    expect(clock12("06:30")).toBe("6:30 am");
    expect(clock12("00:00")).toBe("12 am");
    expect(hoursText("06:00-22:00")).toBe("6 am – 10 pm");
    expect(hoursText("Open 24 hours")).toBe("Open 24 hours");
    expect(openStatus(true, "06:00-22:00")).toEqual({ text: "Open till 10 pm", tone: "open" });
    expect(openStatus(false, "08:00-20:00")).toEqual({ text: "Closed · opens 8 am", tone: "closed" });
    expect(openStatus(true, "00:00-23:59")).toEqual({ text: "Open 24 hours", tone: "open" });
    expect(openStatus(undefined)).toEqual({ text: "Hours not listed", tone: "none" });
  });

  it("keeps each plug's own power, and never makes one up", () => {
    const base = { id: "a", name: "A", latitude: 1, longitude: 2, distance: 900 };
    const listed = toEvView({ ...base, chargingPower: 60, connectors: [{ type: "CCS2", current: "DC", kw: 60, count: 2 }, { type: "Type 2", kw: 22 }] });
    expect(listed.plugs).toEqual([
      { type: "CCS2", current: "DC", kw: 60, count: 2 },
      { type: "Type 2", current: "AC", kw: 22, count: null },
    ]);
    expect(listed.fast).toBe(true);
    expect(listed.current).toBe("DC");
    const named = toEvView({ ...base, connectorTypes: ["CCS2", "Bharat AC-001"] });
    expect(named.plugs).toEqual([
      { type: "CCS2", current: "DC", kw: null, count: null },
      { type: "Bharat AC-001", current: "AC", kw: null, count: null },
    ]);
    expect(named.fast).toBe(false);
    expect(toEvView(base).plugs).toEqual([]);
    expect(toEvView({ ...base, availability: { status: "available", availablePoints: 1, totalPoints: 4 } }).live).toEqual({ free: 1, total: 4 });
    expect(toEvView({ ...base, availability: { status: "unknown" } }).live).toBeNull();
  });

  it("offers only filters that match chargers nearby", () => {
    const base = { name: "A", latitude: 1, longitude: 2 };
    const list = [
      toEvView({ ...base, id: "1", isOpen: true, chargingPower: 60, connectors: [{ type: "CCS2", kw: 60 }] }),
      toEvView({ ...base, id: "2", isOpen: false, connectorTypes: ["Type 2"] }),
      toEvView({ ...base, id: "3", connectorTypes: ["CCS2"] }),
    ];
    expect(evFilterOptions(list).map((o) => o.label)).toEqual(["Open now", "Fast · 50 kW+", "CCS2", "Type 2"]);
    expect(list.filter((e) => matchesEvFilters(e, new Set(["open"]))).map((e) => e.id)).toEqual(["1"]);
    expect(list.filter((e) => matchesEvFilters(e, new Set(["plug:CCS2"]))).map((e) => e.id)).toEqual(["1", "3"]);
    expect([...list].sort(byFastest)[0].id).toBe("1");
    expect(evFilterOptions([toEvView({ ...base, id: "4" })])).toEqual([]);
  });
});
