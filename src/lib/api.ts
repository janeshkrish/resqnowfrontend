import {
  normalizeServiceRequestPaymentMode,
  resolveServiceRequestPaymentDetails,
  SERVICE_REQUEST_PLATFORM_FEE_PERCENT,
  SERVICE_REQUEST_RAZORPAY_FEE,
} from "@/utils/serviceRequestPayment";
import { announceAdminSessionEnded } from "@/lib/adminSession";
import { DEVELOPMENT_API_BASE_URL, resolveApiConfiguration } from "./apiConfig";

const isBrowser = typeof window !== "undefined";
const runtimeOrigin = () => (isBrowser ? window.location.origin : "");

const configuration = resolveApiConfiguration({
  apiUrl: import.meta.env.VITE_API_URL,
  frontendOnly: import.meta.env.VITE_FRONTEND_ONLY,
  production: import.meta.env.PROD && import.meta.env.MODE !== "development",
});
const DEFAULT_API_BASE_URL = DEVELOPMENT_API_BASE_URL;
export const FRONTEND_ONLY_MODE = configuration.frontendOnlyMode;
export const API_BASE_URL = configuration.apiBaseUrl;

const DEMO_USER_TOKEN = "demo-user-token";
const DEMO_TECH_TOKEN = "demo-tech-token";
const DEMO_ADMIN_TOKEN = "demo-admin-token";

type AnyRecord = Record<string, any>;

const nowIso = () => new Date().toISOString();
const json = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const parseJsonBody = (raw: string) => {
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
};

const readStore = <T,>(key: string, fallback: T): T => {
  if (!isBrowser) return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const writeStore = (key: string, value: unknown) => {
  if (!isBrowser) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore localStorage write failures in demo mode.
  }
};

// Demo persistence evolves independently of the two seed rows. Keep absent
// profile/payment/session fields optional instead of inferring a closed union
// from those seeds or fabricating values that the UI would treat as real data.
type DemoTechnician = {
  id: string;
  role: string;
  account_role: string;
  operational_role: string;
  service_type: string;
  name: string;
  email: string;
  phone: string;
  documents: { profile_photo?: string; [key: string]: unknown };
  verification_status: string;
  specialties: string[];
  vehicle_types: Record<string, boolean>;
  pricing?: Record<string, number>;
  rating: number;
  jobs_completed: number;
  total_earnings: number;
  total_paid_out?: number | string | null;
  latitude: number;
  longitude: number;
  is_active: boolean;
  address?: string;
  experience?: number;
  serviceAreaRange?: number;
  payment_details?: { upi_id?: string | null } | null;
  upi_id?: string | null;
  updated_at?: string;
  is_logged_in?: boolean;
  last_login_at?: string | null;
  last_logout_at?: string | null;
  last_seen_at?: string | null;
  login_reminder_sent_at?: string | null;
};

type DemoServiceRequest = Record<string, unknown> & {
  id: string;
  service_type?: string;
  vehicle_type?: string;
  vehicle_model?: string;
  address?: string;
  status?: string;
  payment_status?: string;
  amount?: number | string | null;
  service_charge?: number | string | null;
  location_lat?: number;
  location_lng?: number;
  technician_id?: string | null;
  has_review?: boolean;
  created_at?: string;
  updated_at?: string;
  payment_method?: string | null;
  is_settled?: boolean;
  applied_coupon_code?: string | null;
};

const defaultTechnicians = (): DemoTechnician[] => [
  {
    id: "tech-101",
    role: "towing",
    account_role: "technician",
    operational_role: "towing",
    service_type: "towing",
    name: "Rapid Auto Care",
    email: "rapid@resqnow.demo",
    phone: "+91 9876500001",
    documents: {
      profile_photo: "/users/user1.jpg",
    },
    verification_status: "verified",
    specialties: ["Towing Assistance", "Battery Jump Start", "Tyre / Puncture Repair"],
    vehicle_types: { car: true, bike: true, commercial: true, ev: true },
    pricing: { towing: 899, puncture: 299, battery: 399 },
    rating: 4.8,
    jobs_completed: 186,
    total_earnings: 148500,
    latitude: 12.9716,
    longitude: 77.5946,
    is_active: true,
  },
  {
    id: "tech-102",
    role: "mechanical",
    account_role: "technician",
    operational_role: "mechanical",
    service_type: "mechanical",
    name: "City Bike Clinic",
    email: "bike@resqnow.demo",
    phone: "+91 9876500002",
    documents: {
      profile_photo: "/users/user2.jpg",
    },
    verification_status: "pending",
    specialties: ["Tyre / Puncture Repair", "Fuel Delivery"],
    vehicle_types: { bike: true, ev: true },
    rating: 4.4,
    jobs_completed: 74,
    total_earnings: 54000,
    latitude: 12.9352,
    longitude: 77.6245,
    is_active: false,
  },
];

const defaultRequests = (): DemoServiceRequest[] => [
  {
    id: "req-1001",
    service_type: "flat-tire",
    vehicle_type: "car",
    vehicle_model: "Hyundai i20",
    address: "MG Road, Bengaluru",
    status: "assigned",
    payment_status: "pending",
    amount: 0,
    service_charge: 0,
    location_lat: 12.9716,
    location_lng: 77.5946,
    technician_id: "tech-101",
    has_review: false,
    created_at: nowIso(),
    updated_at: nowIso(),
  },
];

const defaultUsers = () => [
  { id: 1, full_name: "Demo User", email: "demo@resqnow.app", email_confirmed: true, created_at: nowIso() },
];

const defaultEmailTemplates = () => [
  {
    eventType: "USER_REGISTER",
    subject: "Welcome to ResQNow",
    content: "<h2>Hi {{name}}</h2><p>Welcome to ResQNow! We're excited to have you.</p>",
  },
  {
    eventType: "TECHNICIAN_REGISTER",
    subject: "Welcome to ResQNow Technician Network",
    content: "<p>Hi {{name}}, your technician account has been created with ResQNow.</p>",
  },
  {
    eventType: "TECHNICIAN_APPLICATION_SUBMITTED",
    subject: "Application Received",
    content: "<p>Hi {{name}}, our team will review your application and contact you soon.</p>",
  },
  {
    eventType: "TECHNICIAN_APPLICATION_APPROVED",
    subject: "Application Approved",
    content: "<p>Congrats {{name}}, your application is approved!</p>",
  },
  {
    eventType: "TECHNICIAN_APPLICATION_REJECTED",
    subject: "Application Update",
    content: "<p>Hi {{name}}, your application has been rejected.</p>",
  },
  {
    eventType: "ADMIN_NEW_TECHNICIAN_APPLICATION",
    subject: "New Technician Application",
    content: "<p>{{name}} submitted a technician application.</p><p>Email: {{applicantEmail}}</p>",
  },
  {
    eventType: "ADMIN_NEW_USER_REQUEST",
    subject: "New User Request",
    content: "<p>A new service request was created.</p><p>Request ID: {{requestId}}</p><p>Service: {{serviceType}}</p><p>User: {{name}}</p>",
  },
  {
    eventType: "ADMIN_TECHNICIAN_ASSIGNED",
    subject: "Technician Assigned",
    content: "<p>A technician has been assigned to a user request.</p><p>Request ID: {{requestId}}</p><p>Technician: {{technicianName}}</p><p>User: {{name}}</p>",
  },
];

const MOCK_PRICING_CONFIG = {
  currency: "INR",
  platform_fee_percent: 0.1,
  payment_fee_percent: 0.02,
  welcome_coupon_code: "RESQ10",
  welcome_coupon_discount_percent: 0.1,
  welcome_coupon_max_uses_per_user: 2,
  welcome_coupon_active: true,
  registration_fee: 500,
  booking_fee: 199,
  pay_now_discount_percent: 0,
  default_service_amount: 500,
  service_base_prices: {
    towing: { car: 599, bike: 399, commercial: 2499, ev: 699 },
    "flat-tire": { car: 349, bike: 99, commercial: 999, ev: 299 },
    battery: { car: 399, bike: 199, commercial: 899, ev: 499 },
    mechanical: { car: 499, bike: 499, commercial: 1499, ev: 399 },
    fuel: { car: 299, bike: 99, commercial: 499, ev: 299 },
    lockout: { car: 399, bike: 199, commercial: 699, ev: 399 },
    winching: { car: 599, bike: 399, commercial: 1999, ev: 699 },
    other: { car: 500, bike: 500, commercial: 500, ev: 500 },
  },
  towing_pricing_rules: {
    base_includes_km: 5,
    per_km_price: 25,
    night_charge: 0,
    night_type: "flat",
    tax_percent: 0,
    vehicle_multipliers: {
      bike: 1,
      scooter: 1,
      hatchback: 1.05,
      sedan: 1.1,
      suv: 1.25,
      luxury_car: 1.5,
      ev: 1.2,
      truck: 1.8,
      car: 1.1,
      commercial: 1.8,
    },
    surge: { enabled: true, max_multiplier: 1.75 },
    weather_multiplier: 1,
    highway_multiplier: 1,
    highway_min_km: 25,
    emergency_multiplier: 1,
  },
  subscription_plans: [
    {
      id: "free",
      name: "PAY-AS-YOU-GO",
      amount: 0,
      period: "per month",
      description: "Use only when needed",
      features: ["Roadside assistance", "Live tracking"],
      notIncluded: ["Priority response"],
      idealFor: ["Occasional users"],
      footer: "No commitment.",
      color: "green",
      recommended: false,
      active: true,
      display_order: 0,
    },
    {
      id: "basic",
      name: "SMART CARE",
      amount: 99,
      period: "per month",
      description: "Priority and savings",
      features: ["Everything in Free", "Priority support"],
      notIncluded: [],
      idealFor: ["Daily commuters"],
      footer: "Best value.",
      color: "blue",
      recommended: true,
      active: true,
      display_order: 1,
    },
  ],
};

const getTechnicians = () => readStore("resqnow_mock_technicians", defaultTechnicians());
const setTechnicians = (value: AnyRecord[]) => writeStore("resqnow_mock_technicians", value);
const getRequests = () => readStore("resqnow_mock_requests", defaultRequests());
const setRequests = (value: AnyRecord[]) => writeStore("resqnow_mock_requests", value);
const getUsers = () => readStore("resqnow_mock_users", defaultUsers());
const setUsers = (value: AnyRecord[]) => writeStore("resqnow_mock_users", value);
const getEmailTemplates = () => readStore("resqnow_mock_email_templates", defaultEmailTemplates());
const setEmailTemplates = (value: AnyRecord[]) => writeStore("resqnow_mock_email_templates", value);
const getVehicles = () =>
  readStore("resqnow_mock_vehicles", [
    { id: 1, type: "car", make: "Hyundai", model: "i20", license_plate: "KA01DEMO1", status: "ready" },
  ]);
const setVehicles = (value: AnyRecord[]) => writeStore("resqnow_mock_vehicles", value);
const defaultTechnicianFleetVehicles = () => [
  {
    id: 1,
    vehicle_id: "1",
    technician_id: "tech-101",
    vehicle_type: "flatbed",
    vehicle_number: "KA01TR1001",
    capacity: "2 cars",
    status: "available",
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: 2,
    vehicle_id: "2",
    technician_id: "tech-101",
    vehicle_type: "wheel-lift",
    vehicle_number: "KA01TR1002",
    capacity: "1 SUV",
    status: "busy",
    created_at: nowIso(),
    updated_at: nowIso(),
  },
];
const getTechnicianFleetVehicles = () =>
  readStore("resqnow_mock_technician_fleet_vehicles", defaultTechnicianFleetVehicles());
const setTechnicianFleetVehicles = (value: AnyRecord[]) =>
  writeStore("resqnow_mock_technician_fleet_vehicles", value);
const defaultTechnicianEmployees = () => [
  {
    id: 1,
    employee_id: "1",
    technician_id: "tech-101",
    name: "Rohit Sharma",
    phone: "+91 9876500011",
    role: "driver",
    status: "active",
    assigned_vehicle_id: "1",
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: 2,
    employee_id: "2",
    technician_id: "tech-101",
    name: "Imran Khan",
    phone: "+91 9876500012",
    role: "helper",
    status: "active",
    assigned_vehicle_id: "2",
    created_at: nowIso(),
    updated_at: nowIso(),
  },
];
const getTechnicianEmployees = () =>
  readStore("resqnow_mock_technician_team_members", defaultTechnicianEmployees());
const setTechnicianEmployees = (value: AnyRecord[]) =>
  writeStore("resqnow_mock_technician_team_members", value);
const defaultWallets = () => {
  const technicians = getTechnicians();
  return technicians.map((tech, idx) => {
    const numericId =
      Number(String(tech.id || "").replace(/[^\d]/g, "")) || idx + 1;
    const totalEarned = Number(tech.total_earnings || 0);
    const totalPaidOut = Number(tech.total_paid_out || Math.round(totalEarned * 0.4));
    const withdrawableBalance = Math.max(0, totalEarned - totalPaidOut);
    return {
      walletId: idx + 1,
      technicianId: numericId,
      technicianName: tech.name || `Technician ${numericId}`,
      technicianEmail: tech.email || "",
      upiId: tech.payment_details?.upi_id || tech.upi_id || "",
      currency: "INR",
      withdrawableBalance,
      totalEarned,
      totalPaidOut,
      onHoldBalance: 0,
      lastTransactionAt: tech.updated_at || nowIso(),
      walletUpdatedAt: tech.updated_at || nowIso(),
    };
  });
};
const getWallets = () => readStore("resqnow_mock_wallets", defaultWallets());
const setWallets = (value: AnyRecord[]) => writeStore("resqnow_mock_wallets", value);
const getPayoutHistory = () => readStore("resqnow_mock_payout_history", []);
const setPayoutHistory = (value: AnyRecord[]) => writeStore("resqnow_mock_payout_history", value);
const getRefunds = () => readStore("resqnow_mock_refunds", []);
const setRefunds = (value: AnyRecord[]) => writeStore("resqnow_mock_refunds", value);

const ensureUserProfile = (patch: AnyRecord = {}) => {
  const base = getUserProfile() || {
    id: "demo-user-1",
    name: "Demo User",
    email: "demo@resqnow.app",
    subscription: "free",
    isVerified: true,
  };
  const next = { ...base, ...patch };
  setUserProfile(next);
  return next;
};

const withTechnician = (request: AnyRecord) => {
  if (!request) return request;
  const paymentDetails = resolveServiceRequestPaymentDetails(request);
  const technician = getTechnicians().find((item) => String(item.id) === String(request.technician_id));
  if (!technician) return { ...request, ...paymentDetails, isTowing: Boolean(request.isTowing) };
  return {
    ...request,
    ...paymentDetails,
    isTowing: Boolean(request.isTowing),
    technician: {
      id: technician.id,
      name: technician.name,
      phone: technician.phone,
      rating: technician.rating,
      avatar_url: technician?.documents?.profile_photo || null,
      location_lat: technician.latitude,
      location_lng: technician.longitude,
      completedJobs: technician.jobs_completed,
    },
  };
};

const requestById = (id: string) =>
  getRequests().find((item) => String(item.id) === String(id)) || null;

const mockPaymentById = (paymentId: number) => {
  const requests = getRequests();
  const idx = Number(paymentId) - 1;
  if (!Number.isInteger(idx) || idx < 0 || idx >= requests.length) return null;
  const request = requests[idx];
  return {
    paymentId,
    request,
    totalAmount: Number(request?.amount || request?.service_charge || 0),
    paymentMethod: String(request?.payment_method || "razorpay"),
    paymentStatus: String(request?.payment_status || "completed"),
  };
};

const upsertRequest = (request: DemoServiceRequest) => {
  const requests = getRequests();
  const idx = requests.findIndex((item) => String(item.id) === String(request.id));
  if (idx >= 0) requests[idx] = { ...requests[idx], ...request, updated_at: nowIso() };
  else requests.unshift({ ...request, updated_at: nowIso() });
  setRequests(requests);
};

const getCurrentTechnician = () => getTechnicians()[0] || null;

const getCurrentTechnicianFleetVehicles = () =>
  getTechnicianFleetVehicles().filter(
    (item) => String(item.technician_id || "") === String(getCurrentTechnician()?.id || "")
  );

const getCurrentTechnicianEmployees = () =>
  getTechnicianEmployees().filter(
    (item) => String(item.technician_id || "") === String(getCurrentTechnician()?.id || "")
  );

const withAssignedVehicle = (employee: AnyRecord) => {
  if (!employee) return employee;
  const assignedVehicleId =
    employee.assigned_vehicle_id != null ? String(employee.assigned_vehicle_id) : null;
  const vehicle =
    assignedVehicleId == null
      ? null
      : getCurrentTechnicianFleetVehicles().find(
          (item) => String(item.id) === assignedVehicleId
        ) || null;

  return {
    ...employee,
    id: String(employee.id),
    employee_id: String(employee.employee_id || employee.id),
    technician_id: String(employee.technician_id || getCurrentTechnician()?.id || ""),
    assigned_vehicle_id: assignedVehicleId,
    assigned_vehicle: vehicle
      ? {
          id: String(vehicle.id),
          vehicle_id: String(vehicle.vehicle_id || vehicle.id),
          vehicle_number: String(vehicle.vehicle_number || ""),
          vehicle_type: String(vehicle.vehicle_type || ""),
        }
      : null,
    assigned_vehicle_label: vehicle
      ? `${String(vehicle.vehicle_number || "")} (${String(vehicle.vehicle_type || "")})`
      : null,
  };
};

const roundMoney = (value: number) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const normalizeCouponCode = (value: unknown) => String(value || "").trim().toUpperCase();
const isRequestPaid = (request: AnyRecord) =>
  ["paid", "completed"].includes(String(request?.status || "").toLowerCase()) ||
  String(request?.payment_status || "").toLowerCase() === "completed";

const getMockPendingDues = () =>
  roundMoney(
    getRequests().reduce((sum, request) => {
      const paymentDetails = resolveServiceRequestPaymentDetails(request);
      if (isRequestPaid(request) && paymentDetails.paymentMode === "cash" && !request?.is_settled) {
        return sum + Number(paymentDetails.platformFee || 0);
      }
      return sum;
    }, 0)
  );

const buildMockPaymentQuote = (
  request: AnyRecord,
  couponCode: unknown,
  {
    preserveExistingApplied = false,
    paymentMode = null,
  }: { preserveExistingApplied?: boolean; paymentMode?: "cash" | "upi" | null } = {}
) => {
  const pricingConfig = MOCK_PRICING_CONFIG;
  const normalizedPaymentMode =
    normalizeServiceRequestPaymentMode(
      paymentMode ?? request?.payment_mode ?? request?.payment_method,
      "cash"
    ) || "cash";
  const baseAmount = roundMoney(
    Number(request?.amount || request?.service_charge || pricingConfig.default_service_amount)
  );
  const originalPlatformFee = roundMoney(baseAmount * SERVICE_REQUEST_PLATFORM_FEE_PERCENT);

  const configuredCode = normalizeCouponCode(pricingConfig.welcome_coupon_code);
  const enteredCode = normalizeCouponCode(couponCode);
  const requestId = String(request?.id || "");

  const completedServicesCount = getRequests().filter(
    (item) => String(item?.id || "") !== requestId && isRequestPaid(item)
  ).length;

  const reservedCouponCount = getRequests().filter((item) => {
    if (String(item?.id || "") === requestId) return false;
    if (String(item?.status || "").toLowerCase() === "cancelled") return false;
    if (String(item?.payment_status || "").toLowerCase() === "completed") return false;
    return normalizeCouponCode(item?.applied_coupon_code) === configuredCode;
  }).length;

  const maxUses = Number(pricingConfig.welcome_coupon_max_uses_per_user || 2);
  const remainingEligibleUses = Math.max(0, maxUses - completedServicesCount - reservedCouponCount);
  const hasExistingReservation =
    normalizeCouponCode(request?.applied_coupon_code) === configuredCode &&
    Number(request?.applied_discount_percent || 0) > 0 &&
    String(request?.status || "").toLowerCase() !== "cancelled";

  let isApplied = false;
  let reason: string | null = null;

  if (!enteredCode) {
    if (preserveExistingApplied && hasExistingReservation && pricingConfig.welcome_coupon_active) {
      isApplied = true;
    }
  } else if (!pricingConfig.welcome_coupon_active) {
    reason = "This coupon is currently inactive.";
  } else if (enteredCode !== configuredCode) {
    reason = "Invalid coupon code.";
  } else if (!hasExistingReservation && remainingEligibleUses <= 0) {
    reason = `Coupon is valid only for your first ${maxUses} paid services.`;
  } else {
    isApplied = true;
  }

  const discountPercent = Number(pricingConfig.welcome_coupon_discount_percent || 0.1);
  const discountAmount = isApplied ? roundMoney(originalPlatformFee * discountPercent) : 0;
  const platformFee = roundMoney(Math.max(0, originalPlatformFee - discountAmount));
  const paymentFee = normalizedPaymentMode === "upi" ? SERVICE_REQUEST_RAZORPAY_FEE : 0;
  const totalAmount = roundMoney(baseAmount + platformFee + paymentFee);

  return {
    breakdown: {
      currency: pricingConfig.currency,
      payment_mode: normalizedPaymentMode,
      base_amount: baseAmount,
      platform_fee_percent: Number(SERVICE_REQUEST_PLATFORM_FEE_PERCENT),
      original_platform_fee: originalPlatformFee,
      discount_amount: discountAmount,
      platform_fee: platformFee,
      payment_fee_percent: 0,
      payment_fee: paymentFee,
      razorpay_fee: paymentFee,
      total_amount: totalAmount,
      final_amount: totalAmount,
    },
    coupon: {
      active: Boolean(pricingConfig.welcome_coupon_active),
      configured_code: configuredCode,
      entered_code: enteredCode,
      applied_coupon_code: isApplied ? configuredCode : null,
      is_applied: isApplied,
      reason,
      discount_percent: discountPercent,
      max_uses_per_user: maxUses,
      completed_services_count: completedServicesCount,
      reserved_coupon_count: reservedCouponCount,
      remaining_eligible_uses: remainingEligibleUses,
    },
  };
};

const haversineKm = (from: { lat: number; lng: number }, to: { lat: number; lng: number }) => {
  const toRad = (degree: number) => degree * (Math.PI / 180);
  const radiusKm = 6371;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return radiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const buildMockTowingEstimate = (body: AnyRecord) => {
  const rules = MOCK_PRICING_CONFIG.towing_pricing_rules;
  const pickup = {
    address: String(body.pickupAddress || body.pickupLocation || body.address || "Pickup"),
    lat: Number(body.pickupLat || body.location_lat || 12.9716),
    lng: Number(body.pickupLng || body.location_lng || 77.5946),
  };
  const drop = {
    address: String(body.dropAddress || body.dropLocation || "Drop"),
    lat: Number(body.dropLat || body.drop_latitude || 12.9352),
    lng: Number(body.dropLng || body.drop_longitude || 77.6245),
  };
    const distanceKm = roundMoney(Math.max(1, haversineKm(pickup, drop) * 1.28));
    const durationMinutes = Math.max(5, Math.round((distanceKm / 28) * 60));
    const midpoint = {
      lat: roundMoney((pickup.lat + drop.lat) / 2 + 0.01),
      lng: roundMoney((pickup.lng + drop.lng) / 2 - 0.01),
    };
    const routePolyline = [
      [pickup.lat, pickup.lng],
      [midpoint.lat, midpoint.lng],
      [drop.lat, drop.lng],
    ];
    const routeMetadata = {
      source: "demo_route",
      provider: "mock-osm",
      traffic_aware: false,
      toll_detected: false,
      polyline: routePolyline,
      geometry: {
        type: "LineString",
        coordinates: routePolyline.map(([lat, lng]) => [lng, lat]),
      },
    };
  const vehicleType = String(body.vehicleType || body.vehicle_type || "car").toLowerCase();
  const base = Number(MOCK_PRICING_CONFIG.service_base_prices.towing[vehicleType as keyof typeof MOCK_PRICING_CONFIG.service_base_prices.towing] || 599);
  const extraKm = Math.max(0, distanceKm - Number(rules.base_includes_km || 5));
  const distanceCharge = roundMoney(extraKm * Number(rules.per_km_price || 25));
  const vehicleMultiplier = Number(rules.vehicle_multipliers[vehicleType as keyof typeof rules.vehicle_multipliers] || rules.vehicle_multipliers.car || 1);
  const surgeMultiplier = 1.1;
  const baseAmount = roundMoney((base + distanceCharge) * vehicleMultiplier * surgeMultiplier);
  const platformFee = roundMoney(baseAmount * SERVICE_REQUEST_PLATFORM_FEE_PERCENT);
  const paymentFee = SERVICE_REQUEST_RAZORPAY_FEE;
  const finalEstimatedPrice = roundMoney(baseAmount + platformFee + paymentFee);
  const pricingBreakdown = {
    currency: "INR",
    pricing_source: "demo",
    distance_km: distanceKm,
    estimated_duration_minutes: durationMinutes,
    base_towing_charge: base,
    included_km: rules.base_includes_km,
    per_km_rate: rules.per_km_price,
    distance_charge: distanceCharge,
    night_charge: 0,
    subtotal_before_factors: base + distanceCharge,
    vehicle_category: vehicleType,
    vehicle_multiplier: vehicleMultiplier,
    surge_multiplier: surgeMultiplier,
    weather_factor: 1,
    highway_factor: 1,
    emergency_factor: 1,
    tax_percent: 0,
    tax_amount: 0,
    base_amount: baseAmount,
    platform_fee: platformFee,
    payment_fee: paymentFee,
    final_estimated_price: finalEstimatedPrice,
    peak_hour: false,
  };
  return {
    success: true,
    quote: {
      service_type: `${vehicleType}-towing`,
      vehicle_type: vehicleType,
      pickup,
        drop,
        distance_km: distanceKm,
        estimated_duration: durationMinutes,
        route_metadata: routeMetadata,
        pricing_breakdown: pricingBreakdown,
      base_amount: baseAmount,
      final_estimated_price: finalEstimatedPrice,
    },
    distanceKm,
      estimatedDuration: durationMinutes,
      routeMetadata,
      pricingBreakdown,
      finalEstimatedPrice,
    };
  };

const mockApi = (url: URL, method: string, body: AnyRecord, requestHeaders = new Headers()): Response => {
  const path = url.pathname;
  const q = url.searchParams;

  if (path === "/api/auth/google/url" && method === "GET") {
    return json({ url: `${runtimeOrigin()}/auth/success?code=demo-google-sign-in-code` });
  }
  if (path === "/api/auth/google/exchange" && method === "POST") return json({ token: DEMO_USER_TOKEN });
  if (path === "/api/auth/verify" && method === "GET") return json({ token: DEMO_USER_TOKEN, user: ensureUserProfile() });
  if (path === "/api/auth/me" && method === "GET") return getUserToken() ? json(ensureUserProfile()) : json({ error: "Unauthorized" }, 401);
  if (path === "/api/auth/logout" && method === "POST") return json({ success: true });

  if (path === "/api/users/login" && method === "POST") return json({ token: DEMO_USER_TOKEN, user: ensureUserProfile({ email: body.email || "demo@resqnow.app" }) });
  if (path === "/api/users/send-otp" && method === "POST") return json({ message: "OTP sent successfully (demo mode)." });
  if (path === "/api/users/verify-otp" && method === "POST") return json({ token: DEMO_USER_TOKEN, user: ensureUserProfile({ email: body.email, name: body.name || "Demo User" }) });
  if (path === "/api/users/confirm-email" && method === "GET") return json({ message: "Email confirmed successfully (demo mode)." });
  if (path === "/api/users/me/settings" && method === "GET") return json(readStore("resqnow_mock_user_settings", { appearance: { theme: "system", force_dark_mode: false }, notifications: { service_updates_email: true, marketing_email: true, push_alerts: true, trip_alerts: true }, navigation: { mobile_bottom_nav_enabled: true, auto_hide_bottom_nav: true }, privacy: { email_visibility: "verified_only" } }));
  if (path === "/api/users/me/settings" && (method === "PATCH" || method === "PUT")) {
    const current = readStore("resqnow_mock_user_settings", { appearance: { theme: "system", force_dark_mode: false }, notifications: { service_updates_email: true, marketing_email: true, push_alerts: true, trip_alerts: true }, navigation: { mobile_bottom_nav_enabled: true, auto_hide_bottom_nav: true }, privacy: { email_visibility: "verified_only" } });
    const next = { ...current, ...body, appearance: { ...(current.appearance || {}), ...(body.appearance || {}) }, notifications: { ...(current.notifications || {}), ...(body.notifications || {}) }, navigation: { ...(current.navigation || {}), ...(body.navigation || {}) }, privacy: { ...(current.privacy || {}), ...(body.privacy || {}) } };
    writeStore("resqnow_mock_user_settings", next);
    return json({ settings: next });
  }
  if (path === "/api/users/reviews" && method === "POST") return json({ success: true });

  if (path === "/api/admin/login" && method === "POST") return json({ token: DEMO_ADMIN_TOKEN, admin: { id: "demo-admin-1", email: "admin@resqnow.app", name: "Demo Admin", role: "super_admin" } });
  if (path === "/api/admin/users" && method === "GET") return json(getUsers());
  if (path === "/api/admin/email-templates" && method === "GET") return json(getEmailTemplates());
  const adminEmailTemplateMatch = path.match(/^\/api\/admin\/email-templates\/([^/]+)$/);
  if (adminEmailTemplateMatch && method === "PUT") {
    const eventType = decodeURIComponent(adminEmailTemplateMatch[1] || "").trim().toUpperCase();
    const templates = getEmailTemplates();
    const next = templates.map((item) =>
      String(item.eventType || "").toUpperCase() === eventType
        ? {
            ...item,
            eventType,
            subject: String(body.subject || ""),
            content: String(body.content || ""),
          }
        : item
    );
    const exists = next.some((item) => String(item.eventType || "").toUpperCase() === eventType);
    const updated = exists
      ? next
      : next.concat({
          eventType,
          subject: String(body.subject || ""),
          content: String(body.content || ""),
        });
    setEmailTemplates(updated);
    return json(updated.find((item) => String(item.eventType || "").toUpperCase() === eventType));
  }
  if (path === "/api/admin/users" && method === "POST") {
    const users = getUsers();
    users.push({ id: users.length + 1, full_name: body.name || "New User", email: body.email || `user${users.length + 1}@resqnow.app`, email_confirmed: true, created_at: nowIso() });
    setUsers(users);
    return json({ message: "User created successfully (demo mode)." });
  }
  if (path === "/api/admin/analytics" && method === "GET") return json({ totalTechnicians: getTechnicians().length, totalUsers: getUsers().length, totalServiceRequests: getRequests().length, totalRevenue: getRequests().reduce((sum, item) => sum + Number(item.amount || 0), 0), monthlyData: [{ name: "Jan", technicians: 1, requests: 3 }, { name: "Feb", technicians: 2, requests: 5 }], serviceDistribution: [{ name: "Towing", value: 35, color: "#ef4444" }, { name: "Battery", value: 25, color: "#3b82f6" }, { name: "Flat Tire", value: 40, color: "#22c55e" }] });
  if (path === "/api/admin/notifications/count" && method === "GET") return json({ count: 1, pendingApplications: getTechnicians().filter((item) => item.verification_status === "pending").length });
  if (path === "/api/admin/notifications" && method === "GET") return json([{ id: 1, title: "New technician application", message: "City Bike Clinic submitted documents.", type: "technician_application", is_read: 0, created_at: nowIso() }].slice(Number(q.get("offset") || 0), Number(q.get("offset") || 0) + Number(q.get("limit") || 5)));
  if (/^\/api\/admin\/notifications\/\d+\/read$/.test(path) && method === "POST") return json({ success: true });
  if (path === "/api/admin/finance/wallets" && method === "GET") {
    const page = Math.max(Number(q.get("page") || 1), 1);
    const limit = Math.min(Math.max(Number(q.get("limit") || 20), 1), 100);
    const search = String(q.get("search") || "").trim().toLowerCase();
    const onlyPositive = ["1", "true", "yes"].includes(String(q.get("onlyPositiveBalance") || "").toLowerCase());
    let rows = getWallets();
    if (search) {
      rows = rows.filter((row) => {
        return (
          String(row.technicianId).includes(search) ||
          String(row.technicianName || "").toLowerCase().includes(search) ||
          String(row.technicianEmail || "").toLowerCase().includes(search) ||
          String(row.upiId || "").toLowerCase().includes(search)
        );
      });
    }
    if (onlyPositive) {
      rows = rows.filter((row) => Number(row.withdrawableBalance || 0) > 0);
    }
    const total = rows.length;
    const offset = (page - 1) * limit;
    const pageRows = rows.slice(offset, offset + limit);
    return json({
      data: pageRows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  }
  if (path === "/api/admin/finance/payouts" && method === "GET") {
    const page = Math.max(Number(q.get("page") || 1), 1);
    const limit = Math.min(Math.max(Number(q.get("limit") || 20), 1), 100);
    const search = String(q.get("search") || "").trim().toLowerCase();
    let rows = getPayoutHistory();
    if (search) {
      rows = rows.filter((row) => {
        return (
          String(row.payoutReference || "").toLowerCase().includes(search) ||
          String(row.externalReference || "").toLowerCase().includes(search) ||
          String(row.technicianName || "").toLowerCase().includes(search) ||
          String(row.technicianId || "").includes(search)
        );
      });
    }
    rows = rows.sort((a, b) => {
      const timeA = new Date(a.createdAt || a.processedAt || 0).getTime();
      const timeB = new Date(b.createdAt || b.processedAt || 0).getTime();
      const safeA = Number.isFinite(timeA) ? timeA : 0;
      const safeB = Number.isFinite(timeB) ? timeB : 0;
      return safeB - safeA;
    });
    const total = rows.length;
    const offset = (page - 1) * limit;
    const pageRows = rows.slice(offset, offset + limit);
    return json({
      data: pageRows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  }
  if (path === "/api/admin/finance/payouts" && method === "POST") {
    const technicianId = Number(body.technicianId || 0);
    if (!Number.isFinite(technicianId) || technicianId <= 0) {
      return json({ error: "Invalid technician id." }, 400);
    }
    const wallets = getWallets();
    const walletIndex = wallets.findIndex((row) => Number(row.technicianId) === technicianId);
    if (walletIndex === -1) {
      return json({ error: "Technician not found." }, 404);
    }
    const wallet = wallets[walletIndex];
    const requestedAmount = body.amount == null || body.amount === "" ? null : Number(body.amount);
    const payoutAmount = requestedAmount == null ? Number(wallet.withdrawableBalance || 0) : Number(requestedAmount);
    if (!Number.isFinite(payoutAmount) || payoutAmount <= 0) {
      return json({ error: "No withdrawable balance available for payout." }, 409);
    }
    if (payoutAmount > Number(wallet.withdrawableBalance || 0)) {
      return json({ error: "Requested payout exceeds withdrawable balance." }, 409);
    }
    const idempotencyKey = String(body.idempotencyKey || "").trim();
    const payoutHistory = getPayoutHistory();
    if (idempotencyKey) {
      const existing = payoutHistory.find((row) => String(row.idempotencyKey || "") === idempotencyKey);
      if (existing) {
        return json({
          success: true,
          payoutId: existing.id,
          technicianId,
          amount: existing.amount,
          alreadyProcessed: true,
          idempotencyReused: true,
          wallet: {
            total_earned: wallet.totalEarned,
            withdrawable_balance: wallet.withdrawableBalance,
            total_paid_out: wallet.totalPaidOut,
            on_hold_balance: wallet.onHoldBalance,
            currency: wallet.currency,
          },
        });
      }
    }
    const now = nowIso();
    const payoutId = Date.now();
    const payoutReference = `PAYOUT-${payoutId}`;
    const nextWallet = {
      ...wallet,
      withdrawableBalance: Math.max(0, Number(wallet.withdrawableBalance || 0) - payoutAmount),
      totalPaidOut: Number(wallet.totalPaidOut || 0) + payoutAmount,
      lastTransactionAt: now,
      walletUpdatedAt: now,
    };
    wallets[walletIndex] = nextWallet;
    setWallets(wallets);

    const payoutRow = {
      id: payoutId,
      payoutReference,
      idempotencyKey: idempotencyKey || null,
      technicianId,
      technicianName: wallet.technicianName,
      upiId: wallet.upiId || null,
      amount: payoutAmount,
      currency: wallet.currency || "INR",
      status: "paid",
      payoutMethod: body.payoutMethod || "manual_upi",
      externalReference: body.externalReference || null,
      destinationReference: wallet.upiId || null,
      notes: body.notes || null,
      processedBy: "demo-admin",
      processedAt: now,
      createdAt: now,
    };
    setPayoutHistory([payoutRow, ...payoutHistory]);

    return json({
      success: true,
      payoutId,
      technicianId,
      amount: payoutAmount,
      alreadyProcessed: false,
      idempotencyReused: false,
      wallet: {
        total_earned: nextWallet.totalEarned,
        withdrawable_balance: nextWallet.withdrawableBalance,
        total_paid_out: nextWallet.totalPaidOut,
        on_hold_balance: nextWallet.onHoldBalance,
        currency: nextWallet.currency,
      },
    });
  }
  const refundHistoryMatch = path.match(/^\/api\/admin\/finance\/refunds\/(\d+)$/);
  if (refundHistoryMatch && method === "GET") {
    const paymentId = Number(refundHistoryMatch[1]);
    if (!Number.isFinite(paymentId) || paymentId <= 0) {
      return json({ error: "Invalid transaction id." }, 400);
    }
    const payment = mockPaymentById(paymentId);
    if (!payment) {
      return json({ error: "Transaction not found." }, 404);
    }
    const refunds = getRefunds().filter((row) => Number(row.payment_id) === paymentId);
    const refundedAmount = roundMoney(refunds.reduce((sum, row) => sum + Number(row.amount || 0), 0));
    const totalAmount = roundMoney(payment.totalAmount || 0);
    const remainingRefundable = roundMoney(Math.max(0, totalAmount - refundedAmount));
    const refundStatus =
      refundedAmount <= 0
        ? "none"
        : refundedAmount >= totalAmount
          ? "fully_refunded"
          : "partially_refunded";
    return json({
      paymentId,
      totalAmount,
      refundedAmount,
      remainingRefundable,
      refundStatus,
      paymentStatus: payment.paymentStatus,
      paymentMethod: payment.paymentMethod,
      paymentToTechnicianStatus: "pending",
      refunds: refunds.map((row) => ({
        id: Number(row.id),
        refundReference: row.refund_reference,
        idempotencyKey: row.idempotency_key || null,
        paymentId,
        serviceRequestId: row.service_request_id,
        technicianId: row.technician_id || null,
        walletTransactionId: row.wallet_transaction_id || null,
        amount: roundMoney(row.amount || 0),
        technicianAdjustmentAmount: roundMoney(row.technician_adjustment_amount || 0),
        status: row.status || "processed",
        reason: row.reason || null,
        externalReference: row.external_reference || null,
        requestedBy: row.requested_by || null,
        processedAt: row.processed_at || null,
        createdAt: row.created_at || null,
        metadata: row.metadata || null,
      })),
    });
  }
  const refundMatch = path.match(/^\/api\/admin\/finance\/refund\/(\d+)$/);
  if (refundMatch && method === "POST") {
    const paymentId = Number(refundMatch[1]);
    if (!Number.isFinite(paymentId) || paymentId <= 0) {
      return json({ error: "Invalid transaction id." }, 400);
    }
    const payment = mockPaymentById(paymentId);
    if (!payment) {
      return json({ error: "Transaction not found." }, 404);
    }
    const refunds = getRefunds();
    const idempotencyKey = String(body.idempotencyKey || "").trim();
    if (idempotencyKey) {
      const existing = refunds.find((row) => String(row.idempotency_key || "") === idempotencyKey);
      if (existing) {
        return json({
          success: true,
          alreadyProcessed: true,
          refundId: Number(existing.id),
          paymentId,
          refundedAmount: roundMoney(existing.amount || 0),
          totalRefundedAmount: null,
          refundStatus: existing.status || "processed",
          technicianAdjustmentAmount: roundMoney(existing.technician_adjustment_amount || 0),
          gatewayRefundId: existing.external_reference || null,
        });
      }
    }

    const amountInput = body.refundAmount == null || body.refundAmount === "" ? null : Number(body.refundAmount);
    if (amountInput != null && (!Number.isFinite(amountInput) || amountInput <= 0)) {
      return json({ error: "Invalid refund amount." }, 400);
    }

    const existingRefunds = refunds.filter((row) => Number(row.payment_id) === paymentId);
    const alreadyRefunded = roundMoney(existingRefunds.reduce((sum, row) => sum + Number(row.amount || 0), 0));
    const totalAmount = roundMoney(payment.totalAmount || 0);
    const remaining = roundMoney(Math.max(0, totalAmount - alreadyRefunded));
    const targetRefundAmount = amountInput == null ? remaining : roundMoney(amountInput);
    if (targetRefundAmount <= 0) {
      return json({ error: "Refund amount must be greater than zero." }, 409);
    }
    if (targetRefundAmount > remaining) {
      return json({ error: "Refund amount exceeds the remaining refundable amount." }, 409);
    }

    const now = nowIso();
    const refundId = Date.now();
    const refundReference = `REFUND-${refundId}`;
    const gatewayRefundId = `rf_${refundId}`;
    const record = {
      id: refundId,
      refund_reference: refundReference,
      idempotency_key: idempotencyKey || null,
      payment_id: paymentId,
      service_request_id: payment.request?.id || null,
      technician_id: payment.request?.technician_id || null,
      wallet_transaction_id: null,
      amount: targetRefundAmount,
      technician_adjustment_amount: 0,
      status: "processed",
      reason: String(body.reason || "").trim() || null,
      external_reference: gatewayRefundId,
      requested_by: "demo-admin",
      processed_at: now,
      created_at: now,
      metadata: { gateway: "razorpay" },
    };
    refunds.unshift(record);
    setRefunds(refunds);

    const nextRefundedAmount = roundMoney(alreadyRefunded + targetRefundAmount);
    const refundStatus = nextRefundedAmount >= totalAmount ? "fully_refunded" : "partially_refunded";
    if (payment.request) {
      upsertRequest({
        ...payment.request,
        payment_status: refundStatus === "fully_refunded" ? "refunded" : "partially_refunded",
      });
    }

    return json({
      success: true,
      refundId,
      paymentId,
      refundedAmount: targetRefundAmount,
      totalRefundedAmount: nextRefundedAmount,
      refundStatus,
      technicianAdjustmentAmount: 0,
      gatewayRefundId,
      alreadyProcessed: false,
    });
  }
  if (path === "/api/admin/finance/payout-queue/export" && method === "GET") {
    const wallets = getWallets().filter((row) => Number(row.withdrawableBalance || 0) > 0);
    const headers = [
      "technician_id",
      "technician_name",
      "technician_email",
      "upi_id",
      "currency",
      "withdrawable_balance",
      "total_earned",
      "total_paid_out",
      "last_transaction_at",
    ];
    const lines = [headers.join(",")];
    wallets.forEach((row) => {
      lines.push([
        row.technicianId,
        row.technicianName,
        row.technicianEmail,
        row.upiId || "",
        row.currency || "INR",
        row.withdrawableBalance,
        row.totalEarned,
        row.totalPaidOut,
        row.lastTransactionAt || "",
      ].join(","));
    });
    return new Response(`${lines.join("\n")}\n`, {
      status: 200,
      headers: { "Content-Type": "text/csv; charset=utf-8" },
    });
  }
  const adminTechnicianActivityMatch = path.match(/^\/api\/admin\/technician\/([^/]+)\/login-activity$/);
  if (adminTechnicianActivityMatch && method === "GET") {
    const requestedId = String(adminTechnicianActivityMatch[1] || "").trim();
    const technicians = getTechnicians();
    const technician =
      technicians.find((item) => String(item.id) === requestedId) ||
      technicians.find((item) => String(item.id).replace(/^tech-/i, "") === requestedId) ||
      technicians[0] ||
      null;
    if (!technician) {
      return json({ error: "Technician not found." }, 404);
    }
    const now = nowIso();
    const lastLoginAt = technician.last_login_at || null;
    const lastLogoutAt = technician.last_logout_at || null;
    const lastSeenAt = technician.last_seen_at || lastLogoutAt || lastLoginAt || null;
    const isLoggedIn = Boolean(technician.is_logged_in);

    return json({
      technician: {
        technicianId: Number(String(technician.id || "").replace(/[^\d]/g, "")) || 1,
        name: technician.name || "Technician",
        email: technician.email || "",
        approvalStatus: technician.verification_status === "verified" ? "approved" : "pending",
        availabilityStatus: technician.is_active ? "Online" : "Offline",
        loginStatus: isLoggedIn ? "Logged In" : "Logged Out",
        visibility: true,
        lastLoginAt,
        lastLogoutAt,
        lastSeenAt,
        inactivityAlertSentAt: technician.login_reminder_sent_at || null,
        currentSessionStartedAt: isLoggedIn ? lastLoginAt : null,
        currentSessionHours: 0,
        loggedInHours24h: 0,
        loggedInHours7d: 0,
        loggedInHoursTotal: 0,
      },
      sessions: lastLoginAt
        ? [
            {
              sessionId: 1,
              loginAt: lastLoginAt,
              lastSeenAt: lastSeenAt || now,
              logoutAt: lastLogoutAt,
              isActive: !lastLogoutAt && isLoggedIn,
              endedReason: lastLogoutAt ? "logout" : null,
              source: "demo",
              durationSeconds: 0,
              durationHours: 0,
              metadata: null,
              createdAt: lastLoginAt,
              updatedAt: lastSeenAt || now,
            },
          ]
        : [],
      alerts: technician.login_reminder_sent_at
        ? [
            {
              alertId: 1,
              alertType: "login_inactivity_reminder",
              status: "sent",
              message: "Demo mode reminder record.",
              sentAt: technician.login_reminder_sent_at,
              createdAt: technician.login_reminder_sent_at,
              metadata: null,
            },
          ]
        : [],
    });
  }

  if (path === "/api/technicians/list" && method === "GET") {
    const status = String(q.get("status") || "").toLowerCase();
    const normalized = status === "approved" ? "verified" : status;
    const technicians = getTechnicians();
    return json(normalized ? technicians.filter((item) => item.verification_status === normalized) : technicians);
  }
  if (path === "/api/technicians" && method === "GET") {
    const requestedCategories = String(q.get("category") || "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    const requestedRegion = String(q.get("region") || "").trim().toLowerCase();
    const requestedStatus = String(q.get("status") || "").trim().toLowerCase();

    const mapSpecialtyToCategory = (specialty: string): string => {
      const normalized = String(specialty || "").trim().toLowerCase();
      if (normalized.includes("tow")) return "towing";
      if (normalized.includes("battery")) return "battery_jumpstart";
      if (normalized.includes("fuel")) return "fuel_delivery";
      if (normalized.includes("lock")) return "lockout_assistance";
      if (normalized.includes("tyre") || normalized.includes("tire") || normalized.includes("puncture")) {
        return "tire_change";
      }
      return "";
    };

    const technicians = getTechnicians()
      .map((item) => {
        const categories = Array.isArray(item.specialties)
          ? item.specialties.map((specialty) => mapSpecialtyToCategory(specialty)).filter(Boolean)
          : [];
        const activeJobs = getRequests().filter(
          (request) =>
            String(request.technician_id || "") === String(item.id || "") &&
            ["assigned", "accepted", "en-route", "arrived", "in-progress", "awaiting_payment", "payment_pending"].includes(
              String(request.status || "").toLowerCase()
            )
        ).length;
        const statusLabel = !item.is_active ? "offline" : activeJobs > 0 ? "busy" : "online";

        return {
          id: Number(String(item.id || "").replace(/[^\d]/g, "")) || 0,
          name: item.name,
          category: categories[0] || "",
          categories,
          region: "Bengaluru",
          status: statusLabel,
        };
      })
      .filter((item) => item.id > 0)
      .filter((item) => (requestedCategories.length ? requestedCategories.some((category) => item.categories.includes(category)) : true))
      .filter((item) => (requestedRegion ? item.region.toLowerCase() === requestedRegion : true))
      .filter((item) => (requestedStatus ? item.status === requestedStatus : true));

    return json(technicians);
  }
  if (path === "/api/technicians/nearby" && method === "GET") {
    const lat = Number(q.get("lat") || 12.9716);
    const lng = Number(q.get("lng") || 77.5946);
    const data = getTechnicians()
      .filter((item) => item.verification_status === "verified")
      .map((item) => {
        const dx = Number(item.latitude || 12.9716) - lat;
        const dy = Number(item.longitude || 77.5946) - lng;
        const distance = Math.sqrt(dx * dx + dy * dy) * 111;
        return { ...item, distance: Number(distance.toFixed(2)), service_type: item.specialties?.[0] || "General", aiRecommended: Number(item.rating || 0) >= 4.7, price: Number(item.pricing?.towing || item.pricing?.puncture || 499), currency: "INR" };
      });
    return json(data);
  }
  if (path === "/api/technicians/login" && method === "POST") {
    const technicians = getTechnicians();
    const found =
      technicians.find((item) => String(item.phone || "").replace(/\D/g, "").slice(-10) === String(body.phone || "")) ||
      technicians[0];
    if (!found) return json({ error: "Not found" }, 404);
    const updated = technicians.map((item) =>
      String(item.id) === String(found.id)
        ? {
            ...item,
            is_logged_in: true,
            last_login_at: nowIso(),
            last_seen_at: nowIso(),
            login_reminder_sent_at: null,
          }
        : item
    );
    setTechnicians(updated);
    const technician = updated.find((item) => String(item.id) === String(found.id)) || found;
    return json({ token: DEMO_TECH_TOKEN, technician });
  }
  if (path === "/api/technicians/register" && method === "POST") return json({ token: DEMO_TECH_TOKEN, id: `tech-${Date.now()}`, name: body.name || "New Technician", email: body.email || "new@resqnow.app" });
  if (path === "/api/technicians/logout" && method === "POST") {
    const technicians = getTechnicians();
    if (technicians.length > 0) {
      technicians[0] = {
        ...technicians[0],
        is_logged_in: false,
        last_logout_at: nowIso(),
        last_seen_at: nowIso(),
      };
      setTechnicians(technicians);
    }
    return json({ success: true });
  }
  if (path === "/api/technicians/activity/heartbeat" && method === "POST") {
    const technicians = getTechnicians();
    if (technicians.length > 0) {
      technicians[0] = {
        ...technicians[0],
        is_logged_in: true,
        last_seen_at: nowIso(),
        last_login_at: technicians[0].last_login_at || nowIso(),
        login_reminder_sent_at: null,
      };
      setTechnicians(technicians);
    }
    return json({ success: true, seenAt: nowIso() });
  }
  if (path === "/api/technicians/me" && method === "GET") return json(getTechnicians()[0] || null);
  if (path === "/api/technicians/me/status" && method === "GET") return json({ is_active: true, success: true });
  if (path === "/api/technicians/me/status" && method === "PATCH") return json({ is_active: Boolean(body.active), success: true });
  if (path === "/api/technicians/me/settings" && method === "GET") return json(readStore("resqnow_mock_tech_settings", { appearance: { theme: "system" }, notifications: { email_notifications: true, push_notifications: true }, navigation: { mobile_bottom_nav_enabled: true, auto_hide_bottom_nav: true } }));
  if (path === "/api/technicians/me/settings" && (method === "PATCH" || method === "PUT")) {
    const current = readStore("resqnow_mock_tech_settings", { appearance: { theme: "system" }, notifications: { email_notifications: true, push_notifications: true }, navigation: { mobile_bottom_nav_enabled: true, auto_hide_bottom_nav: true } });
    const next = { ...current, ...body, appearance: { ...(current.appearance || {}), ...(body.appearance || {}) }, notifications: { ...(current.notifications || {}), ...(body.notifications || {}) }, navigation: { ...(current.navigation || {}), ...(body.navigation || {}) } };
    writeStore("resqnow_mock_tech_settings", next);
    return json({ settings: next, ...next });
  }
  if (path === "/api/technicians/dashboard-stats" && method === "GET") return json({ completedJobs: getRequests().filter((item) => ["completed", "paid"].includes(String(item.status).toLowerCase())).length, totalEarnings: getRequests().reduce((sum, item) => sum + Number(item.amount || 0), 0), todayEarnings: 0 });
  if (path === "/api/technicians/requests" && method === "GET") return json(getRequests().map(withTechnician));
  if (path === "/api/technicians/jobs/history" && method === "GET") return json(getRequests().filter((item) => ["completed", "paid", "cancelled"].includes(String(item.status).toLowerCase())).map(withTechnician));
  if (path === "/api/technicians/earnings-history" && method === "GET") return json([{ date: "Mon", amount: 1200 }, { date: "Tue", amount: 1800 }, { date: "Wed", amount: 900 }, { date: "Thu", amount: 2200 }, { date: "Fri", amount: 1500 }]);
  if (path === "/api/technicians/me/reviews" && method === "GET") return json([{ id: 1, rating: 5, comment: "Quick and professional service." }]);
  if (path === "/api/technicians/me/notifications" && method === "GET") return json([]);
  if (path === "/api/technicians/me/financials" && method === "GET") return json({ total_earnings: getRequests().reduce((sum, item) => sum + Number(item.amount || 0), 0), pending_dues: getMockPendingDues() });
  if (path === "/api/technicians/me/dues" && method === "GET") return json({ total: getMockPendingDues() });
  if (path === "/api/technicians/me/active-job" && method === "GET") return json(withTechnician(getRequests().find((item) => ["assigned", "accepted", "en-route", "arrived", "in-progress", "awaiting_payment", "payment_pending"].includes(String(item.status).toLowerCase())) || null));
  if (/^\/api\/technician\/active-job\/[^/]+$/.test(path) && method === "GET") return json(withTechnician(getRequests().find((item) => ["assigned", "accepted", "en-route", "arrived", "in-progress", "awaiting_payment", "payment_pending"].includes(String(item.status).toLowerCase())) || null));
  if (path === "/api/technicians/me/profile" && method === "PATCH") {
    const technicians = getTechnicians();
    const current = technicians[0];
    if (!current) return json({ error: "Technician not found." }, 404);

    const nextDocuments = {
      ...(current.documents && typeof current.documents === "object" ? current.documents : {}),
      ...(body.documents && typeof body.documents === "object" ? body.documents : {}),
    };
    if (body.profile_photo !== undefined) {
      nextDocuments.profile_photo = String(body.profile_photo || "").trim();
    }

    technicians[0] = {
      ...current,
      name: body.name !== undefined ? String(body.name || "").trim() : current.name,
      phone: body.phone !== undefined ? String(body.phone || "").trim() : current.phone,
      address: body.address !== undefined ? String(body.address || "").trim() : current.address,
      experience: body.experience !== undefined ? Number(body.experience || 0) : current.experience,
      serviceAreaRange:
        body.service_area_range !== undefined ? Number(body.service_area_range || 0) : current.serviceAreaRange,
      documents: nextDocuments,
    };
    setTechnicians(technicians);
    return json({ success: true, technician: technicians[0] });
  }
  if (path === "/api/technicians/me/payout-transactions" && method === "GET") return json([]);
  if (path === "/api/technicians/me/location" && method === "PATCH") return json({ success: true });
  if (path === "/api/technicians/me/pay-dues/order" && method === "POST") return json({ id: `order_dues_${Date.now()}`, amount: Math.round(getMockPendingDues() * 100), currency: "INR", key_id: import.meta.env.VITE_RAZORPAY_KEY_ID || "rzp_test_demo" });
  if ((path === "/api/technicians/me/pay-dues/verify" || path === "/api/technicians/me/verify-dues") && method === "POST") {
    setRequests(
      getRequests().map((item) => {
        const paymentDetails = resolveServiceRequestPaymentDetails(item);
        if (isRequestPaid(item) && paymentDetails.paymentMode === "cash") {
          return { ...item, is_settled: true };
        }
        return item;
      })
    );
    return json({ success: true, financials: { pending_dues: getMockPendingDues(), total_earnings: getRequests().reduce((sum, item) => sum + Number(item.amount || 0), 0) } });
  }
  if (path === "/api/technicians/me/pay-dues" && method === "POST") return json({ id: `order_dues_${Date.now()}`, amount: Math.round(getMockPendingDues() * 100), currency: "INR", key_id: import.meta.env.VITE_RAZORPAY_KEY_ID || "rzp_test_demo" });
  if (path === "/api/technicians/vehicles" && method === "GET") {
    const technician = getCurrentTechnician();
    if (!technician || String(technician.service_type || technician.role || "").toLowerCase() !== "towing") {
      return json({ error: "Fleet and team management is available only for towing technicians." }, 403);
    }
    return json(getCurrentTechnicianFleetVehicles());
  }
  if (path === "/api/technicians/vehicles" && method === "POST") {
    const technician = getCurrentTechnician();
    if (!technician || String(technician.service_type || technician.role || "").toLowerCase() !== "towing") {
      return json({ error: "Fleet and team management is available only for towing technicians." }, 403);
    }
    const vehicleType = String(body.vehicle_type || body.vehicleType || "").trim().toLowerCase();
    const vehicleNumber = String(body.vehicle_number || body.vehicleNumber || "").trim().toUpperCase();
    if (!vehicleType || !vehicleNumber) {
      return json({ error: "vehicle_type and vehicle_number are required." }, 400);
    }
    const vehicles = getTechnicianFleetVehicles();
    const duplicate = vehicles.find(
      (item) =>
        String(item.technician_id || "") === String(technician.id) &&
        String(item.vehicle_number || "").trim().toUpperCase() === vehicleNumber
    );
    if (duplicate) {
      return json({ error: "This vehicle number is already registered in your fleet." }, 409);
    }
    const nextId = Date.now();
    const nextVehicle = {
      id: nextId,
      vehicle_id: String(nextId),
      technician_id: technician.id,
      vehicle_type: vehicleType,
      vehicle_number: vehicleNumber,
      capacity: String(body.capacity || "").trim() || null,
      status: String(body.status || "available").trim().toLowerCase() || "available",
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    vehicles.unshift(nextVehicle);
    setTechnicianFleetVehicles(vehicles);
    return json(nextVehicle, 201);
  }
  const technicianVehicleMatch = path.match(/^\/api\/technicians\/vehicles\/([^/]+)$/);
  if (technicianVehicleMatch && method === "PATCH") {
    const vehicleId = String(technicianVehicleMatch[1] || "");
    const vehicles = getTechnicianFleetVehicles();
    const idx = vehicles.findIndex((item) => String(item.id) === vehicleId);
    if (idx < 0) return json({ error: "Fleet vehicle not found." }, 404);
    const nextVehicleNumber = body.vehicle_number ?? body.vehicleNumber;
    const normalizedVehicleNumber =
      nextVehicleNumber != null
        ? String(nextVehicleNumber).trim().toUpperCase()
        : String(vehicles[idx].vehicle_number || "").trim().toUpperCase();
    const duplicate = vehicles.find(
      (item, itemIdx) =>
        itemIdx !== idx &&
        String(item.technician_id || "") === String(vehicles[idx].technician_id || "") &&
        String(item.vehicle_number || "").trim().toUpperCase() === normalizedVehicleNumber
    );
    if (duplicate) {
      return json({ error: "This vehicle number is already registered in your fleet." }, 409);
    }
    vehicles[idx] = {
      ...vehicles[idx],
      vehicle_type:
        body.vehicle_type != null || body.vehicleType != null
          ? String(body.vehicle_type || body.vehicleType || "").trim().toLowerCase()
          : vehicles[idx].vehicle_type,
      vehicle_number: normalizedVehicleNumber,
      capacity:
        body.capacity !== undefined ? String(body.capacity || "").trim() || null : vehicles[idx].capacity || null,
      status:
        body.status !== undefined
          ? String(body.status || "available").trim().toLowerCase() || "available"
          : vehicles[idx].status,
      updated_at: nowIso(),
    };
    setTechnicianFleetVehicles(vehicles);
    return json(vehicles[idx]);
  }
  if (technicianVehicleMatch && method === "DELETE") {
    const vehicleId = String(technicianVehicleMatch[1] || "");
    const vehicles = getTechnicianFleetVehicles();
    const exists = vehicles.some((item) => String(item.id) === vehicleId);
    if (!exists) return json({ error: "Fleet vehicle not found." }, 404);
    setTechnicianFleetVehicles(vehicles.filter((item) => String(item.id) !== vehicleId));
    setTechnicianEmployees(
      getTechnicianEmployees().map((item) =>
        String(item.assigned_vehicle_id || "") === vehicleId
          ? { ...item, assigned_vehicle_id: null, updated_at: nowIso() }
          : item
      )
    );
    return json({ success: true });
  }
  if (path === "/api/technicians/employees" && method === "GET") {
    const technician = getCurrentTechnician();
    if (!technician || String(technician.service_type || technician.role || "").toLowerCase() !== "towing") {
      return json({ error: "Fleet and team management is available only for towing technicians." }, 403);
    }
    return json(getCurrentTechnicianEmployees().map(withAssignedVehicle));
  }
  if (path === "/api/technicians/employees" && method === "POST") {
    const technician = getCurrentTechnician();
    if (!technician || String(technician.service_type || technician.role || "").toLowerCase() !== "towing") {
      return json({ error: "Fleet and team management is available only for towing technicians." }, 403);
    }
    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    const role = String(body.role || "driver").trim().toLowerCase() || "driver";
    const assignedVehicleId = body.assigned_vehicle == null || body.assigned_vehicle === "" ? null : String(body.assigned_vehicle);
    if (!name || !phone) {
      return json({ error: "name and phone are required." }, 400);
    }
    if (assignedVehicleId) {
      const vehicleExists = getCurrentTechnicianFleetVehicles().some(
        (item) => String(item.id) === assignedVehicleId
      );
      if (!vehicleExists) {
        return json({ error: "assigned_vehicle must belong to your fleet." }, 400);
      }
    }
    const nextId = Date.now();
    const employees = getTechnicianEmployees();
    const nextEmployee = {
      id: nextId,
      employee_id: String(nextId),
      technician_id: technician.id,
      name,
      phone,
      role,
      status: String(body.status || "active").trim().toLowerCase() || "active",
      assigned_vehicle_id: assignedVehicleId,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    employees.unshift(nextEmployee);
    setTechnicianEmployees(employees);
    return json(withAssignedVehicle(nextEmployee), 201);
  }
  const technicianEmployeeMatch = path.match(/^\/api\/technicians\/employees\/([^/]+)$/);
  if (technicianEmployeeMatch && method === "PATCH") {
    const employeeId = String(technicianEmployeeMatch[1] || "");
    const employees = getTechnicianEmployees();
    const idx = employees.findIndex((item) => String(item.id) === employeeId);
    if (idx < 0) return json({ error: "Team member not found." }, 404);
    const nextAssignedVehicleId =
      body.assigned_vehicle !== undefined
        ? body.assigned_vehicle == null || body.assigned_vehicle === ""
          ? null
          : String(body.assigned_vehicle)
        : employees[idx].assigned_vehicle_id != null
          ? String(employees[idx].assigned_vehicle_id)
          : null;
    if (nextAssignedVehicleId) {
      const vehicleExists = getCurrentTechnicianFleetVehicles().some(
        (item) => String(item.id) === nextAssignedVehicleId
      );
      if (!vehicleExists) {
        return json({ error: "assigned_vehicle must belong to your fleet." }, 400);
      }
    }
    employees[idx] = {
      ...employees[idx],
      name: body.name !== undefined ? String(body.name || "").trim() : employees[idx].name,
      phone: body.phone !== undefined ? String(body.phone || "").trim() : employees[idx].phone,
      role: body.role !== undefined ? String(body.role || "driver").trim().toLowerCase() || "driver" : employees[idx].role,
      status:
        body.status !== undefined ? String(body.status || "active").trim().toLowerCase() || "active" : employees[idx].status,
      assigned_vehicle_id: nextAssignedVehicleId,
      updated_at: nowIso(),
    };
    setTechnicianEmployees(employees);
    return json(withAssignedVehicle(employees[idx]));
  }
  if (technicianEmployeeMatch && method === "DELETE") {
    const employeeId = String(technicianEmployeeMatch[1] || "");
    const employees = getTechnicianEmployees();
    const exists = employees.some((item) => String(item.id) === employeeId);
    if (!exists) return json({ error: "Team member not found." }, 404);
    setTechnicianEmployees(employees.filter((item) => String(item.id) !== employeeId));
    return json({ success: true });
  }

  if (path === "/api/pricing/towing-estimate" && method === "POST") return json(buildMockTowingEstimate(body));

  if (path === "/api/service-requests" && method === "GET") return json(getRequests().map(withTechnician));
  if (path === "/api/service-requests" && method === "POST") {
    const id = `req-${Date.now()}`;
    const isTowing = String(body.service_type || "").toLowerCase().includes("towing");
    const estimate = isTowing ? buildMockTowingEstimate({
      ...body,
      pickupAddress: body.address,
      pickupLat: body.location_lat,
      pickupLng: body.location_lng,
    }) : null;
    const pricingBreakdown = body.pricingBreakdown || estimate?.pricingBreakdown || estimate?.quote?.pricing_breakdown || null;
    const baseAmount = Number(pricingBreakdown?.base_amount || body.amount || 500);
    const request = {
      id,
      isTowing,
      service_type: body.service_type || "other",
      vehicle_type: body.vehicle_type || "car",
      vehicle_model: body.vehicle_model || "Vehicle",
      address: body.address || "Demo address",
      drop_address: body.dropAddress || body.dropLocation || estimate?.quote?.drop?.address || null,
      drop_latitude: Number(body.dropLat || estimate?.quote?.drop?.lat || 0) || null,
      drop_longitude: Number(body.dropLng || estimate?.quote?.drop?.lng || 0) || null,
      route_distance_km: Number(body.distanceKm || estimate?.distanceKm || 0) || null,
      estimated_duration: Number(body.estimatedDuration || estimate?.estimatedDuration || 0) || null,
      pricing_breakdown_json: pricingBreakdown,
      pricingBreakdown,
      estimated_price: Number(body.finalEstimatedPrice || estimate?.finalEstimatedPrice || 0) || null,
      final_price: Number(body.finalEstimatedPrice || estimate?.finalEstimatedPrice || 0) || null,
      status: "pending",
      payment_status: "pending",
      amount: baseAmount,
      service_charge: baseAmount,
      location_lat: Number(body.location_lat || 12.9716),
      location_lng: Number(body.location_lng || 77.5946),
      technician_id: body.technician_id || null,
      has_review: false,
      created_at: nowIso(),
      updated_at: nowIso()
    };
    upsertRequest(request);
    return json(request);
  }
  const requestIdMatch = path.match(/^\/api\/service-requests\/([^/]+)$/);
  if (requestIdMatch && method === "GET") return requestById(requestIdMatch[1]) ? json(withTechnician(requestById(requestIdMatch[1]))) : json({ error: "Not found" }, 404);
  const requestAcceptMatch = path.match(/^\/api\/service-requests\/([^/]+)\/accept$/);
  if (requestAcceptMatch && method === "POST") {
    const req = requestById(requestAcceptMatch[1]);
    if (!req) return json({ error: "Not found" }, 404);
    const next = { ...req, status: "accepted", technician_id: req.technician_id || getTechnicians()[0]?.id || null };
    upsertRequest(next);
    return json({ success: true, request: withTechnician(next) });
  }
  if (path === "/api/jobs/accept" && method === "POST") {
    const jobId = String(body.jobId || body.requestId || body.id || "");
    const req = requestById(jobId);
    if (!req) return json({ error: "Not found" }, 404);
    const next = { ...req, status: "accepted", technician_id: req.technician_id || getTechnicians()[0]?.id || null };
    upsertRequest(next);
    return json({ success: true, request: withTechnician(next) });
  }
  const acceptanceMatch = path.match(/^\/api\/jobs\/([^/]+)\/acceptance$/);
  if (acceptanceMatch && method === "GET") {
    const req = requestById(decodeURIComponent(acceptanceMatch[1]));
    if (!req) return json({ state: "closed" }, 404);
    const technician = readStore<AnyRecord | null>("resqnow_technician", null);
    if (["cancelled", "completed", "paid", "closed", "rejected", "expired"].includes(req.status)) return json({ state: "closed" });
    if (req.technician_id && String(req.technician_id) !== String(technician?.id)) return json({ state: "taken" });
    if (req.technician_id && !["assigned", "pending"].includes(req.status)) return json({ state: "accepted", job: withTechnician(req) });
    return json({ state: "available" });
  }
  const requestStatusMatch = path.match(/^\/api\/service-requests\/([^/]+)\/(technician-status|status)$/);
  if (requestStatusMatch && method === "PATCH") {
    const req = requestById(requestStatusMatch[1]);
    if (!req) return json({ error: "Not found" }, 404);
    const requested = String(body.status || req.status).trim().toLowerCase();
    const technicianUpdate = requestStatusMatch[2] === 'technician-status';
    const status = technicianUpdate && requested === 'completed'
      ? (req.isTowing ? 'service_completed' : 'awaiting_payment')
      : technicianUpdate && req.isTowing && ['paid', 'job-closed', 'job_closed'].includes(requested) ? 'closed' : requested;
    if (technicianUpdate) {
      if (!req.isTowing && ['paid', 'closed'].includes(status)) {
        return json({ error: 'Use online verification or cash receipt confirmation to confirm payment.' }, 409);
      }
      if (status === 'closed') {
        const paid = ['paid', 'completed'].includes(String(req.payment_status || '').trim().toLowerCase());
        const receipt = req.cash_payment_receipt && typeof req.cash_payment_receipt === 'object'
          ? req.cash_payment_receipt as AnyRecord : null;
        const online = req.demo_payment_confirmation && typeof req.demo_payment_confirmation === 'object'
          ? req.demo_payment_confirmation as AnyRecord : null;
        const hasReceipt = req.payment_method === 'cash' && receipt?.technicianId === String(req.technician_id) && !!receipt?.receivedAt;
        const hasOnline = req.payment_method === 'razorpay' && online?.requestId === req.id &&
          online?.userId === req.user_id && online?.technicianId === req.technician_id;
        if (!paid || (!hasReceipt && !hasOnline) || !['payment_pending', 'awaiting_payment', 'closed'].includes(req.status)) {
          return json({ error: 'A confirmed payment is required before closing this job.' }, 409);
        }
      }
    }
    const next = { ...req, status, payment_status: technicianUpdate ? req.payment_status
      : status === "paid" || status === "completed" ? "completed" : req.payment_status };
    upsertRequest(next);
    return json({ success: true, request: withTechnician(next) });
  }
  const requestCancelMatch = path.match(/^\/api\/service-requests\/([^/]+)\/cancel$/);
  if (requestCancelMatch && method === "PATCH") {
    const req = requestById(requestCancelMatch[1]);
    if (!req) return json({ error: "Not found" }, 404);
    const next = {
      ...req,
      status: "cancelled",
      cancellation_reason: String(body.reason || "").trim() || null,
      cancelled_at: nowIso(),
    };
    upsertRequest(next);
    return json({ success: true, request: withTechnician(next) });
  }
  const requestInvoiceMatch = path.match(/^\/api\/service-requests\/([^/]+)\/invoice$/);
  if (requestInvoiceMatch && method === "GET") {
    const req = requestById(requestInvoiceMatch[1]);
    return json({ id: `invoice_${requestInvoiceMatch[1]}`, request_id: requestInvoiceMatch[1], amount: Number(req?.amount || 0), service_charge: Number(req?.service_charge || req?.amount || 0), tax: 0, total: Number(req?.amount || 0), created_at: nowIso() });
  }

  if (path === "/api/vehicles" && method === "GET") return json(getVehicles());
  if (path === "/api/vehicles" && method === "POST") {
    const vehicles = getVehicles();
    vehicles.push({ id: vehicles.length + 1, type: body.type || "car", make: body.make || "Demo", model: body.model || "Model", license_plate: body.license_plate || "", status: "ready" });
    setVehicles(vehicles);
    return json(vehicles[vehicles.length - 1]);
  }
  const vehicleDeleteMatch = path.match(/^\/api\/vehicles\/(\d+)$/);
  if (vehicleDeleteMatch && method === "DELETE") {
    setVehicles(getVehicles().filter((item) => Number(item.id) !== Number(vehicleDeleteMatch[1])));
    return json({ success: true });
  }

  if (path === "/api/payments/config" && method === "GET") return json(MOCK_PRICING_CONFIG);
  if (path === "/api/payments/quote" && method === "POST") {
    const request = requestById(String(body.requestId || ""));
    if (!request) return json({ error: "Request not found" }, 404);
    if (isRequestPaid(request)) return json({ error: "Request already paid" }, 409);
    const quote = buildMockPaymentQuote(request, body.couponCode, {
      preserveExistingApplied: body.preserveExistingApplied !== false,
      paymentMode: normalizeServiceRequestPaymentMode(body.paymentMode, "cash"),
    });
    return json({ success: true, request_id: request.id, ...quote });
  }
  if (path === "/api/payments/create-service-order" && method === "POST") {
    return json(
      {
        error: "Deprecated endpoint. Use /api/payments/create-order with requestId.",
        deprecated: true,
        replacement: "/api/payments/create-order",
      },
      410
    );
  }
  if (path === "/api/payments/create-order" && method === "POST") {
    const request = requestById(String(body.requestId || ""));
    if (!request) return json({ error: "Request not found" }, 404);
    if (isRequestPaid(request)) return json({ error: "Request already paid" }, 409);

    const quote = buildMockPaymentQuote(request, body.couponCode, { preserveExistingApplied: false, paymentMode: "upi" });
    if (String(body.couponCode || "").trim() && !quote.coupon.is_applied) {
      return json({ error: quote.coupon.reason || "Coupon could not be applied.", coupon: quote.coupon }, 400);
    }

    upsertRequest({
      ...request,
      applied_coupon_code: quote.coupon.applied_coupon_code,
      applied_discount_percent: quote.coupon.is_applied ? quote.coupon.discount_percent : 0,
      applied_discount_amount: quote.breakdown.discount_amount,
      payment_method: "razorpay",
      payment_status: "pending",
      is_settled: true,
    });

    const orderId = `order_${Date.now()}`;
    return json({
      id: orderId,
      order_id: orderId,
      amount: Math.round(Number(quote.breakdown.total_amount || 0) * 100),
      currency: quote.breakdown.currency || "INR",
      key_id: import.meta.env.VITE_RAZORPAY_KEY_ID || "rzp_test_demo",
      success: true,
      base_amount: quote.breakdown.base_amount,
      original_platform_fee: quote.breakdown.original_platform_fee,
      discount_amount: quote.breakdown.discount_amount,
      platform_fee: quote.breakdown.platform_fee,
      payment_fee_percent: quote.breakdown.payment_fee_percent,
      payment_fee: quote.breakdown.payment_fee,
      razorpay_fee: quote.breakdown.razorpay_fee,
      platform_fee_percent: quote.breakdown.platform_fee_percent,
      total_amount: quote.breakdown.total_amount,
      final_amount: quote.breakdown.final_amount,
      coupon: quote.coupon,
    });
  }
  if (path === "/api/payments/create-subscription-order" && method === "POST") return json({ id: `order_${Date.now()}`, order_id: `order_${Date.now()}`, amount: 9900, currency: "INR", key_id: import.meta.env.VITE_RAZORPAY_KEY_ID || "rzp_test_demo", success: true, total_amount: 99 });
  if (path === "/api/payments/verify-subscription-payment" && method === "POST") {
    const plan = MOCK_PRICING_CONFIG.subscription_plans.find(item => item.id === body.planId && item.active !== false);
    if (!plan) return json({ error: 'Unknown subscription plan' }, 400);
    ensureUserProfile({ subscription: plan.id });
    return json({ success: true });
  }
  if (path === "/api/payments/confirm" && method === "POST") {
    const req = requestById(String(body.requestId || ""));
    const next = req ? { ...req, status: req.isTowing ? 'payment_pending' : 'completed', payment_status: 'completed',
      payment_method: 'razorpay', is_settled: true, demo_payment_confirmation: {
        requestId: req.id, userId: req.user_id, technicianId: req.technician_id, receivedAt: nowIso(),
      } } : null;
    if (next) upsertRequest(next);
    return json({ success: true, request: next ? withTechnician(next) : undefined });
  }
  const cashPayable = (request: AnyRecord) => (request.isTowing
    ? ['service_completed', 'payment_pending', 'awaiting_payment'] : ['awaiting_payment', 'payment_pending']).includes(request.status);
  if (path === "/api/payments/cash" && method === "POST") {
    const request = requestById(String(body.requestId || ""));
    if (!request) return json({ error: "Request not found" }, 404);
    if (!getUserToken() || String(request.user_id) !== String(ensureUserProfile().id)) return json({ error: 'Forbidden' },403);
    if (isRequestPaid(request)) return request.payment_method === 'cash'
      ? json({ success: true, alreadyPaid: true, request }) : json({ error: 'Already settled online' },409);
    if (!cashPayable(request)) return json({ error: 'Cash is available after service completion', code: 'CASH_STAGE_NOT_PAYABLE' },409);
    const quote = buildMockPaymentQuote(request, body.couponCode, { preserveExistingApplied: false, paymentMode: "cash" });
    if (String(body.couponCode || "").trim() && !quote.coupon.is_applied) return json({ error: quote.coupon.reason, coupon: quote.coupon },400);
    const intent = { intentId: crypto.randomUUID(), technicianId: String(request.technician_id),
      amountPaise: Math.round(quote.breakdown.total_amount * 100), currency: quote.breakdown.currency };
    const next = { ...request, payment_method: 'cash', cash_payment_intent: intent,
      applied_coupon_code: quote.coupon.applied_coupon_code, applied_discount_percent: quote.coupon.is_applied ? quote.coupon.discount_percent : 0,
      applied_discount_amount: quote.breakdown.discount_amount };
    upsertRequest(next);
    return json({ success: true, pendingReceipt: true, cash_intent: intent, request: withTechnician(next) });
  }
  if (path === '/api/payments/cash/confirm' && method === 'POST') {
    const technician = readStore<AnyRecord | null>('resqnow_technician',null);
    const techToken = getTechnicianToken();
    if (!techToken || requestHeaders.get('Authorization') !== `Bearer ${techToken}`) return json({ error: 'Forbidden' },403);
    const request = requestById(String(body.requestId || ''));
    if (!request || String(request.technician_id) !== String(technician?.id)) return json({ error: 'Request not assigned to you' },404);
    const rawIntent = request.cash_payment_intent;
    const intent = rawIntent && typeof rawIntent === 'object' ? rawIntent as AnyRecord : null;
    if (body.received !== true) return json({ error: 'Confirm receipt of the full cash amount' },400);
    if (!intent || typeof intent.intentId !== 'string' || !Number.isSafeInteger(intent.amountPaise) || intent.amountPaise <= 0 ||
        !/^[A-Z]{3}$/.test(intent.currency) || intent.technicianId !== String(technician?.id) || body.intentId !== intent.intentId ||
        body.amountPaise !== intent.amountPaise || body.currency !== intent.currency || request.payment_method !== 'cash') return json({ error: 'Cash details changed' },409);
    if (isRequestPaid(request)) return json({ success: true, alreadyPaid: true, request: withTechnician(request) });
    if (!cashPayable(request)) return json({ error: 'Service is not finished' },409);
    const next = { ...request, status: request.isTowing ? request.status : 'completed', payment_status: 'paid', is_settled: false,
      cash_payment_receipt: { ...intent, receivedAt: nowIso() } };
    upsertRequest(next); return json({ success: true, request: withTechnician(next) });
  }
  if (path === "/api/payments/diagnostics/overview" && method === "GET") return json({ records: getRequests().map((item, idx) => ({ payment_id: idx + 1, service_request_id: item.id, payment_method: "online", payment_row_status: "captured", payment_total_amount: Number(item.amount || 0), platform_fee: 0, technician_amount: Number(item.amount || 0), is_settled: 1, payment_created_at: item.updated_at || item.created_at, request_status: item.status, request_payment_status: item.payment_status, customer_name: "Demo User", customer_email: "demo@resqnow.app", technician_name: withTechnician(item).technician?.name || "Rapid Auto Care", checks: { request_paid_consistent: true, payment_method_consistent: true } })), stats: { total_payments: getRequests().length, completed_payments: getRequests().length, cash_payments: 0, online_payments: getRequests().length } });
  if (/^\/api\/payments\/diagnostics\/request\/.+$/.test(path) && method === "GET") return json({ request: { id: path.split("/").pop(), status: "paid", payment_status: "completed" }, payments: [{ id: "pay_demo", amount: 699 }], invoices: [{ id: "inv_demo", total: 699 }], checks: { request_paid_consistent: true, payment_method_consistent: true } });

  if (path === "/api/upload" && method === "POST") return json({ url: "/placeholder.svg" });
  if (path === "/api/public/stats" && method === "GET") return json({ error: "Live telemetry requires a configured backend API." }, 503);
  if (path === "/api/public/android-app/status" && method === "GET") {
    return json({
      available: false,
      apkPath: null,
      fileName: null,
      fileSize: null,
      modifiedAt: null,
      downloadUrl: "/api/public/android-app/download",
      source: null,
      releaseDir: null,
      error: "Android app package is not available in frontend-only demo mode.",
    });
  }
  if (path === "/api/public/android-app/download" && (method === "GET" || method === "HEAD")) {
    return json({ error: "Android app package is not available in frontend-only demo mode." }, 404);
  }
    if (path === "/api/public/contact" && method === "POST") return json({ success: true, message: "Message received (demo mode)." });
  if ((path === "/api/public/location-search" || path === "/api/location-search") && method === "GET") {
    const query = String(q.get("q") || q.get("query") || "Coimbatore").trim();
    const known: Record<string, [number, number, string]> = {
      "lotus hyundai coimbatore": [11.0168, 76.9558, "Lotus Hyundai, Coimbatore, Tamil Nadu"],
      "fun republic mall": [11.0247, 76.9966, "Fun Republic Mall, Peelamedu, Coimbatore"],
      airport: [11.0298, 77.0434, "Coimbatore International Airport, Tamil Nadu"],
      codissia: [11.0535, 77.0265, "CODISSIA Trade Fair Complex, Coimbatore"],
      gandhipuram: [11.0183, 76.9676, "Gandhipuram, Coimbatore, Tamil Nadu"],
      saravanampatti: [11.0754, 76.9997, "Saravanampatti, Coimbatore, Tamil Nadu"],
    };
    const matchKey = Object.keys(known).find((key) => query.toLowerCase().includes(key));
    const [lat, lng, address] = known[matchKey || "gandhipuram"];
    return json({
      provider: "mock-osm",
      query,
      results: [
        {
          id: `mock-${matchKey || "coimbatore"}`,
          label: address,
          name: address.split(",")[0],
          address,
          lat,
          lng,
          provider: "mock-osm",
        },
      ],
      cached: false,
    });
  }
  if ((path === "/api/public/route" || path === "/api/route") && method === "GET") {
    const rawPoints = String(q.get("points") || "");
    const points = rawPoints.split(";").map((item) => {
      const [lat, lng] = item.split(",").map(Number);
      return { lat, lng };
    }).filter((point) => Number.isFinite(point.lat) && Number.isFinite(point.lng));
    const pickup = points[0] || { lat: 11.0183, lng: 76.9676 };
    const drop = points[points.length - 1] || { lat: 11.0298, lng: 77.0434 };
    const distanceKm = roundMoney(Math.max(1, haversineKm(pickup, drop) * 1.28));
    const durationMinutes = Math.max(5, Math.round((distanceKm / 28) * 60));
    const polyline = [
      [pickup.lat, pickup.lng],
      [roundMoney((pickup.lat + drop.lat) / 2 + 0.01), roundMoney((pickup.lng + drop.lng) / 2 - 0.01)],
      [drop.lat, drop.lng],
    ];
    return json({
      provider: "mock-osm",
      source: "demo_route",
      distanceKm,
      distance_km: distanceKm,
      durationMinutes,
      estimatedDuration: durationMinutes,
      estimated_duration: durationMinutes,
      polyline,
      geometry: { type: "LineString", coordinates: polyline.map(([lat, lng]) => [lng, lat]) },
    });
  }
  if ((path === "/api/public/reverse-geocode" || path === "/api/reverse-geocode") && method === "GET") return json({ display_name: `Demo Location (${Number(q.get("lat") || 12.9716).toFixed(4)}, ${Number(q.get("lng") || 77.5946).toFixed(4)}), Bengaluru, Karnataka`, address: { suburb: "Indiranagar", city: "Bengaluru", district: "Bengaluru Urban", state: "Karnataka", postcode: "560038" } });
  if (path === "/api/chatbot/message" && method === "POST") return json({ text: "Demo mode: backend chatbot is disconnected, but UI remains fully usable." });

  return json({ success: true });
};

const LIVE_BACKEND_ONLY_PATHS = new Set(["/api/public/stats"]);
const LIVE_BACKEND_ONLY_API_BASE_URL = API_BASE_URL || DEFAULT_API_BASE_URL;

let fetchPatched = false;
const installMockFetch = () => {
  if (!FRONTEND_ONLY_MODE || !isBrowser || fetchPatched) return;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url, runtimeOrigin());
    if (!url.pathname.startsWith("/api/")) return nativeFetch(input, init);
    if (LIVE_BACKEND_ONLY_PATHS.has(url.pathname)) {
      return nativeFetch(`${LIVE_BACKEND_ONLY_API_BASE_URL}${url.pathname}${url.search}`, init);
    }
    const method = (init?.method || (input instanceof Request ? input.method : "GET") || "GET").toUpperCase();
    const body = await parseBody(input, init);
    return mockApi(url, method, body, new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)));
  };
  fetchPatched = true;
};

const parseBody = async (input: RequestInfo | URL, init?: RequestInit): Promise<AnyRecord> => {
  if (typeof init?.body === "string") return parseJsonBody(init.body);
  if (init?.body instanceof FormData) return {};
  if (init?.body && typeof init.body === "object") return init.body as AnyRecord;
  if (input instanceof Request && input.method !== "GET" && input.method !== "HEAD") {
    try {
      const raw = await input.clone().text();
      return parseJsonBody(raw);
    } catch {
      return {};
    }
  }
  return {};
};

installMockFetch();

export function getRequiredApiBaseUrl(): string {
  if (API_BASE_URL) return API_BASE_URL;
  if (FRONTEND_ONLY_MODE) return runtimeOrigin();
  return DEFAULT_API_BASE_URL;
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = getRequiredApiBaseUrl();
  if (!API_BASE_URL && FRONTEND_ONLY_MODE) return normalizedPath;
  return `${base}${normalizedPath}`;
}

export function getTechnicianToken(): string | null {
  if (!isBrowser) return null;
  return localStorage.getItem("resqnow_technician_token");
}

export function getAdminToken(): string | null {
  if (!isBrowser) return null;
  return localStorage.getItem("resqnow_admin_token");
}

export async function apiFetch(
  path: string,
  options: RequestInit & { admin?: boolean; technician?: boolean } = {}
): Promise<Response> {
  const { admin, technician, headers = {}, ...rest } = options;
  const h = new Headers(headers);
  const method = String(rest.method || "GET").trim().toUpperCase();
  const hasRequestBody = rest.body != null && method !== "GET" && method !== "HEAD";

  if (hasRequestBody && !(rest.body instanceof FormData) && !h.has("Content-Type")) {
    h.set("Content-Type", "application/json");
  }

  if (admin) {
    const token = getAdminToken();
    if (token) h.set("Authorization", `Bearer ${token}`);
  } else if (technician) {
    const token = getTechnicianToken();
    if (token) h.set("Authorization", `Bearer ${token}`);
  } else {
    const token = getUserToken();
    if (token) h.set("Authorization", `Bearer ${token}`);
  }

  try {
    const response = await fetch(apiUrl(path), { ...rest, headers: h });
    // An admin call refused for an ended sign-in sends the portal back to the sign-in page.
    if (admin && response.status === 401 && path !== "/api/admin/login") announceAdminSessionEnded();
    return response;
  } catch (networkError) {
    const errorName =
      typeof networkError === "object" && networkError !== null && "name" in networkError
        ? String((networkError as { name?: unknown }).name || "")
        : "";
    if (errorName !== "AbortError") {
      console.error("[apiFetch] network failure for", path, networkError);
    }
    throw networkError;
  }
}

export async function readJsonSafely<T = AnyRecord>(response: Response): Promise<T | null> {
  if (!response) return null;

  try {
    const raw = await response.text();
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setTechnicianToken(token: string | null) {
  if (!isBrowser) return;
  if (token) localStorage.setItem("resqnow_technician_token", token);
  else localStorage.removeItem("resqnow_technician_token");
}

export function setAdminToken(token: string | null) {
  if (!isBrowser) return;
  if (token) localStorage.setItem("resqnow_admin_token", token);
  else localStorage.removeItem("resqnow_admin_token");
}

export function getUserToken(): string | null {
  if (!isBrowser) return null;
  return localStorage.getItem("resqnow_user_token");
}

export function setUserToken(token: string | null) {
  if (!isBrowser) return;
  if (token) localStorage.setItem("resqnow_user_token", token);
  else localStorage.removeItem("resqnow_user_token");
}

export function getUserProfile(): { id: string; name: string; email: string } | null {
  if (!isBrowser) return null;
  try {
    const raw = localStorage.getItem("resqnow_user_profile");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.id !== "undefined" && parsed.name && parsed.email ? parsed : null;
  } catch {
    return null;
  }
}

export function setUserProfile(profile: { id: string; name: string; email: string } | null) {
  if (!isBrowser) return;
  if (profile) localStorage.setItem("resqnow_user_profile", JSON.stringify(profile));
  else localStorage.removeItem("resqnow_user_profile");
}
