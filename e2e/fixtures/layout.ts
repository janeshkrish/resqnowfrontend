import { test, type Page } from "@playwright/test";

// The same address shows the app's own page on a phone and the company website's page on a computer.
// Each test runs on both, so whatever a customer can do on one, they are shown to be able to do on the other.
export const onPhone = () => test.info().project.name === "phone";

export const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/** What the office chose in Settings → Website, and the cities worked out from the technicians. */
export const SITE = {
  cities: [{ name: "Coimbatore", state: "Tamil Nadu", services: ["towing", "flat-tire", "battery", "mechanical", "fuel", "lockout", "winching", "ev-charging"], vehicles: ["bike", "car", "commercial", "ev"] }],
  citiesKnown: true,
  nextCities: ["Madurai", "Trichy"],
  contact: { email: "hello@resqnow.test", address: "12 Test Road, Coimbatore 641 035" },
  playStoreUrl: null as string | null,
  social: {} as Record<string, string>,
};
