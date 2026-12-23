import { useCallback, useEffect, useRef, useState } from "react";
import { useGeolocation } from "@/hooks/useGeolocation";
import { indianMobile } from "@/lib/profileChecks";
import { ServiceRequestFormData } from "@/components/service-request/types";
import { apiFetch } from "@/lib/api";
import { searchLocations } from "@/lib/geo";
import { geocodeAddressWithGoogle, reverseGeocodeWithGoogle } from "@/lib/googlePlaces";
import { toast } from "sonner";
import { readRequestDraft, writeRequestDraft } from "@/lib/requestDrafts";

type UnifiedRequestFlowOptions = {
  serviceId?: string;
  vehicleType: "car" | "bike" | "commercial" | "ev";
  /** From requestDraftKey(): one signed-in account's draft. Null saves nothing. */
  storageKey: string | null;
  resetRequested?: boolean;
  user?: { name?: string; email?: string; phone?: string; id?: number | string } | null;
  navigate: (path: string, options?: { state?: unknown }) => void;
  updateProfile?: (payload: { phone?: string }) => Promise<unknown>;
  createInitialFormData: (techId: string | null) => ServiceRequestFormData;
  validateStep1: (formData: ServiceRequestFormData) => boolean;
  buildVehicleModel: (formData: ServiceRequestFormData) => string;
  /** When given, its result is the whole description (empty lets the server write one from the answers). */
  buildDescription?: (formData: ServiceRequestFormData, serviceId?: string) => string;
  /** More fields for POST /api/service-requests (vehicle_brand, vehicle_subtype, details). */
  buildRequestExtras?: (formData: ServiceRequestFormData) => Record<string, unknown>;
  /** More fields for the towing fare preview (vehicleSubtype, canRoll), and the key that changes when they do. */
  buildEstimateExtras?: (formData: ServiceRequestFormData) => Record<string, unknown>;
  /** Runs after the request is created, before moving to tracking (e.g. saving the vehicle to My garage). */
  onSubmitted?: (formData: ServiceRequestFormData) => Promise<unknown> | void;
  successTitle?: string;
  successDescription?: string;
  allowDirectTechnician?: boolean;
};

const isTowingServiceId = (value?: string | null) => {
  const normalized = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^(car|bike|ev|commercial)-/, "")
    .replace(/[_\s]+/g, "-");
  return normalized === "towing" || normalized === "tow" || normalized === "tow-truck" || normalized === "flatbed-towing";
};

const normalizeAddressValue = (value: unknown): string => {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    return String(record.formatted_address || record.address || record.description || "").trim();
  }
  return String(value).trim();
};

const normalizeCoordinateValue = (value: unknown): number | null => {
  if (value == null) return null;
  if (typeof value === "string" && value.trim() === "") return null;

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const hasFiniteCoordinate = (value: unknown) => normalizeCoordinateValue(value) !== null;

const normalizeCoordinateKey = (value: unknown) => {
  const parsed = normalizeCoordinateValue(value);
  return parsed !== null ? parsed.toFixed(6) : "";
};

const normalizeEstimateExtra = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(normalizeEstimateExtra);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value as Record<string, unknown>)
    .sort(([left], [right]) => left.localeCompare(right)).map(([key, entry]) => [key, normalizeEstimateExtra(entry)]));
  return typeof value === "string" ? value.trim().toLowerCase() : value ?? "";
};

const buildTowingEstimateInputKey = ({
  formData,
  serviceId,
  vehicleType,
  extras,
}: {
  formData: ServiceRequestFormData;
  serviceId?: string;
  vehicleType: string;
  extras?: Record<string, unknown>;
}) =>
  [
    ...Object.keys(extras || {}).sort().map((key) => `${key}=${JSON.stringify(normalizeEstimateExtra(extras?.[key]))}`),
    String(serviceId || "").trim().toLowerCase(),
    String(vehicleType || "").trim().toLowerCase(),
    normalizeAddressValue(formData.location).toLowerCase(),
    normalizeCoordinateKey(formData.locationLat),
    normalizeCoordinateKey(formData.locationLng),
    normalizeAddressValue(formData.dropLocation).toLowerCase(),
    normalizeCoordinateKey(formData.dropLat),
    normalizeCoordinateKey(formData.dropLng),
    String(formData.vehicleType || "").trim().toLowerCase(),
    String(formData.vehicleSubtype || "").trim().toLowerCase(),
    String(formData.vehicleModel || "").trim().toLowerCase(),
  ].join("|");

const clearTowingEstimateDerivedFields = (formData: ServiceRequestFormData): ServiceRequestFormData => {
  const hasDerivedFields =
    formData.routeDistanceKm != null ||
    formData.estimatedDuration != null ||
    formData.pricingBreakdown != null ||
    formData.finalEstimatedPrice != null;

  if (!hasDerivedFields) return formData;

  return {
    ...formData,
    routeDistanceKm: undefined,
    estimatedDuration: undefined,
    pricingBreakdown: null,
    finalEstimatedPrice: null,
  };
};

const isNonBlockingTowingEstimateEndpointFailure = (error: unknown) => {
  const status = Number((error as { status?: unknown })?.status);
  return status === 404 || status === 405 || status === 410 || status === 501;
};

const TOWING_ESTIMATE_UNAVAILABLE_MESSAGE =
  "Route preview is temporarily unavailable. Price will be shown after a technician accepts.";

export function useUnifiedServiceRequestFlow({
  serviceId,
  vehicleType,
  storageKey,
  resetRequested,
  user,
  navigate,
  updateProfile,
  createInitialFormData,
  validateStep1,
  buildVehicleModel,
  buildDescription,
  buildRequestExtras,
  buildEstimateExtras,
  onSubmitted,
  successTitle = "Request Broadcasted!",
  successDescription = "Searching for nearby technicians...",
  allowDirectTechnician = false
}: UnifiedRequestFlowOptions) {
  const pendingKey = storageKey ? `${storageKey}:submission:${user?.id ?? user?.email ?? "guest"}` : null;
  const [formData, setFormData] = useState<ServiceRequestFormData>(() => {
    if (resetRequested && storageKey) {
      localStorage.removeItem(storageKey);
      if (pendingKey) localStorage.removeItem(pendingKey);
    }

    const saved = readRequestDraft<ServiceRequestFormData>(storageKey);
    if (saved) return saved.formData;

    const urlParams = new URLSearchParams(window.location.search);
    const techId = urlParams.get("techId");
    return createInitialFormData(techId);
  });

  const [currentStep, setCurrentStep] = useState<number>(() => {
    if (resetRequested) return 1;
    return readRequestDraft(storageKey)?.currentStep ?? 1;
  });

  const [currentLocation, setCurrentLocation] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [isEstimatingTowing, setIsEstimatingTowing] = useState(false);
  const [towingEstimate, setTowingEstimate] = useState<any>(null);
  const [towingEstimateError, setTowingEstimateError] = useState<string | null>(null);
  const [towingEstimateWarning, setTowingEstimateWarning] = useState<string | null>(null);
  const [towingEstimateInputKey, setTowingEstimateInputKey] = useState<string | null>(null);
  const [towingEstimateWarningInputKey, setTowingEstimateWarningInputKey] = useState<string | null>(null);
  const [isDetectingGoogleLocation, setIsDetectingGoogleLocation] = useState(false);
  const googleAutoDetectAttemptedRef = useRef(false);
  const buildVehicleModelRef = useRef(buildVehicleModel);
  const buildEstimateExtrasRef = useRef(buildEstimateExtras);
  const activeTowingEstimateInputKeyRef = useRef<string | null>(null);
  const settledTowingEstimateInputKeyRef = useRef<string | null>(null);
  const requiresDropLocation = isTowingServiceId(serviceId);

  useEffect(() => {
    buildVehicleModelRef.current = buildVehicleModel;
  }, [buildVehicleModel]);

  useEffect(() => {
    buildEstimateExtrasRef.current = buildEstimateExtras;
  }, [buildEstimateExtras]);

  const estimateExtras = buildEstimateExtras?.(formData);
  const estimateExtrasKey = JSON.stringify(estimateExtras ?? {});

  const {
    coordinates,
    address,
    loading: loadingGeo,
    error: geoError,
    requestLocation
  } = useGeolocation();

  // The signed-in account changed under an open form: load that account's own draft
  // (or start empty) and skip the save that would put this account's data under it.
  const draftKeyRef = useRef(storageKey);
  const skipDraftSaveRef = useRef(false);
  useEffect(() => {
    if (draftKeyRef.current === storageKey) return;
    draftKeyRef.current = storageKey;
    skipDraftSaveRef.current = true;
    const saved = readRequestDraft<ServiceRequestFormData>(storageKey);
    setFormData(saved ? saved.formData : createInitialFormData(null));
    setCurrentStep(saved?.currentStep ?? 1);
    // createInitialFormData is a render-time factory; only the key decides a reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  useEffect(() => {
    if (skipDraftSaveRef.current) {
      skipDraftSaveRef.current = false;
      return;
    }
    writeRequestDraft(storageKey, { formData, currentStep });
  }, [formData, currentStep, storageKey]);

  useEffect(() => {
    if (!user) return;
    setFormData((prev) => ({
      ...prev,
      name: prev.name || user.name || "",
      email: prev.email || user.email || ""
    }));
  }, [user]);

  useEffect(() => {
    if (requiresDropLocation) return;
    if (!coordinates || !address) return;
    setCurrentLocation(address);
    setFormData((prev) => ({
      ...prev,
      location: address,
      locationLat: coordinates.lat,
      locationLng: coordinates.lng
    }));
  }, [coordinates, address, requiresDropLocation]);

  useEffect(() => {
    if (geoError) {
      toast.error(geoError);
    }
  }, [geoError]);

  const detectCurrentPickupWithGoogle = useCallback(() => {
    if (!navigator.geolocation) {
      toast.error("Geolocation API not available. Please use a modern browser.");
      return;
    }

    if (window.location.protocol !== "https:" && window.location.hostname !== "localhost") {
      toast.error("Geolocation requires HTTPS. Please connect securely.");
      return;
    }

    setIsDetectingGoogleLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        const coordinates = { lat: latitude, lng: longitude };

        try {
          const resolved = await reverseGeocodeWithGoogle(latitude, longitude);
          const addressText = normalizeAddressValue(resolved) || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
          setCurrentLocation(addressText);
          setFormData((prev) => ({
            ...prev,
            location: addressText,
            locationLat: coordinates.lat,
            locationLng: coordinates.lng,
            locationCoordinates: coordinates,
            locationPlaceId: resolved.placeId || null,
            locationPlace: {
              address: addressText,
              formatted_address: addressText,
              lat: coordinates.lat,
              lng: coordinates.lng,
              placeId: resolved.placeId || null,
            },
          }));
        } catch (error) {
          const fallbackAddress = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
          setCurrentLocation(fallbackAddress);
          setFormData((prev) => ({
            ...prev,
            location: fallbackAddress,
            locationLat: coordinates.lat,
            locationLng: coordinates.lng,
            locationCoordinates: coordinates,
          }));
          toast.error(error instanceof Error ? error.message : "Unable to fetch locations");
        } finally {
          setIsDetectingGoogleLocation(false);
        }
      },
      (error) => {
        let errorMessage = "Unable to get location. Please try again.";
        if (error.code === 1) errorMessage = "Location permission denied. Please enable location access in browser settings.";
        if (error.code === 2) errorMessage = "Location unavailable. Check GPS/location services.";
        if (error.code === 3) errorMessage = "Location request timed out. Please try again.";
        toast.error(errorMessage);
        setIsDetectingGoogleLocation(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  }, []);

  // Find the customer straight away (help comes to them; fuel prices and nearby pumps need it too).
  useEffect(() => {
    if (googleAutoDetectAttemptedRef.current) return;
    const hasPickupCoordinates = hasFiniteCoordinate(formData.locationLat) && hasFiniteCoordinate(formData.locationLng)
      && !(Number(formData.locationLat) === 0 && Number(formData.locationLng) === 0);
    if (normalizeAddressValue(formData.location) || hasPickupCoordinates) return;
    googleAutoDetectAttemptedRef.current = true;
    if (requiresDropLocation) detectCurrentPickupWithGoogle();
    else requestLocation();
  }, [detectCurrentPickupWithGoogle, formData.location, formData.locationLat, formData.locationLng, requestLocation, requiresDropLocation]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    const nextValue = name === "location" || name === "dropLocation" ? normalizeAddressValue(value) : value;
    setFormData((prev) => ({ ...prev, [name]: nextValue }));
  };

  const handleLocationSelect = (lat: number, lng: number, addressText?: string, placeId?: string | null) => {
    const addressValue = normalizeAddressValue(addressText);
    setFormData((prev) => ({
      ...prev,
      location: addressValue || normalizeAddressValue(prev.location),
      locationLat: lat,
      locationLng: lng,
      locationCoordinates: { lat, lng },
      locationPlaceId: placeId === undefined ? prev.locationPlaceId ?? null : placeId,
      locationPlace: addressValue
        ? {
            address: addressValue,
            formatted_address: addressValue,
            lat,
            lng,
            placeId: placeId === undefined ? prev.locationPlaceId ?? null : placeId,
          }
        : prev.locationPlace ?? null,
    }));
  };

  const handleGetCurrentLocation = () => {
    if (requiresDropLocation) {
      googleAutoDetectAttemptedRef.current = true;
      detectCurrentPickupWithGoogle();
      return;
    }
    requestLocation();
  };

  const handleDropLocationSelect = (lat: number, lng: number, addressText?: string, placeId?: string | null) => {
    const addressValue = normalizeAddressValue(addressText);
    setFormData((prev) => ({
      ...prev,
      dropLat: lat,
      dropLng: lng,
      dropLocation: addressValue || normalizeAddressValue(prev.dropLocation),
      dropLocationCoordinates: { lat, lng },
      dropPlaceId: placeId === undefined ? prev.dropPlaceId ?? null : placeId,
      dropPlace: addressValue
        ? {
            address: addressValue,
            formatted_address: addressValue,
            lat,
            lng,
            placeId: placeId === undefined ? prev.dropPlaceId ?? null : placeId,
          }
        : prev.dropPlace ?? null,
    }));
  };

  const handleGetCurrentDropLocation = () => {
    if (!coordinates || !address) {
      toast.message("Use pickup auto detect first", {
        description: "Then adjust the drop search to the destination."
      });
      requestLocation();
      return;
    }
    handleDropLocationSelect(coordinates.lat, coordinates.lng, address);
  };

  const geocodeAddress = async (addressText: string) => {
    try {
      if (requiresDropLocation) {
        return await geocodeAddressWithGoogle(addressText);
      }
      const [result] = await searchLocations(addressText, 1);
      return result ? { lat: result.lat, lng: result.lng, address: result.address } : null;
    } catch {
      return null;
    }
  };

  const canProceed = () => {
    if (currentStep === 1) {
      return validateStep1(formData);
    }
    if (currentStep === 2) {
      const pickupAddress = normalizeAddressValue(formData.location);
      const dropAddress = normalizeAddressValue(formData.dropLocation);
      const pickupCoordinatesReady = hasFiniteCoordinate(formData.locationLat) && hasFiniteCoordinate(formData.locationLng);
      const dropCoordinatesReady = hasFiniteCoordinate(formData.dropLat) && hasFiniteCoordinate(formData.dropLng);
      const currentEstimateInputKey = buildTowingEstimateInputKey({ formData, serviceId, vehicleType, extras: estimateExtras });
      const towingPreviewSatisfied =
        Boolean(towingEstimate && !towingEstimateError && towingEstimateInputKey === currentEstimateInputKey) ||
        Boolean(towingEstimateWarning && towingEstimateWarningInputKey === currentEstimateInputKey);
      if (!pickupAddress) return false;
      if (!requiresDropLocation) return true;
      return !!(
        dropAddress &&
        pickupCoordinatesReady &&
        dropCoordinatesReady &&
        towingPreviewSatisfied
      );
    }
    if (currentStep === 3) {
      // Email is optional (the receipt goes to the account email); a typed one must look right.
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const email = String(formData.email || "").trim();
      return !!(
        String(formData.name || "").trim() &&
        Boolean(indianMobile(String(formData.phone || ""))) &&
        (!email || emailRegex.test(email))
      );
    }
    return false;
  };

  const submitRequest = async (techId?: string) => {
    if (submittingRef.current) return;
    if (!serviceId) {
      toast.error("Service unavailable", { description: "Service ID missing." });
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const description = buildDescription
        ? buildDescription(formData, serviceId)
        : formData.details || `Request for ${serviceId}`;
      const pickupAddress = normalizeAddressValue(formData.location);
      const dropAddress = normalizeAddressValue(formData.dropLocation);
      const pickupLat = normalizeCoordinateValue(formData.locationLat);
      const pickupLng = normalizeCoordinateValue(formData.locationLng);
      const dropLat = normalizeCoordinateValue(formData.dropLat);
      const dropLng = normalizeCoordinateValue(formData.dropLng);

      const payload = {
        service_type: `${vehicleType}-${serviceId}`,
        vehicle_type: vehicleType,
        vehicle_model: buildVehicleModel(formData),
        address: pickupAddress,
        description: description || null,
        contact_phone: formData.phone,
        contact_email: String(formData.email || "").trim() || null,
        contact_name: String(formData.name || "").trim(),
        technician_id: allowDirectTechnician ? (techId || formData.selectedTechnicianId || null) : null,
        location_lat: pickupLat,
        location_lng: pickupLng,
        ...(buildRequestExtras?.(formData) ?? {})
      };

      if (requiresDropLocation) {
        Object.assign(payload, {
          pickupPlaceId: formData.locationPlaceId || formData.locationPlace?.placeId || null,
          locationPlaceId: formData.locationPlaceId || formData.locationPlace?.placeId || null,
          dropLocation: dropAddress,
          dropAddress,
          dropPlaceId: formData.dropPlaceId || formData.dropPlace?.placeId || null,
          dropLat,
          dropLng,
        });
      }
      // Only customer-selected fields identify the intent. A refreshed towing estimate and
      // current timestamp must not change a retry of a booking whose response was lost.
      const intent = JSON.stringify(payload);
      if (requiresDropLocation) {
        Object.assign(payload, {
          distanceKm: formData.routeDistanceKm ?? towingEstimate?.distanceKm ?? towingEstimate?.quote?.distance_km ?? null,
          estimatedDuration: formData.estimatedDuration ?? towingEstimate?.estimatedDuration ?? towingEstimate?.quote?.estimated_duration ?? null,
          pricingBreakdown: formData.pricingBreakdown ?? towingEstimate?.pricingBreakdown ?? towingEstimate?.quote?.pricing_breakdown ?? null,
          finalEstimatedPrice: formData.finalEstimatedPrice ?? towingEstimate?.finalEstimatedPrice ?? towingEstimate?.quote?.final_estimated_price ?? null,
          timeOfDay: new Date().toISOString()
        });
      }

      let pending: { intent: string; body: string } | null = null;
      try { pending = pendingKey ? JSON.parse(localStorage.getItem(pendingKey) || "null") : null; } catch { /* No usable saved attempt. */ }
      const body = pending?.intent === intent && typeof pending.body === "string" ? pending.body
        : JSON.stringify({ ...payload, idempotencyKey: Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("") });
      if (pendingKey) localStorage.setItem(pendingKey, JSON.stringify({ intent, body }));
      const res = await apiFetch("/api/service-requests", {
        method: "POST",
        body
      });

      if (!res.ok) {
        let msg = "Failed to create service request";
        try {
          const errData = await res.json();
          msg = errData.error || msg;
        } catch {
          // ignore parse failure
        }
        throw new Error(msg);
      }

      const data = await res.json();
      if (!data?.id) throw new Error("The booking response has no tracking ID. Please retry.");
      if (pendingKey) localStorage.removeItem(pendingKey);
      if (storageKey) localStorage.removeItem(storageKey);

      if (onSubmitted) {
        try {
          await onSubmitted(formData);
        } catch {
          // The request is already out; a failed extra (like saving to My garage) doesn't stop it.
        }
      }

      if (user && !user.phone && formData.phone && updateProfile) {
        updateProfile({ phone: formData.phone }).catch(() => {
          // no-op
        });
      }

      toast.success(successTitle, { description: successDescription });
      navigate(`/request-service-tracking/${data.id}`, { state: { requestSent: true } });
    } catch (error: any) {
      toast.error("Submission Failed", {
        description: error?.message || "Please try again."
      });
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    // Initialize history state for the step if it doesn't exist
    if (!window.history.state?.serviceStep) {
      window.history.replaceState({ serviceStep: currentStep }, "");
    } else if (window.history.state.serviceStep !== currentStep) {
      window.history.replaceState({ serviceStep: currentStep }, "");
    }

    const handlePopState = (e: PopStateEvent) => {
      // If the user uses a native back swipe or Android back button
      if (e.state && typeof e.state.serviceStep === "number") {
        setCurrentStep(e.state.serviceStep);
      } else {
        // If they navigate back before step 1, we let the browser handle it (navigate away)
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [currentStep]);

  const handleNext = async () => {
    if (currentStep < 3) {
      const pickupAddress = normalizeAddressValue(formData.location);
      const dropAddress = normalizeAddressValue(formData.dropLocation);
      if (currentStep === 2 && pickupAddress && (!hasFiniteCoordinate(formData.locationLat) || !hasFiniteCoordinate(formData.locationLng))) {
        const coords = await geocodeAddress(pickupAddress);
        if (coords) {
          setFormData((prev) => ({
            ...prev,
            location: coords.address || prev.location,
            locationLat: coords.lat,
            locationLng: coords.lng,
            locationCoordinates: { lat: coords.lat, lng: coords.lng },
            locationPlaceId: "placeId" in coords ? coords.placeId || prev.locationPlaceId || null : prev.locationPlaceId || null,
            locationPlace: {
              address: coords.address || normalizeAddressValue(prev.location),
              formatted_address: coords.address || normalizeAddressValue(prev.location),
              lat: coords.lat,
              lng: coords.lng,
              placeId: "placeId" in coords ? coords.placeId || prev.locationPlaceId || null : prev.locationPlaceId || null,
            },
          }));
        }
      }
      if (currentStep === 2 && requiresDropLocation && dropAddress && (!hasFiniteCoordinate(formData.dropLat) || !hasFiniteCoordinate(formData.dropLng))) {
        const coords = await geocodeAddress(dropAddress);
        if (coords) {
          setFormData((prev) => ({
            ...prev,
            dropLocation: coords.address || prev.dropLocation,
            dropLat: coords.lat,
            dropLng: coords.lng,
            dropLocationCoordinates: { lat: coords.lat, lng: coords.lng },
            dropPlaceId: "placeId" in coords ? coords.placeId || prev.dropPlaceId || null : prev.dropPlaceId || null,
            dropPlace: {
              address: coords.address || normalizeAddressValue(prev.dropLocation),
              formatted_address: coords.address || normalizeAddressValue(prev.dropLocation),
              lat: coords.lat,
              lng: coords.lng,
              placeId: "placeId" in coords ? coords.placeId || prev.dropPlaceId || null : prev.dropPlaceId || null,
            },
          }));
        }
      }
      const nextStep = currentStep + 1;
      // Push history state so the mobile physical back button will pop back cleanly
      window.history.pushState({ serviceStep: nextStep }, "");
      setCurrentStep(nextStep);
      return;
    }
    await submitRequest();
  };

  const handleBack = () => {
    if (currentStep > 1) {
      const prevStep = currentStep - 1;
      setCurrentStep(prevStep);
      window.history.replaceState({ serviceStep: prevStep }, "");
    }
  };

  const formDataRef = useRef(formData);
  useEffect(() => { formDataRef.current = formData; });

  // Asks for a new fare only when one of the fields below changes, with the newest form for the rest.
  useEffect(() => {
    const formData = formDataRef.current;
    if (!requiresDropLocation) {
      activeTowingEstimateInputKeyRef.current = null;
      settledTowingEstimateInputKeyRef.current = null;
      setTowingEstimate(null);
      setTowingEstimateError(null);
      setTowingEstimateWarning(null);
      setTowingEstimateInputKey(null);
      setTowingEstimateWarningInputKey(null);
      setFormData((prev) => clearTowingEstimateDerivedFields(prev));
      return;
    }

    const pickupAddress = normalizeAddressValue(formData.location);
    const dropAddress = normalizeAddressValue(formData.dropLocation);
    const pickupLat = normalizeCoordinateValue(formData.locationLat);
    const pickupLng = normalizeCoordinateValue(formData.locationLng);
    const dropLat = normalizeCoordinateValue(formData.dropLat);
    const dropLng = normalizeCoordinateValue(formData.dropLng);
    const pickupReady = pickupAddress && pickupLat !== null && pickupLng !== null;
    const dropReady = dropAddress && dropLat !== null && dropLng !== null;
    const vehicleReady = formData.vehicleType && formData.vehicleSubtype;
    if (!pickupReady || !dropReady || !vehicleReady) {
      activeTowingEstimateInputKeyRef.current = null;
      settledTowingEstimateInputKeyRef.current = null;
      setTowingEstimate(null);
      setTowingEstimateError(null);
      setTowingEstimateWarning(null);
      setTowingEstimateInputKey(null);
      setTowingEstimateWarningInputKey(null);
      setFormData((prev) => clearTowingEstimateDerivedFields(prev));
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const extras = buildEstimateExtrasRef.current?.(formData);
    const estimateInputKey = buildTowingEstimateInputKey({ formData, serviceId, vehicleType, extras });
    if (
      activeTowingEstimateInputKeyRef.current === estimateInputKey ||
      settledTowingEstimateInputKeyRef.current === estimateInputKey
    ) {
      return;
    }

    activeTowingEstimateInputKeyRef.current = estimateInputKey;
    setFormData((prev) => clearTowingEstimateDerivedFields(prev));
    const timer = window.setTimeout(async () => {
      setIsEstimatingTowing(true);
      setTowingEstimateError(null);
      setTowingEstimateWarning(null);
      setTowingEstimateInputKey(null);
      setTowingEstimateWarningInputKey(null);
      try {
        const response = await apiFetch("/api/pricing/towing-estimate", {
          method: "POST",
          body: JSON.stringify({
            serviceType: `${vehicleType}-towing`,
            vehicleType,
            vehicleModel: buildVehicleModelRef.current(formData),
            pickupAddress,
            pickupLat,
            pickupLng,
            dropAddress,
            dropLat,
            dropLng,
            paymentMode: "upi",
            timeOfDay: new Date().toISOString(),
            ...(extras ?? {})
          }),
          signal: controller.signal
        } as RequestInit);

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          const estimateError = new Error(data?.error || "Unable to estimate towing fare.") as Error & {
            status?: number;
            code?: string;
          };
          estimateError.status = response.status;
          estimateError.code = data?.code;
          throw estimateError;
        }
        if (cancelled) return;
        const quote = data?.quote || data;
        const pricingBreakdown = quote?.pricing_breakdown || data?.pricingBreakdown || null;
        settledTowingEstimateInputKeyRef.current = estimateInputKey;
        setTowingEstimate(data);
        setTowingEstimateInputKey(estimateInputKey);
        setTowingEstimateWarningInputKey(null);
        setFormData((prev) => ({
          ...prev,
          routeDistanceKm: quote?.distance_km ?? data?.distanceKm ?? prev.routeDistanceKm,
          estimatedDuration: quote?.estimated_duration ?? data?.estimatedDuration ?? prev.estimatedDuration,
          pricingBreakdown,
          finalEstimatedPrice: quote?.final_estimated_price ?? data?.finalEstimatedPrice ?? prev.finalEstimatedPrice
        }));
      } catch (error: any) {
        if (cancelled || error?.name === "AbortError") return;
        setTowingEstimate(null);
        if (isNonBlockingTowingEstimateEndpointFailure(error)) {
          settledTowingEstimateInputKeyRef.current = estimateInputKey;
          setTowingEstimateWarning(TOWING_ESTIMATE_UNAVAILABLE_MESSAGE);
          setTowingEstimateWarningInputKey(estimateInputKey);
          setTowingEstimateInputKey(null);
          setTowingEstimateError(null);
          setFormData((prev) => clearTowingEstimateDerivedFields(prev));
          return;
        }
        setTowingEstimateWarning(null);
        setTowingEstimateInputKey(null);
        setTowingEstimateWarningInputKey(null);
        setFormData((prev) => clearTowingEstimateDerivedFields(prev));
        settledTowingEstimateInputKeyRef.current = null;
        setTowingEstimateError(error?.message || "Unable to estimate towing fare.");
      } finally {
        if (activeTowingEstimateInputKeyRef.current === estimateInputKey) {
          activeTowingEstimateInputKeyRef.current = null;
        }
        if (!cancelled) setIsEstimatingTowing(false);
      }
    }, 650);

    return () => {
      cancelled = true;
      if (activeTowingEstimateInputKeyRef.current === estimateInputKey) {
        activeTowingEstimateInputKeyRef.current = null;
      }
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [
    formData.location,
    formData.locationLat,
    formData.locationLng,
    formData.dropLocation,
    formData.dropLat,
    formData.dropLng,
    formData.vehicleType,
    formData.vehicleSubtype,
    formData.vehicleModel,
    estimateExtrasKey,
    requiresDropLocation,
    serviceId,
    vehicleType
  ]);

  return {
    formData,
    setFormData,
    currentStep,
    setCurrentStep,
    currentLocation,
    isSubmitting,
    loadingGeo: loadingGeo || isDetectingGoogleLocation,
    requiresDropLocation,
    towingEstimate,
    isEstimatingTowing,
    towingEstimateError,
    towingEstimateWarning,
    handleInputChange,
    handleLocationSelect,
    handleGetCurrentLocation,
    handleDropLocationSelect,
    handleGetCurrentDropLocation,
    canProceed,
    submitRequest,
    handleNext,
    handleBack
  };
}

