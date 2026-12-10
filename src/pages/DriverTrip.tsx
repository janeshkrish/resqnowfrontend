import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Capacitor } from "@capacitor/core";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import { TechLanguageSheet } from "@/components/technician/app/TechUi";
import {
  FleetError,
  directionsLink,
  driverLocationUrl,
  loadDriverTrip,
  sendDriverPoint,
  sendDriverStep,
  type DriverTripView,
} from "@/lib/fleetTrips";
import { isNativeBackgroundTrackingEnabled, nativeBackgroundTracking } from "@/lib/nativeBackgroundTracking";
import { techRupees, techServiceName, techTime, useTechText } from "@/lib/technicianLanguage";
import { TECH_LANGUAGES, type TechTextKey } from "@/lib/technicianText";
import { cn } from "@/lib/utils";

const TOKEN = /^[A-Za-z0-9_-]{32}$/;
const REFRESH_MS = 20_000;
// The customer's map moves smoothly at one point every few seconds; more only drains the battery.
const SEND_EVERY_MS = 5_000;

type PageState = "loading" | "ready" | "over" | "invalid" | "error";
type Gps = "idle" | "on" | "denied" | "unavailable";

const tel = (phone: string | null | undefined) => `tel:${String(phone || "").replace(/[^\d+]/g, "")}`;

/**
 * A fleet driver's job, opened from the link the owner sent: where to go, whom to call,
 * and the one next step. No login. While the truck is on the way the phone shares its location.
 */
export default function DriverTrip() {
  const { token: rawToken = "" } = useParams();
  const token = TOKEN.test(rawToken) ? rawToken : "";
  const { lang, t } = useTechText();
  const [view, setView] = useState<DriverTripView | null>(null);
  const [state, setState] = useState<PageState>(token ? "loading" : "invalid");
  const [busy, setBusy] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [gps, setGps] = useState<Gps>("idle");
  const [lastSentAt, setLastSentAt] = useState<string | null>(null);
  const native = isNativeBackgroundTrackingEnabled();
  const inApp = Capacitor.isNativePlatform?.() ?? false;
  const languageName = TECH_LANGUAGES.find((language) => language.code === lang)?.name ?? "English";

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setView(await loadDriverTrip(token));
      setState("ready");
    } catch (problem) {
      if (problem instanceof FleetError && problem.status === 401) setState("invalid");
      else if (problem instanceof FleetError && problem.status === 409) setState("over");
      else setState((current) => (current === "ready" ? current : "error"));
    }
  }, [token]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const tracking = state === "ready" && Boolean(view?.job.tracking);
  const jobId = view?.job.id ?? "";

  // In the browser: watch the position while the page is open and send a point every few seconds.
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    if (!tracking || native || !token) return undefined;
    if (!("geolocation" in navigator)) {
      setGps("unavailable");
      return undefined;
    }
    let lastSent = 0;
    let sequence = 0;
    let stopped = false;
    const watch = navigator.geolocation.watchPosition(
      (position) => {
        setGps("on");
        const now = Date.now();
        if (stopped || now - lastSent < SEND_EVERY_MS) return;
        lastSent = now;
        // Time-based, so a new driver or a reloaded page always counts as newer.
        sequence = Math.max(sequence + 1, now);
        const { latitude, longitude, accuracy, speed, heading } = position.coords;
        void sendDriverPoint(token, {
          lat: latitude,
          lng: longitude,
          accuracy: Number.isFinite(accuracy) ? accuracy : null,
          speed: Number.isFinite(speed) ? speed : null,
          heading: Number.isFinite(heading) ? heading : null,
          recordedAt: new Date(position.timestamp || now).toISOString(),
          sequenceId: sequence,
        })
          .then((status) => {
            if (status >= 200 && status < 300) setLastSentAt(new Date().toISOString());
            if (status === 401 || status === 409) {
              stopped = true;
              void loadRef.current();
            }
          })
          .catch(() => undefined);
      },
      (problem) => setGps(problem.code === problem.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
    );
    return () => {
      stopped = true;
      navigator.geolocation.clearWatch(watch);
    };
  }, [tracking, native, token]);

  // In the browser: keep the screen awake while sharing, or the phone stops the page.
  useEffect(() => {
    if (!tracking || native) return undefined;
    let lock: { release?: () => Promise<void> } | null = null;
    const ask = async () => {
      try {
        lock = await (navigator as Navigator & { wakeLock?: { request: (kind: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen") ?? null;
      } catch {
        // Not offered here; the notice asks the driver to keep the page open.
      }
    };
    void ask();
    const onVisible = () => {
      if (document.visibilityState === "visible") void ask();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release?.().catch(() => undefined);
    };
  }, [tracking, native]);

  // In the Android app: the background service shares the location even with the screen off.
  useEffect(() => {
    if (!native || !token || !jobId) return undefined;
    let cancelled = false;
    if (!tracking) {
      void nativeBackgroundTracking.stop("trip_step", jobId).catch(() => undefined);
      return undefined;
    }
    const start = async () => {
      try {
        const { Geolocation } = await import("@capacitor/geolocation");
        const current = await Geolocation.checkPermissions();
        const granted = current.location === "granted" || (await Geolocation.requestPermissions()).location === "granted";
        if (cancelled) return;
        if (!granted) {
          setGps("denied");
          return;
        }
        await nativeBackgroundTracking.start({
          jobId,
          technicianId: `fleet-${jobId}`,
          endpointUrl: driverLocationUrl(),
          token,
          sequenceFloor: Date.now(),
        });
        if (!cancelled) setGps("on");
      } catch {
        if (!cancelled) setGps("unavailable");
      }
    };
    void start();
    return () => {
      cancelled = true;
    };
  }, [native, tracking, token, jobId]);

  // The job is over: the app's service stops too.
  useEffect(() => {
    if (native && jobId && (state === "over" || state === "invalid")) {
      void nativeBackgroundTracking.stop("trip_over", jobId).catch(() => undefined);
    }
  }, [native, state, jobId]);

  const doStep = async () => {
    const next = view?.job.nextStep;
    if (!next || busy) return;
    setBusy(true);
    setStepError(null);
    try {
      setView(await sendDriverStep(token, next.status));
    } catch (problem) {
      if (problem instanceof FleetError && problem.status === 409 && problem.code === "trip_over") setState("over");
      else {
        setStepError(problem instanceof FleetError && problem.code === "step_changed" ? null : t("driver.retry"));
        await load();
      }
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <div className="tp-top dt-top">
      <span className="dt-brand"><b>ResQNow</b></span>
      <button type="button" className="tp-lang tp-press" aria-label={t("lang.change")} onClick={() => setLanguageOpen(true)}>
        <MaterialSymbol name="translate" />
        <span lang={lang}>{languageName}</span>
      </button>
    </div>
  );

  if (state !== "ready" || !view) {
    const message = state === "loading" ? t("common.loading") : state === "over" ? t("driver.over") : state === "invalid" ? t("driver.invalid") : t("driver.retry");
    return (
      <div className="tp is-bare dt" lang={lang} data-testid="driver-trip" data-state={state}>
        <div className="tp-in">
          {header}
          <section className="dt-card dt-end">
            <MaterialSymbol name={state === "over" ? "task_alt" : state === "loading" ? "schedule" : "info"} />
            <p role="status">{message}</p>
            {state === "error" ? <button type="button" className="tp-big tp-press" onClick={() => void load()}>{t("common.loadAgain")}</button> : null}
          </section>
        </div>
        <TechLanguageSheet open={languageOpen} onClose={() => setLanguageOpen(false)} />
      </div>
    );
  }

  const { job, customer, pickup, drop, vehicle, owner, driver } = view;
  const goingToDrop = ["vehicle_loaded", "enroute_drop", "arrived_drop"].includes(job.status);
  const place = goingToDrop && drop ? drop : pickup;
  const navigateTo = directionsLink(place);
  const next = job.nextStep;
  const waitingForPay = job.status === "payment_pending" && !job.paid;

  return (
    <div className="tp is-bare dt" lang={lang} data-testid="driver-trip" data-state="ready" data-status={job.status}>
      <div className="tp-in">
        {header}
        <h1 className="tp-h1 tp-pj">{t("driver.hello", { name: driver.name })}</h1>
        <p className="tp-sub">
          {techServiceName(lang, job.serviceType)}
          {vehicle.number ? ` · ${t("driver.truck", { number: vehicle.number })}` : ""}
        </p>

        <section className="dt-card" data-testid="driver-customer">
          <small>{t("driver.customer")}</small>
          <b className="dt-name">{customer.name}</b>
          {job.vehicleModel || job.vehicleType ? <span className="dt-line">{[job.vehicleModel, job.vehicleType].filter(Boolean).join(" · ")}</span> : null}
          {customer.phone ? (
            <a className="tp-big is-ink tp-press" href={tel(customer.phone)} data-testid="driver-call-customer">
              <MaterialSymbol name="call" />
              {t("driver.callCustomer")}
            </a>
          ) : null}
        </section>

        <section className="dt-card" data-testid="driver-place">
          <small>{t(goingToDrop && drop ? "driver.drop" : "driver.pickup")}</small>
          <span className="dt-address">{place?.address || "—"}</span>
          {navigateTo ? (
            <a className="tp-big tp-press" href={navigateTo} target="_blank" rel="noreferrer" data-testid="driver-navigate">
              <MaterialSymbol name="navigation" />
              {t("driver.navigate")}
            </a>
          ) : null}
          {drop && !goingToDrop && drop.address ? <span className="dt-line">{t("driver.drop")}: {drop.address}</span> : null}
        </section>

        {job.cashToCollect ? (
          <section className="tp-note" data-testid="driver-cash">
            <div className="tp-note-row">
              <MaterialSymbol name="payments" />
              <div><b>{t("driver.collectCash", { amount: techRupees(job.cashToCollect) })}</b></div>
            </div>
          </section>
        ) : null}
        {job.paid && job.status === "payment_pending" ? <p className="dt-ok" role="status"><MaterialSymbol name="check_circle" />{t("driver.paid")}</p> : null}
        {waitingForPay ? <p className="tp-sub" role="status">{t("driver.waitPay")}</p> : null}

        {next ? (
          <button type="button" className={cn("tp-big dt-step tp-press", next.step === "close" && "is-ink")} disabled={busy} onClick={() => void doStep()} data-testid="driver-step" data-step={next.step}>
            {busy ? t("common.saving") : t(`driver.step.${next.step}` as TechTextKey)}
          </button>
        ) : null}
        {stepError ? <p className="tp-error" role="alert">{stepError}</p> : null}

        {tracking ? (
          <section className={cn("dt-share", gps === "on" ? "is-on" : gps === "idle" ? "" : "is-off")} data-testid="driver-sharing" data-gps={gps}>
            <MaterialSymbol name={gps === "on" ? "my_location" : "location_off"} />
            <span>
              <b>{gps === "on" ? t("driver.sharing") : gps === "idle" ? t("common.loading") : t("driver.locationOff")}</b>
              <span>{native ? t("driver.inApp") : lastSentAt ? techTime(lang, lastSentAt) : t("driver.keepOpen")}</span>
            </span>
          </section>
        ) : null}

        {!inApp && tracking ? (
          <a className="tp-big is-plain tp-press" href={`resqnow://auth/d/${token}`} data-testid="driver-open-app">
            {t("driver.getApp")}
          </a>
        ) : null}

        {owner.phone ? (
          <a className="tp-remove dt-owner" href={tel(owner.phone)}>
            <MaterialSymbol name="call" />
            {t("driver.callOwner")}{owner.name ? ` · ${owner.name}` : ""}
          </a>
        ) : null}
      </div>
      <TechLanguageSheet open={languageOpen} onClose={() => setLanguageOpen(false)} />
    </div>
  );
}
