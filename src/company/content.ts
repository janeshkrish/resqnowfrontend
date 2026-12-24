import type { ServiceId } from "@/lib/services";

/** The eight services in the website's words. Their prices come from the server. */
export const SERVICE_CARDS: Array<{ id: ServiceId; name: string; text: string }> = [
  { id: "towing", name: "Towing", text: "Taken safely to the garage you choose" },
  { id: "flat-tire", name: "Flat tyre", text: "Tube or tubeless, fixed where you stopped" },
  { id: "battery", name: "Battery", text: "A jump start, or a new battery fitted" },
  { id: "mechanical", name: "Mechanic", text: "Engine, brakes, clutch and wiring" },
  { id: "fuel", name: "Fuel", text: "Enough to reach the next pump" },
  { id: "lockout", name: "Lockout", text: "Keys inside, lost or broken" },
  { id: "winching", name: "Winching", text: "Out of mud, sand or a ditch" },
  { id: "ev-charging", name: "EV charge", text: "A charge where the car stands" },
];
