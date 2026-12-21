import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import CashReceiptConfirmation from "@/components/technician/CashReceiptConfirmation";
import { FleetRoadMap, type RoadPin } from "@/components/technician/app/FleetRoadMap";
import { TechBack, TechSheet, TechSwitch } from "@/components/technician/app/TechUi";
import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";
import { apiFetch, readJsonSafely } from "@/lib/api";
import {
  loadFleetBoard,
  sendTrip,
  setFleetMode,
  takeTripBack,
  whatsappLink,
  type FleetBoard,
  type FleetJob,
  type SentTrip,
} from "@/lib/fleetTrips";
import { techInitials, useVehicleTypeName } from "@/lib/technicianApp";
import { techServiceName, techTime, useTechText } from "@/lib/technicianLanguage";
import type { TechTextKey } from "@/lib/technicianText";
import { cn } from "@/lib/utils";

const REFRESH_MS = 15_000;
const STATUS_WORDS = new Set(["accepted", "en_route_pickup", "arrived_pickup", "vehicle_loaded", "enroute_drop", "arrived_drop", "service_completed", "payment_pending"]);
const PAID = new Set(["paid", "completed"]);

/**
 * The fleet owner's board: the switch that sends jobs to drivers, every truck on a map,
 * and each running job with who carries it. One action per job, in plain words.
 */
export default function TechRoad({ onBack, onOpenTeam }: { onBack: () => void; onOpenTeam: () => void }) {
  const { lang, t } = useTechText();
  const typeName = useVehicleTypeName();
  const { token, technician, refreshTechnician } = useTechnicianAuth();
  const [board, setBoard] = useState<FleetBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState<FleetJob | null>(null);
  const [driverId, setDriverId] = useState<string | null>(null);
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [sent, setSent] = useState<SentTrip | null>(null);

  const refresh = useCallback(async () => {
    try {
      setBoard(await loadFleetBoard());
      setError(null);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t("common.loadAgain"));
    }
  }, [t]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      await refresh();
      return true;
    } catch (problem) {
      toast.error(problem instanceof Error ? problem.message : t("driver.retry"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = (job: FleetJob, status: string) => run(async () => {
    const response = await apiFetch(`/api/service-requests/${encodeURIComponent(job.id)}/technician-status`, {
      technician: true,
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    const body = await readJsonSafely<{ error?: string }>(response);
    if (!response.ok) throw new Error(body?.error || t("driver.retry"));
  });

  const openPicker = (job: FleetJob) => {
    const free = board?.drivers.find((driver) => driver.status === "active" && !driver.busyWith && driver.vehicle);
    setDriverId(job.trip?.driver?.id ?? free?.id ?? null);
    setVehicleId(job.trip?.vehicle?.id ?? free?.vehicle?.id ?? null);
    setPicking(job);
  };

  const pickDriver = (id: string) => {
    setDriverId(id);
    // A driver's own truck goes with them unless the owner picks another.
    const own = board?.drivers.find((driver) => driver.id === id)?.vehicle?.id;
    const ownFree = own && board?.vehicles.some((vehicle) => vehicle.id === own && (!vehicle.busyWith || vehicle.busyWith === picking?.id));
    if (ownFree) setVehicleId(own);
  };

  const send = () => {
    if (!picking || !driverId || !vehicleId) return;
    const job = picking;
    void run(async () => {
      const result = await sendTrip(job.id, driverId, vehicleId);
      setPicking(null);
      setSent(result);
    });
  };

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t("road.copied"));
    } catch {
      window.prompt(t("road.copy"), link);
    }
  };

  const share = async (link: string, name: string) => {
    try {
      await navigator.share({ title: "ResQNow", text: `ResQNow job for ${name}`, url: link });
    } catch {
      // Closed without sharing.
    }
  };

  const pins = useMemo<RoadPin[]>(() => {
    if (!board) return [];
    const list: RoadPin[] = [];
    for (const job of board.jobs) {
      if (job.pickup && !["vehicle_loaded", "enroute_drop", "arrived_drop", "service_completed", "payment_pending"].includes(job.status)) {
        list.push({ id: `c-${job.id}`, lat: job.pickup.lat, lng: job.pickup.lng, kind: "customer", label: job.customerName });
      }
      if (job.trip?.location) {
        list.push({ id: `t-${job.id}`, lat: job.trip.location.lat, lng: job.trip.location.lng, kind: "truck", label: job.trip.vehicle?.number || job.trip.driver?.name || "Truck", quiet: job.trip.quiet });
      }
    }
    return list;
  }, [board]);

  const statusWord = (status: string) => t((STATUS_WORDS.has(status) ? `road.status.${status}` : "road.status.other") as TechTextKey);

  const tripLine = (job: FleetJob) => {
    const trip = job.trip;
    if (!trip) return null;
    const name = trip.driver?.name || "Driver";
    if (trip.quiet) {
      return { tone: "is-wait", icon: "location_off", text: t("road.quiet", { time: techTime(lang, trip.lastSeenAt || trip.sentAt), name }) };
    }
    if (trip.lastSeenAt) return { tone: "is-ok", icon: "my_location", text: t("road.live", { time: techTime(lang, trip.lastSeenAt) }) };
    if (trip.openedAt) return { tone: "is-ok", icon: "check_circle", text: t("road.opened") };
    return { tone: "is-off", icon: "schedule", text: t("road.notOpened") };
  };

  const modeOn = Boolean(board?.fleetDispatch);
  const readyDrivers = board?.drivers.filter((driver) => driver.status === "active") ?? [];

  return (
    <div id="dashboard-road" data-testid="technician-road">
      <TechBack onClick={onBack} />
      <div className="tp-head">
        <h1 className="tp-h1 tp-pj">{t("road.title")}</h1>
        <button type="button" className="tp-round tp-press" aria-label={t("common.loadAgain")} disabled={busy} onClick={() => void refresh()}>
          <MaterialSymbol name="refresh" />
        </button>
      </div>

      {error ? <p className="tp-error" role="alert">{error}</p> : null}
      {!board && !error ? <p className="tp-empty">{t("common.loading")}</p> : null}

      {board ? (
        <>
          <section className="tp-list fr-mode" data-testid="fleet-mode">
            <div className="tp-row is-tall">
              <span className="tp-text">
                <b>{t("road.modeTitle")}</b>
                <span className="is-wrap">{modeOn ? t("road.free", { n: board.freeUnits }) : t("road.modeSub")}</span>
              </span>
              <TechSwitch
                label={t("road.modeTitle")}
                checked={modeOn}
                disabled={busy}
                onChange={(next) => void run(async () => { await setFleetMode(next); await refreshTechnician(); })}
              />
            </div>
          </section>

          {board.readyUnits < 1 ? (
            <section className="tp-note" data-testid="fleet-no-drivers">
              <div className="tp-note-row">
                <MaterialSymbol name="groups" />
                <div><b>{t("road.noDrivers")}</b></div>
              </div>
              <button type="button" className="tp-big is-ink tp-press" onClick={onOpenTeam}>{t("road.openTeam")}</button>
            </section>
          ) : null}

          {modeOn && pins.length ? (
            <>
              <h2 className="tp-h2">{t("road.map")}</h2>
              <div className="fr-map" data-testid="fleet-map"><FleetRoadMap pins={pins} label={t("road.map")} /></div>
            </>
          ) : null}

          {modeOn ? (
            <div className="tp-list" style={{ marginTop: 14 }} data-testid="fleet-jobs">
              {board.jobs.length === 0 ? <p className="tp-empty">{t("road.noJobs")}</p> : null}
              {board.jobs.map((job) => {
                const line = tripLine(job);
                const paid = PAID.has(String(job.paymentStatus || ""));
                const cashJob = { id: job.id, status: job.status, isTowing: job.towing, payment_method: job.paymentMethod, payment_status: job.paymentStatus, cash_payment_intent: job.cashPaymentIntent };
                return (
                  <div key={job.id} className="tp-person fr-job" data-testid="fleet-job" data-status={job.status}>
                    <div className="tp-person-top">
                      <span className="tp-face" aria-hidden="true">{techInitials(job.customerName)}</span>
                      <span className="tp-text">
                        <b>{techServiceName(lang, job.serviceType)} · {job.customerName}</b>
                        <span className="is-wrap">{job.address || ""}</span>
                      </span>
                      <span className="tp-state is-ok">{statusWord(job.status)}</span>
                    </div>

                    {job.trip ? (
                      <div className="fr-trip">
                        <MaterialSymbol name="local_shipping" />
                        <span className="tp-text">
                          <b>{job.trip.driver?.name || t("team.role.driver")}{job.trip.vehicle?.number ? ` · ${job.trip.vehicle.number}` : ""}</b>
                          {line ? <span className={cn("tp-state", line.tone)} data-testid="fleet-trip-state"><MaterialSymbol name={line.icon} />{line.text}</span> : null}
                        </span>
                      </div>
                    ) : null}

                    {job.status === "assigned" ? (
                      <button type="button" className="tp-big tp-press" disabled={busy} onClick={() => void changeStatus(job, "accepted")}>
                        {t("road.acceptFirst")}
                      </button>
                    ) : null}

                    {!job.trip && job.canAssign ? (
                      <button type="button" className="tp-big tp-press" disabled={busy} onClick={() => openPicker(job)} data-testid="fleet-send">
                        <MaterialSymbol name="send" />
                        {t("road.send")}
                      </button>
                    ) : null}

                    {job.trip ? (
                      <div className="tp-two">
                        {job.trip.driver?.phone ? (
                          <a className="tp-pill is-call tp-press" href={`tel:${job.trip.driver.phone.replace(/\s+/g, "")}`}>
                            <MaterialSymbol name="call" />
                            {t("road.callDriver", { name: job.trip.driver.name })}
                          </a>
                        ) : <span />}
                        {job.canAssign ? (
                          <button type="button" className="tp-pill is-soft tp-press" disabled={busy} onClick={() => openPicker(job)}>
                            {t("road.change")}
                          </button>
                        ) : null}
                      </div>
                    ) : null}

                    {job.status === "service_completed" ? (
                      <button type="button" className="tp-big is-ink tp-press" disabled={busy} onClick={() => void changeStatus(job, "payment_pending")}>
                        {t("driver.step.payment")}
                      </button>
                    ) : null}
                    {job.status === "payment_pending" && !paid && job.paymentMethod !== "cash" ? (
                      <p className="tp-sub" role="status">{t("road.waitPay")}</p>
                    ) : null}
                    <CashReceiptConfirmation job={cashJob} token={token} technicianId={technician?.id} onConfirmed={refresh} onStale={refresh} />
                    {job.status === "payment_pending" && paid ? (
                      <button type="button" className="tp-big tp-press" disabled={busy} onClick={() => void changeStatus(job, "closed")} data-testid="fleet-close">
                        {t("road.closeJob")}
                      </button>
                    ) : null}
                    {job.trip && job.canAssign ? (
                      <button type="button" className="tp-remove" disabled={busy} onClick={() => void run(() => takeTripBack(job.id))}>
                        {t("road.takeBack")}
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </>
      ) : null}

      <TechSheet open={Boolean(picking)} onClose={() => setPicking(null)} title={t("road.pickDriver")}>
        <div role="radiogroup" aria-label={t("road.pickDriver")} data-testid="fleet-drivers">
          {readyDrivers.map((driver) => {
            const busyElsewhere = Boolean(driver.busyWith && driver.busyWith !== picking?.id);
            return (
              <button
                key={driver.id}
                type="button"
                role="radio"
                aria-checked={driverId === driver.id}
                disabled={busyElsewhere}
                className={cn("tp-pick tp-press", driverId === driver.id && "is-on")}
                onClick={() => pickDriver(driver.id)}
              >
                <span>
                  {driver.name}
                  <small> {busyElsewhere ? t("road.busy") : driver.vehicle?.number || t("road.noTruck")}</small>
                </span>
                {driverId === driver.id ? <MaterialSymbol name="check_circle" /> : null}
              </button>
            );
          })}
        </div>
        <h2 className="tp-h2">{t("road.pickTruck")}</h2>
        <div role="radiogroup" aria-label={t("road.pickTruck")} data-testid="fleet-trucks">
          {(board?.vehicles ?? []).filter((vehicle) => vehicle.status !== "offline").map((vehicle) => {
            const busyElsewhere = Boolean(vehicle.busyWith && vehicle.busyWith !== picking?.id);
            return (
              <button
                key={vehicle.id}
                type="button"
                role="radio"
                aria-checked={vehicleId === vehicle.id}
                disabled={busyElsewhere}
                className={cn("tp-pick tp-press", vehicleId === vehicle.id && "is-on")}
                onClick={() => setVehicleId(vehicle.id)}
              >
                <span>
                  {vehicle.number}
                  <small> {busyElsewhere ? t("road.busy") : typeName(vehicle.type || "")}</small>
                </span>
                {vehicleId === vehicle.id ? <MaterialSymbol name="check_circle" /> : null}
              </button>
            );
          })}
        </div>
        <button type="button" className="tp-big tp-press" disabled={busy || !driverId || !vehicleId} onClick={send} data-testid="fleet-send-now">
          <MaterialSymbol name="send" />
          {t("road.sendTo", { name: board?.drivers.find((driver) => driver.id === driverId)?.name || "" })}
        </button>
      </TechSheet>

      <TechSheet open={Boolean(sent)} onClose={() => setSent(null)} title={t("road.sentTitle", { name: sent?.driver.name || "" })} sub={t("road.sentSub")}>
        {sent ? (
          <div data-testid="fleet-sent">
            <p className="fr-link" data-testid="fleet-link">{sent.link}</p>
            <a
              className="tp-big tp-press fr-wa"
              href={whatsappLink(sent.driver.phone, `ResQNow job for ${sent.driver.name}${sent.vehicle.number ? ` (${sent.vehicle.number})` : ""}. Open: ${sent.link}`)}
              target="_blank"
              rel="noreferrer"
            >
              <MaterialSymbol name="chat" />
              {t("road.whatsapp")}
            </a>
            <div className="tp-two">
              <button type="button" className="tp-pill is-soft tp-press" onClick={() => void copy(sent.link)}>
                <MaterialSymbol name="content_copy" />
                {t("road.copy")}
              </button>
              {typeof navigator !== "undefined" && "share" in navigator ? (
                <button type="button" className="tp-pill is-soft tp-press" onClick={() => void share(sent.link, sent.driver.name)}>
                  <MaterialSymbol name="send" />
                  {t("road.share")}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </TechSheet>
    </div>
  );
}
