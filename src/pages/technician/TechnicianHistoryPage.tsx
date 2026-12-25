import { useEffect, useState } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { LoadMore } from "@/components/LoadMore";
import MaterialSymbol from "@/components/home/MaterialSymbol";
import { TechPage } from "@/components/technician/app/TechUi";
import { useSocket } from "@/contexts/SocketContext";
import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";
import { useLatestCallback } from "@/hooks/useLatestCallback";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { apiFetch } from "@/lib/api";
import { PAGE_SIZE, fetchJobPage, joinPages, type Show } from "@/lib/bookingPages";
import { serviceArt } from "@/lib/services";
import { techDayLabel, techRupees, techServiceName, techTime, useTechText } from "@/lib/technicianLanguage";
import type { TechTextKey } from "@/lib/technicianText";
import { buildOrderOverviewCounts, type DashboardOrderRecord } from "@/utils/technicianDashboard";
import { normalizeTechnicianStatus, type TechnicianStatus } from "@/utils/technicianStatus";
import { cn } from "@/lib/utils";

type JobHistoryItem = {
    id: string;
    service_type?: string | null;
    vehicle_type?: string | null;
    vehicle_model?: string | null;
    address?: string | null;
    status?: string | null;
    created_at?: string | null;
    amount?: number | null;
    technicianEstimatedEarning?: number | null;
    technician_estimated_earning?: number | null;
};

type Filter = "all" | "completed" | "cancelled";
const SHOWN: Record<Filter, Show | undefined> = { all: undefined, completed: "done", cancelled: "cancelled" };

const earned = (job: JobHistoryItem) => job.technicianEstimatedEarning ?? job.technician_estimated_earning ?? job.amount;

/** The technician's open jobs, for the counts at the top. The smallest page: it always holds every open job. */
async function fetchOpenJobs(signal?: AbortSignal): Promise<DashboardOrderRecord[]> {
    const response = await apiFetch("/api/technicians/requests?limit=1", { technician: true, signal });
    if (!response.ok) throw new Error(`Requests failed (${response.status})`);
    const jobs = await response.json();
    return Array.isArray(jobs) ? jobs : [];
}

type StateLook = { label: TechTextKey; icon: string; tone: string };
const DONE: StateLook = { label: "jobs.state.done", icon: "check_circle", tone: "is-ok" };
const going = (label: TechTextKey, icon: string): StateLook => ({ label, icon, tone: "is-wait" });
/** How a job's state reads at the end of its row: always in words, never the server's code (T-49). */
const STATE_LOOK: Record<TechnicianStatus, StateLook> = {
    completed: DONE,
    paid: DONE,
    closed: DONE,
    cancelled: { label: "jobs.state.cancelled", icon: "cancel", tone: "is-void" },
    rejected: { label: "jobs.state.rejected", icon: "block", tone: "is-off" },
    pending: going("jobs.new", "schedule"),
    assigned: going("jobs.assigned", "schedule"),
    accepted: going("jobs.accepted", "schedule"),
    "en-route": going("road.status.en_route_pickup", "navigation"),
    en_route_pickup: going("road.status.en_route_pickup", "navigation"),
    arrived: going("road.status.arrived_pickup", "location_on"),
    arrived_pickup: going("road.status.arrived_pickup", "location_on"),
    vehicle_loaded: going("road.status.vehicle_loaded", "local_shipping"),
    enroute_drop: going("road.status.enroute_drop", "local_shipping"),
    arrived_drop: going("road.status.arrived_drop", "location_on"),
    service_completed: going("road.status.service_completed", "build"),
    "in-progress": going("jobs.state.working", "build"),
    payment_pending: going("jobs.state.payment", "payments"),
};
/** The status helper turns a word it does not know into "pending"; such a job is simply under way. */
const stateLook = (raw: string) => {
    const state = normalizeTechnicianStatus(raw);
    return state === "pending" && !["pending", "requested"].includes(raw) ? going("road.status.other", "build") : STATE_LOOK[state];
};

const TechnicianHistoryPage = () => {
    const { technician, token } = useTechnicianAuth();
    const { socket, isConnected } = useSocket();
    const { lang, t } = useTechText();
    const queryClient = useQueryClient();
    const [filter, setFilter] = useState<Filter>("all");

    const signedIn = Boolean(technician && token);
    const jobsKey = ["technician-jobs", technician?.id];
    const history = useInfiniteQuery({
        queryKey: [...jobsKey, "history", filter],
        queryFn: ({ pageParam, signal }) => fetchJobPage<JobHistoryItem>({ limit: PAGE_SIZE, show: SHOWN[filter], before: pageParam }, signal),
        initialPageParam: null as string | null,
        getNextPageParam: (page) => page.next,
        enabled: signedIn,
        placeholderData: keepPreviousData, // keeps the counts in place while another part of the list loads
    });
    const openJobs = useQuery({ queryKey: [...jobsKey, "open"], queryFn: ({ signal }) => fetchOpenJobs(signal), enabled: signedIn });

    const refresh = useLatestCallback(() => void queryClient.invalidateQueries({ queryKey: jobsKey }));
    useLiveRefresh(refresh, { enabled: signedIn, live: isConnected, everyMs: 20_000, liveMs: 120_000 });

    useEffect(() => {
        if (!socket || !technician?.id) return;
        const handleStatusUpdate = (payload: { status?: string } | null) => {
            const status = String(payload?.status || "").toLowerCase();
            if (!status || ["paid", "completed", "cancelled", "payment_pending"].includes(status)) {
                refresh();
            }
        };
        socket.on("job:list_update", refresh);
        socket.on("job:status_update", handleStatusUpdate);
        socket.on("dashboard:stats_update", refresh);
        return () => {
            socket.off("job:list_update", refresh);
            socket.off("job:status_update", handleStatusUpdate);
            socket.off("dashboard:stats_update", refresh);
        };
    }, [socket, technician?.id, refresh]);

    const jobs = joinPages(history.data?.pages);
    const counts = history.data?.pages[0]?.counts;
    const now = buildOrderOverviewCounts(openJobs.data ?? []);
    const filters: Array<{ key: Filter; label: TechTextKey; count: number }> = [
        { key: "all", label: "jobs.filterAll", count: counts?.all ?? 0 },
        { key: "completed", label: "jobs.filterDone", count: counts?.done ?? 0 },
        { key: "cancelled", label: "jobs.filterCancelled", count: counts?.cancelled ?? 0 },
    ];

    // Newest first; jobs on the same day share a heading.
    const days: Array<{ label: string; jobs: JobHistoryItem[] }> = [];
    jobs.forEach((job) => {
        const label = techDayLabel(lang, job.created_at);
        const last = days[days.length - 1];
        if (last && last.label === label) last.jobs.push(job);
        else days.push({ label, jobs: [job] });
    });

    return (
        <TechPage tab="jobs" testId="technician-jobs">
            <h1 className="tp-h1 tp-pj">{t("jobs.title")}</h1>

            <p className="tp-day" style={{ marginTop: 12 }}>{t("jobs.now")}</p>
            <div className="tp-now" data-testid="jobs-now">
                <div className={cn(now.newOrders > 0 && "is-hot")}><b>{now.newOrders}</b>{t("jobs.new")}</div>
                <div><b>{now.assigned}</b>{t("jobs.assigned")}</div>
                <div><b>{now.acknowledged}</b>{t("jobs.accepted")}</div>
                <div><b>{now.inProgress}</b>{t("jobs.working")}</div>
            </div>

            <p className="tp-day">{t("jobs.all")}</p>
            <div className="tp-seg" role="radiogroup" aria-label={t("jobs.show")}>
                {filters.map((item) => (
                    <button
                        key={item.key}
                        type="button"
                        role="radio"
                        aria-checked={filter === item.key}
                        className={cn("tp-press", filter === item.key && "is-on")}
                        onClick={() => setFilter(item.key)}
                    >
                        <b>{item.count}</b>
                        {t(item.label)}
                    </button>
                ))}
            </div>

            {history.isError && !jobs.length ? (
                <div className="tp-list" style={{ marginTop: 14 }}>
                    <p className="tp-empty" role="alert">{t("jobs.failed")}</p>
                    <button type="button" className="tp-big is-plain tp-press" onClick={() => void history.refetch()}>{t("common.loadAgain")}</button>
                </div>
            ) : history.isPending || history.isPlaceholderData ? (
                <p className="tp-empty" role="status">{t("common.loading")}</p>
            ) : jobs.length === 0 ? (
                <div className="tp-list" style={{ marginTop: 14 }}><p className="tp-empty">{t("jobs.none")}</p></div>
            ) : (
                days.map((day, index) => (
                    <section key={`${day.label}-${index}`}>
                        {day.label ? <p className="tp-day">{day.label}</p> : null}
                        <div className="tp-list" style={day.label ? undefined : { marginTop: 14 }}>
                            {day.jobs.map((job) => {
                                const status = String(job.status || "").toLowerCase();
                                const look = stateLook(status);
                                const art = serviceArt(job.service_type);
                                const kind = String(job.vehicle_type || "");
                                const vehicle = [kind ? kind[0].toUpperCase() + kind.slice(1) : "", job.vehicle_model].filter(Boolean).join(" · ");
                                const amount = earned(job);
                                return (
                                    <div key={job.id} className="tp-row is-tall" data-testid="job-row" data-status={status}>
                                        <span className="tp-thumb" aria-hidden="true">
                                            {art ? <img src={art} alt="" draggable={false} /> : <MaterialSymbol name="build" />}
                                        </span>
                                        <span className="tp-text">
                                            <b>{techServiceName(lang, job.service_type)}</b>
                                            <span>{[vehicle, techTime(lang, job.created_at)].filter(Boolean).join(" · ")}</span>
                                            {job.address ? <span>{job.address}</span> : null}
                                        </span>
                                        <span className="tp-end is-in">
                                            {amount ? <b>{techRupees(amount)}</b> : null}
                                            <span className={cn("tp-state", look.tone)}>
                                                <MaterialSymbol name={look.icon} />
                                                {t(look.label)}
                                            </span>
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                ))
            )}
            {history.hasNextPage && !history.isPlaceholderData ? (
                <LoadMore className="tp-big is-plain tp-press" label={t(history.isFetchNextPageError ? "common.loadAgain" : "jobs.more")} loadingLabel={t("common.loading")} loading={history.isFetchingNextPage} auto={!history.isFetchNextPageError} onMore={() => void history.fetchNextPage()} />
            ) : null}
        </TechPage>
    );
};

export default TechnicianHistoryPage;
