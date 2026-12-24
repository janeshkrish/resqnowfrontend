import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import LocationStep from "@/components/service-request/LocationStep";
import type { ServiceRequestFormData } from "@/components/service-request/types";
import { serviceSpecFor, type Question } from "@/config/requestQuestions";
import { useAuth } from "@/contexts/AuthContext";
import { usePricingConfig } from "@/hooks/usePricingConfig";
import { useUnifiedServiceRequestFlow } from "@/hooks/useUnifiedServiceRequestFlow";
import { fetchEvStations, formatStationDistance } from "@/lib/evCharging";
import { fetchFuelStations } from "@/lib/fuelStations";
import { addVehicle, GARAGE_QUERY_KEY, listVehicles } from "@/lib/garage";
import { fetchFuelPrices, fetchServicePrices } from "@/lib/homeApi";
import {
  answerChips,
  answerPairs,
  buildRequestDetails,
  firstMissingAnswer,
  isQuestionShown,
  isUrgent,
  toggleAnswer,
  type Answers,
  type Attachment,
  type FormContext,
} from "@/lib/requestForm";
import { baseSubtypeFor, choiceFromGarage, displayName, garageForFamily, hasVehicle, isKnownElectricChoice, vehicleWord, type VehicleChoice } from "@/lib/vehicleChoice";
import { isTwoWheeler, vehicleClassInfo, type VehicleFamily } from "@/lib/vehicleClasses";
import { cn } from "@/lib/utils";
import { ContactBlock, NotesBlock, PlateAndSave, RequestSummary } from "./ConfirmStep";
import QuestionField from "./QuestionField";
import SlideToSend from "./SlideToSend";
import VehiclePicker from "./VehiclePicker";
import { ThozhanFormLink } from "@/components/voice/ThozhanEntry";
import { requestDraftKey, writeRequestDraft } from "@/lib/requestDrafts";
import { confirmConversation } from "@/lib/voice/learning";

const SUPPORT_PHONE = "+919566510080";
const FAMILY_LABEL: Record<VehicleFamily, string> = { car: "Car", bike: "Bike", commercial: "Commercial vehicle", ev: "EV" };

type FormData = ServiceRequestFormData & VehicleChoice & {
  answers?: Answers;
  landmark?: string;
  note?: string;
  attachments?: Attachment[];
  saveToGarage?: boolean;
};

const rupees = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
const text = (value: unknown) => String(value ?? "").trim();
const hasPoint = (lat: unknown, lng: unknown) => Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && !(Number(lat) === 0 && Number(lng) === 0);

/** What the form hands to a page that lays it out itself: the desktop website puts the answers beside the questions. */
export type RequestFormView = {
  title: string; step: number; stepNames: string[]; urgent: boolean; body: ReactNode;
  vehicle: string; answers: Array<{ question: string; answer: string }>; pickup: string; drop: string | null; priceLabel: string; priceValue: string;
  note: string; nextLabel: string; nextOff: boolean; next: () => void; send: () => void; busy: boolean; back: () => void; goToStep: (step: number) => void;
};

export default function RequestForm({ family, view }: { family: VehicleFamily; view?: (form: RequestFormView) => ReactNode }) {
  const { serviceId = "" } = useParams();
  const spec = serviceSpecFor(serviceId);
  const isSos = spec.key === "sos";
  const isTowing = spec.key === "towing";
  const word = vehicleWord(family);
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user, updateProfile } = useAuth();
  const [mediaBusy, setMediaBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const garageQuery = useQuery({ queryKey: GARAGE_QUERY_KEY, queryFn: listVehicles, staleTime: 60_000 });
  const garage = useMemo(() => garageForFamily(garageQuery.data ?? [], family), [family, garageQuery.data]);
  const requiresEvForm = (data: FormData) => family !== "ev" && (data.vehicleType === "ev" || isKnownElectricChoice(data));

  const chargingRequirement = (data: FormData): string | null => {
    if (spec.key !== "ev-charging") return null;
    if (!["ccs2", "type2", "home", "brand"].includes(String(data.answers?.port || ""))) return "a known charging socket";
    if (data.answers?.port === "brand" && !text(data.vehicleBrand)) return "your vehicle brand";
    return null;
  };

  const missingOnStep1 = (data: FormData): string | null => {
    if (requiresEvForm(data)) return "EV services for this vehicle";
    const answers = data.answers ?? {};
    const context: FormContext = { family, classId: data.vehicleSubtype };
    if (isSos) return firstMissingAnswer(spec, answers, context);
    const first = firstMissingAnswer(spec, answers, context, { firstOnly: true });
    if (first) return first;
    if (!hasVehicle(data)) return `your ${word}`;
    if (!data.vehicleSubtype) return family === "car" ? "the car size" : "the type";
    return firstMissingAnswer(spec, answers, context) ?? chargingRequirement(data);
  };

  const saveToGarage = async (data: FormData) => {
    const type = isTwoWheeler(family, data.vehicleSubtype) ? "bike" : "car";
    if (!data.saveToGarage || family === "commercial" || data.vehicleSource === "garage" || !hasVehicle(data)) return;
    const name = text(data.vehicleModel);
    // A typed name ("Opel Astra") has no brand of its own: its first word stands in.
    const make = text(data.vehicleBrand) || name.split(" ")[0];
    const brandPrefix = new RegExp(`^${make.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+`, "i");
    const model = name.replace(brandPrefix, "") || name;
    await addVehicle({ type, make, model, license_plate: text(data.plate) });
    await queryClient.invalidateQueries({ queryKey: GARAGE_QUERY_KEY });
  };

  const flow = useUnifiedServiceRequestFlow({
    serviceId,
    vehicleType: family,
    storageKey: requestDraftKey(user?.id, serviceId, family),
    resetRequested: Boolean((location.state as { reset?: boolean } | null)?.reset),
    user,
    updateProfile,
    navigate,
    createInitialFormData: (techId) => ({
      vehicleType: family,
      vehicleSubtype: "",
      vehicleBaseSubtype: "",
      vehicleModel: "",
      vehicleBrand: "",
      location: "",
      dropLocation: "",
      name: "",
      phone: "",
      email: "",
      details: "",
      selectedTechnicianId: techId || null,
      answers: {},
      landmark: "",
      note: "",
      attachments: [],
      plate: "",
      saveToGarage: true,
    }),
    validateStep1: (data) => !missingOnStep1(data as FormData),
    buildVehicleModel: (data) => text(data.vehicleModel),
    buildDescription: () => "",
    buildRequestExtras: (raw) => {
      const data = raw as FormData;
      if (requiresEvForm(data)) throw new Error("Use EV services for this electric vehicle.");
      return {
        vehicle_brand: text(data.vehicleBrand) || null,
        vehicle_subtype: text(data.vehicleSubtype) || null,
        details: buildRequestDetails({
          spec,
          answers: data.answers ?? {},
          context: { family, classId: data.vehicleSubtype, baseSubtype: baseSubtypeFor(data, family) },
          landmark: data.landmark,
          plate: data.plate,
          note: data.note,
          attachments: data.attachments,
          channel: data.channel,
        }),
      };
    },
    buildEstimateExtras: (raw) => {
      const data = raw as FormData;
      const baseSubtype = baseSubtypeFor(data, family);
      return {
        vehicleBrand: text(data.vehicleBrand) || null,
        vehicleSubtype: text(data.vehicleSubtype) || null,
        canRoll: typeof data.answers?.roll === "string" ? data.answers.roll : null,
        ...(baseSubtype ? { details: { vehicle_base_subtype: baseSubtype } } : {}),
      };
    },
    onSubmitted: (data) => {
      const sent = data as FormData;
      if (sent.channel === "voice") confirmConversation({ service: spec.key, family, answers: sent.answers ?? {} });
      return saveToGarage(sent);
    },
    successTitle: isSos ? "Help is on the way" : "Finding a technician near you",
    successDescription: spec.tip,
  });

  const { currentStep, isSubmitting, setFormData } = flow;
  const formData = flow.formData as FormData;
  const evFormRequired = requiresEvForm(formData);
  const setForm = useCallback(
    (patch: Partial<FormData>) => setFormData((previous: ServiceRequestFormData) => ({ ...previous, ...patch })),
    [setFormData],
  );
  const answers = formData.answers ?? {};
  const context: FormContext = { family, classId: formData.vehicleSubtype };

  // Contact details from the account, once.
  useEffect(() => {
    if (!user) return;
    setFormData((previous: ServiceRequestFormData) => ({
      ...previous,
      name: previous.name || user.name || "",
      phone: previous.phone || String(user.phone || "").replace(/\D/g, "").slice(-10),
    }));
  }, [setFormData, user]);

  // "Get help for this car" from My garage: that vehicle comes pre-picked.
  const preselectDone = useRef(false);
  useEffect(() => {
    const wanted = Number(searchParams.get("vehicle"));
    if (preselectDone.current || !wanted || !garage.length) return;
    preselectDone.current = true;
    const vehicle = garage.find((entry) => entry.id === wanted);
    if (vehicle) setForm(choiceFromGarage(vehicle, family));
  }, [family, garage, searchParams, setForm]);

  // Nothing picked yet and there are saved vehicles: start on My garage.
  const pristineVehicle = !formData.vehicleTab && !hasVehicle(formData);
  useEffect(() => {
    if (garage.length && pristineVehicle) setForm({ vehicleTab: "garage" });
  }, [garage.length, pristineVehicle, setForm]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }, [currentStep]);

  // ---------------------------------------------------------------- prices and places nearby
  const pricingConfig = usePricingConfig();
  const servicePrices = useQuery({
    queryKey: ["home", "service-prices", family],
    queryFn: ({ signal }) => fetchServicePrices(family, signal),
    staleTime: 5 * 60_000,
    retry: 0,
  });
  const configPrice = Number(pricingConfig.data?.service_base_prices?.[spec.key]?.[family]) || null;
  const startingPrice = servicePrices.data?.services.find((entry) => entry.service === spec.key)?.startingPrice ?? configPrice;

  const pickupPoint = hasPoint(formData.locationLat, formData.locationLng)
    ? { lat: Number(Number(formData.locationLat).toFixed(3)), lng: Number(Number(formData.locationLng).toFixed(3)) }
    : null;
  const fuelPrices = useQuery({
    queryKey: ["request", "fuel-prices", pickupPoint?.lat, pickupPoint?.lng],
    queryFn: ({ signal }) => fetchFuelPrices(pickupPoint!, signal),
    enabled: spec.key === "fuel" && Boolean(pickupPoint),
    staleTime: 30 * 60_000,
    retry: 0,
  });
  const nearestPump = useQuery({
    queryKey: ["request", "nearest-pump", pickupPoint?.lat, pickupPoint?.lng],
    queryFn: ({ signal }) => fetchFuelStations(pickupPoint!, undefined, signal),
    enabled: spec.key === "fuel" && Boolean(pickupPoint),
    staleTime: 10 * 60_000,
    retry: 0,
  });
  const nearestCharger = useQuery({
    queryKey: ["request", "nearest-charger", pickupPoint?.lat, pickupPoint?.lng],
    queryFn: ({ signal }) => fetchEvStations(pickupPoint!, undefined, signal),
    enabled: spec.key === "ev-charging" && Boolean(pickupPoint) && currentStep === 2,
    staleTime: 10 * 60_000,
    retry: 0,
  });
  const fuelKind = answers.fuel === "diesel" ? "diesel" : "petrol";
  const fuelPrice = fuelPrices.data?.available ? fuelPrices.data.prices?.find((entry) => entry.fuel === fuelKind)?.price ?? null : null;
  const pumpDistance = (nearestPump.data?.stations ?? [])
    .map((station) => station.distance)
    .filter((distance): distance is number => Number.isFinite(distance))
    .sort((a, b) => a - b)[0];
  const charger = [...(nearestCharger.data?.stations ?? [])]
    .filter((station) => Number.isFinite(station.distance))
    .sort((a, b) => Number(a.distance) - Number(b.distance))[0];

  // ---------------------------------------------------------------- the dock
  const missing = currentStep === 1 ? missingOnStep1(formData) : null;
  const chargingMissing = chargingRequirement(formData);
  const stepTwoReady = currentStep === 2 ? flow.canProceed() : true;
  let dockIcon = "payments";
  let dockText = startingPrice ? `Starts from ${rupees(startingPrice)} · you pay after the work is done` : "You pay after the work is done";
  if (spec.key === "mechanical" && startingPrice) dockText = `Inspection from ${rupees(startingPrice)} · repair cost told first`;
  if (spec.key === "battery" && answers.need === "new" && startingPrice) dockText = `Starts from ${rupees(startingPrice)} + battery cost`;
  if (spec.key === "winching" && answers.upright === "no" && startingPrice) dockText = `Starts from ${rupees(startingPrice)} · crane costs extra`;
  if (spec.key === "fuel" && answers.fuel === "cng") dockText = "CNG can’t be delivered · try towing";
  if (isTowing) {
    dockIcon = "local_shipping";
    dockText = "Price shown after a technician accepts · pay after the drop";
  }
  if (isSos) { dockIcon = "support_agent"; dockText = "No payment now · we’ll call you to confirm"; }
  if (currentStep === 2 && !isTowing && !isSos) { dockIcon = "location_on"; dockText = "Help comes to this spot"; }
  if (missing) { dockIcon = "info"; dockText = view ? "Answer the questions to continue" : "Answer above to continue"; }
  if (chargingMissing) {
    dockIcon = "info";
    dockText = chargingMissing === "your vehicle brand" ? "Choose your vehicle brand for its charging connector" : "Choose a known socket or use towing to a charger";
  }
  if (evFormRequired) { dockIcon = "info"; dockText = "Use EV services for this electric vehicle"; }

  const stepTwoNeed = !text(formData.location)
    ? (isTowing ? "Choose where to pick up" : "Choose your location")
    : isTowing && !text(formData.dropLocation) ? "Choose where to take it"
    : isTowing && flow.isEstimatingTowing ? "Checking the towing route…"
    : isTowing ? "Checking the route" : "Choose your location";
  const ctaLabel = missing ? `Choose ${missing}` : currentStep === 2 && !stepTwoReady ? stepTwoNeed : "Continue";
  const ctaOff = Boolean(missing) || !stepTwoReady;

  const onContinue = () => {
    if (ctaOff) {
      toast.message(ctaLabel);
      return;
    }
    void flow.handleNext();
  };

  const onSend = () => {
    if (evFormRequired) {
      toast.error("Use EV services for this electric vehicle.");
      return false;
    }
    if (chargingMissing) {
      toast.error(`Choose ${chargingMissing}`, { description: "If you don’t know the socket, use towing to a charger." });
      return false;
    }
    if (mediaBusy) {
      toast.message("Wait a moment", { description: "Your photo or voice note is still uploading." });
      return false;
    }
    if (!flow.canProceed()) {
      toast.error("Add your name and 10-digit mobile number");
      return false;
    }
    void flow.submitRequest();
    return true;
  };

  const onPick = (question: Question, value: string) => {
    const next = toggleAnswer(answers, question, value);
    // Hidden follow-ups lose their answer (e.g. litres once CNG is picked).
    for (const entry of spec.questions) {
      if (!isQuestionShown(entry, next, context)) delete next[entry.id];
    }
    setForm({ answers: next });
  };

  const switchTo = (service: "towing") => {
    const draftKey = requestDraftKey(user?.id, service, family);
    const vehicle: VehicleChoice = {
      vehicleTab: formData.vehicleTab, vehicleSource: formData.vehicleSource, garageVehicleId: formData.garageVehicleId,
      catalogBrandId: formData.catalogBrandId, catalogModelId: formData.catalogModelId, manualName: formData.manualName,
      vehicleBrand: formData.vehicleBrand, vehicleModel: formData.vehicleModel, vehicleSubtype: formData.vehicleSubtype, vehicleBaseSubtype: formData.vehicleBaseSubtype, plate: formData.plate,
    };
    // Private mode or nobody signed in: the towing form starts empty instead.
    writeRequestDraft(draftKey, {
      currentStep: 1,
      formData: {
        ...formData, ...vehicle, answers: {}, dropLocation: "", dropLat: undefined, dropLng: undefined,
        dropLocationCoordinates: undefined, dropPlace: null, dropPlaceId: null,
      },
    });
    navigate(`/request-service/${service}/${family}`);
  };

  const goToStep = (step: number) => {
    if (step >= currentStep) return;
    flow.setCurrentStep(step);
    window.history.replaceState({ serviceStep: step }, "");
  };

  const onBack = () => {
    if (currentStep > 1) flow.handleBack();
    else navigate(`/request-service/${serviceId}`);
  };

  // ---------------------------------------------------------------- summary bits
  const classInfo = vehicleClassInfo(formData.vehicleSubtype);
  const vehicleLine = hasVehicle(formData)
    ? [displayName(formData), classInfo?.label].filter(Boolean).join(" · ")
    : isSos ? "Vehicle not added" : "Vehicle not chosen";
  const chips = evFormRequired ? [] : answerChips(spec, answers, context);
  let priceLabel = "Starts from";
  let priceValue = startingPrice ? rupees(startingPrice) : "Told before work starts";
  if (isSos) { priceLabel = "Payment"; priceValue = "Nothing now"; }
  if (spec.key === "mechanical") priceLabel = "Inspection from";
  const urgent = isUrgent(answers);
  const stepNames = isSos ? ["What happened", "Location", "Confirm"] : ["Vehicle & problem", "Location", "Confirm"];
  const vehicleStep = isSos ? 3 : 1;
  const firstQuestions = spec.questions.filter((question) => question.first);
  const otherQuestions = spec.questions.filter((question) => !question.first);
  const renderQuestion = (question: Question) =>
    !evFormRequired && isQuestionShown(question, answers, context) ? (
      <QuestionField
        key={question.id}
        question={question}
        context={context}
        answers={answers}
        onPick={onPick}
        onSwitch={switchTo}
        fuel={{ pricePerLitre: fuelPrice, area: fuelPrices.data?.location?.area ?? null, serviceFee: startingPrice }}
      />
    ) : null;
  const vehicleName = displayName(formData) || word;
  const showPlate = !isSos && formData.vehicleSource !== "garage" && hasVehicle(formData);
  const canSave = showPlate && family !== "commercial";

  const body = (
    <>
      {family !== "ev" && (!view || evFormRequired) ? <p className="rqf-note rqf-sec">
        {evFormRequired ? "This vehicle is electric. " : "Have an electric vehicle? "}
        <Link to={`/request-service/${spec.key === "fuel" ? "ev-charging" : serviceId}/ev`}>Use EV services</Link>
      </p> : null}
      {currentStep === 1 && !isSos ? <ThozhanFormLink serviceId={spec.key} family={family} /> : null}
      {currentStep === 1 ? (
        isSos ? (
          spec.questions.map(renderQuestion)
        ) : (
          <>
            {firstQuestions.map(renderQuestion)}
            <VehiclePicker
              family={family}
              choice={formData}
              garage={garage}
              onChange={(patch) => setForm(patch)}
              classSetsPrice={isTowing}
            />
            {otherQuestions.map(renderQuestion)}
          </>
        )
      ) : null}

      {currentStep === 2 ? (
        <>
          <LocationStep
            formData={formData}
            onInputChange={flow.handleInputChange}
            currentLocation={flow.currentLocation}
            isGettingLocation={flow.loadingGeo}
            onGetCurrentLocation={flow.handleGetCurrentLocation}
            onLocationSelect={flow.handleLocationSelect}
            requiresDropLocation={flow.requiresDropLocation}
            onDropLocationSelect={flow.handleDropLocationSelect}
            onGetCurrentDropLocation={flow.handleGetCurrentDropLocation}
            towingEstimate={flow.towingEstimate}
            isEstimatingTowing={flow.isEstimatingTowing}
            towingEstimateError={flow.towingEstimateError}
            towingEstimateWarning={flow.towingEstimateWarning}
            emergency={isSos}
          />
          {spec.key === "ev-charging" && charger ? (
            <div className="rqf-sec">
              <div className="rqf-near">
                <span className="rqf-near-ic"><MaterialSymbol name="ev_station" /></span>
                <span className="rqf-near-id"><small>Nearest charger · {formatStationDistance(charger.distance)}</small><b>{charger.name}</b></span>
              </div>
              <p className="rqf-note">If you pick “Tow to a charger”, the helper can take you here.</p>
            </div>
          ) : null}
          {spec.key === "fuel" && Number.isFinite(pumpDistance) ? (
            <p className="rqf-note rqf-sec">Nearest pump is {formatStationDistance(pumpDistance)} away. Enough fuel to reach it is usually all you need.</p>
          ) : null}
        </>
      ) : null}

      {currentStep === 3 ? (
        <>
          {view ? null : (
            <RequestSummary
              spec={spec}
              vehicleLine={vehicleLine}
              chips={chips}
              pickup={text(formData.location)}
              drop={isTowing ? text(formData.dropLocation) : null}
              priceLabel={priceLabel}
              priceValue={priceValue}
              onEditVehicle={() => goToStep(vehicleStep)}
              onEditProblem={() => goToStep(1)}
              onEditLocation={() => goToStep(2)}
            />
          )}
          {isSos ? (
            <VehiclePicker family={family} choice={formData} garage={garage} onChange={(patch) => setForm(patch)} showClasses={false} />
          ) : null}
          {showPlate ? (
            <PlateAndSave
              plate={text(formData.plate)}
              onPlate={(plate) => setForm({ plate })}
              canSave={canSave}
              save={formData.saveToGarage !== false}
              onSave={(saveToGarage) => setForm({ saveToGarage })}
              vehicleName={vehicleName}
            />
          ) : null}
          <ContactBlock
            contact={{ name: String(formData.name || ""), phone: String(formData.phone || ""), email: String(formData.email || "") }}
            onChange={(patch) => setForm(patch)}
          />
          {!isSos ? (
            <NotesBlock
              note={String(formData.note || "")}
              onNote={(note) => setForm({ note })}
              attachments={formData.attachments ?? []}
              onAttachments={(attachments) => setForm({ attachments })}
              onBusy={setMediaBusy}
            />
          ) : null}
        </>
      ) : null}
    </>
  );

  if (view) {
    return view({
      title: spec.title, step: currentStep, stepNames, urgent, body,
      vehicle: vehicleLine, answers: evFormRequired ? [] : answerPairs(spec, answers, context), pickup: text(formData.location),
      drop: isTowing ? text(formData.dropLocation) : null, priceLabel, priceValue,
      note: dockText, nextLabel: ctaLabel, nextOff: ctaOff, next: onContinue, send: () => { onSend(); }, busy: isSubmitting, back: onBack, goToStep,
    });
  }

  return (
    <div className="rqf-page">
      <div className="rqf" ref={scrollRef}>
        <div className="rqf-head">
          <header className="rqf-top">
            <button type="button" className="rqf-icon-btn rq-press" aria-label={currentStep > 1 ? "Back to the previous step" : "Back"} onClick={onBack}>
              <MaterialSymbol name="arrow_back" />
            </button>
            <div className="rqf-top-id">
              <h1>{spec.title}{urgent ? <span className="rqf-urgent"><MaterialSymbol name="emergency" />Urgent</span> : null}</h1>
              <small>{FAMILY_LABEL[family]} · Step {currentStep} of 3</small>
            </div>
            <a className="rqf-help-btn rq-press" href={`tel:${SUPPORT_PHONE}`}><MaterialSymbol name="support_agent" />Call us</a>
          </header>
          <ol className="rqf-steps" aria-label={`Step ${currentStep} of 3`}>
            {stepNames.map((name, index) => {
              const step = index + 1;
              return (
                <li key={name} className={cn("rqf-step", step === currentStep && "on", step < currentStep && "done")} aria-current={step === currentStep ? "step" : undefined}>
                  <span className="rqf-bar" />
                  <span className="rqf-step-lbl">{step < currentStep ? <MaterialSymbol name="check_circle" /> : null}{name}</span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="rqf-body">
          {body}
        </div>
      </div>

      <div className="rqf-dock">
        <p className="rqf-dock-sum"><MaterialSymbol name={dockIcon} />{dockText}</p>
        {currentStep < 3 ? (
          <button type="button" className={cn("rqf-cta rq-press", ctaOff && "is-off")} aria-disabled={ctaOff} onClick={onContinue} disabled={isSubmitting}>
            {ctaLabel}<MaterialSymbol name={ctaOff ? "lock" : "arrow_forward"} />
          </button>
        ) : (
          <SlideToSend
            text={isSos ? "Slide to send help" : urgent ? "Slide to send urgent help" : "Slide to find technician"}
            urgent={isSos || urgent}
            busy={isSubmitting}
            onSend={onSend}
          />
        )}
      </div>
    </div>
  );
}
