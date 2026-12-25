import { loadRazorpay } from '@/lib/razorpayLoader';
import React, { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";
import { TechnicianJobModal, JobRequest } from "@/components/technician/TechnicianJobModal";
import MaterialSymbol from "@/components/home/MaterialSymbol";
import { JobKeyStrip, JobLocationBox, JobSays, JobVehicleRow } from "@/components/technician/JobCardParts";
import { formatKm, formatMinutes, formatRupees, sentenceCase } from "@/lib/technicianJobCard";
import { readJobDetails } from "@/lib/technicianJobDetails";
import { fetchTechnicianOffer, offerDeadline, readOfferNumber } from "@/lib/technicianJobOffer";
import { announcePushedJobOffer, offerRequestId, onClosedJobOffer, onPushedJobOffer } from "@/lib/jobOfferEvents";
import { canHandJobOver, jobStepBody, tooFarAsk, type ReasonAsk } from "@/lib/technicianJobSteps";
import { useTechText } from "@/lib/technicianLanguage";
import { JOB_ALERT_SOUND_URL } from "@/lib/jobAlertSound";
import JobAlertsBanner from "@/components/technician/JobAlertsBanner";
import { toast } from "sonner";
import { BusyLabel, LoadingLine } from "@/components/loading/LoadingLine";
import PageLoading from "@/components/loading/PageLoading";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import TechnicianJobCompletion from "@/components/technician/TechnicianJobCompletion";
import io, { Socket } from "socket.io-client";
import TechnicianJobMap from "@/components/technician/TechnicianJobMap";
import CancelledJobCard, { CancelledJobDetails } from "@/components/technician/CancelledJobCard";
import JobReasonSheet from "@/components/technician/JobReasonSheet";
import { apiFetch, apiUrl, FRONTEND_ONLY_MODE, getRequiredApiBaseUrl, readJsonSafely } from "@/lib/api";
import TechFleet from "@/components/technician/app/TechFleet";
import TechHome from "@/components/technician/app/TechHome";
import TechMessages from "@/components/technician/app/TechMessages";
import TechTeam from "@/components/technician/app/TechTeam";
import TechRoad from "@/components/technician/app/TechRoad";
import { TechPage } from "@/components/technician/app/TechUi";
import { useTechnicianActiveJob } from "@/hooks/useTechnicianActiveJob";
import { useRoadRouteEstimate } from "@/hooks/useRoadRouteEstimate";
import { resolveActiveJobNavigationTarget } from "@/lib/activeJobNavigation";
import { defaultNavigationVehicleMode } from "@/lib/navigation/technicianNavigation";
import { useTechnicianTowingManagement } from "@/hooks/useTechnicianTowingManagement";
import {
  formatTechnicianStatus,
  isTechnicianCompletionStatus,
  normalizeTechnicianStatus,
} from "@/utils/technicianStatus";
import {
  buildEarningsBreakdown,
  calculateRewardPoints,
  countEnabledVehicleTypes,
  countJobsDoneToday,
} from "@/utils/technicianDashboard";
import { isTowingTechnician as isTowingTechnicianRole } from "@/utils/technicianRole";
import { useTechnicianJob } from "@/contexts/TechnicianJobContext";
import { useLatestCallback } from "@/hooks/useLatestCallback";
import { pollWhileVisible, useLiveRefresh } from "@/hooks/useLiveRefresh";
import { useOpenJobOffers } from "@/hooks/useOpenJobOffers";
import { getTowingAction } from "@/lib/towingActionState";
import {
  getTechnicianActiveJobNavigation,
  getTechnicianActiveJobPath,
} from "@/lib/technicianActiveJobRoute";
import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import type { FleetVehicle, FleetVehicleInput, TeamEmployee, TeamEmployeeInput } from "@/types/towingManagement";

// The newest jobs, and every open one however old it is.
const JOBS_PATH = "/api/technicians/requests?limit=50";
const isOver = (job: any) => ["paid", "completed", "closed", "cancelled", "rejected"].includes(normalizeTechnicianStatus(job?.status));

const TechnicianDashboard = () => {
  const { technician, isOnline, setIsOnline, isLoading } = useTechnicianAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [stats, setStats] = useState<{ jobs: number; earnings: number; today: number; todayJobs?: number }>({ jobs: 0, earnings: 0, today: 0 });
  const [incomingJob, setIncomingJob] = useState<JobRequest | null>(null);
  const [incomingJobUnavailable, setIncomingJobUnavailable] = useState(false);
  const [incomingJobUnavailableMessage, setIncomingJobUnavailableMessage] = useState("This job has already been taken by another technician.");

  // Modals & Completion
  const [showJobModal, setShowJobModal] = useState(false);
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const [lastEarned, setLastEarned] = useState(0);
  const [isJobActionLoading, setIsJobActionLoading] = useState(false);
  const [reasonAsk, setReasonAsk] = useState<ReasonAsk | null>(null);
  const { t } = useTechText();

  const [jobHistory, setJobHistory] = useState<any[]>([]);
  const [earningsHistory, setEarningsHistory] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [currentLocation, setCurrentLocation] = useState<{ lat: number, lng: number } | null>(null);
  const [cancelledJob, setCancelledJob] = useState<CancelledJobDetails | null>(null);
  const [isCancelled, setIsCancelled] = useState(false);
  const [financials, setFinancials] = useState({ total_earnings: 0, pending_dues: 0 });
  const [walletSummary, setWalletSummary] = useState<any | null>(null);
  const [dashboardTechnician, setDashboardTechnician] = useState<any | null>(null);
  const [fleetDialogOpen, setFleetDialogOpen] = useState(false);
  const [employeeDialogOpen, setEmployeeDialogOpen] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<FleetVehicle | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<TeamEmployee | null>(null);
  const isNativePlatform = Capacitor.isNativePlatform();
  const technicianSnapshot = dashboardTechnician || technician;
  const isTowingOperator = isTowingTechnicianRole(technicianSnapshot);
  const towingManagement = useTechnicianTowingManagement(isTowingOperator);
  const { activeJob, setActiveJob, refreshActiveJob } = useTechnicianActiveJob(technician?.id, 15000);
  // For the effects below: they must not load everything again because one of these was made anew.
  const applyOnline = useLatestCallback(setIsOnline);
  const applyActiveJob = useLatestCallback(setActiveJob);
  // Where the job takes the technician now: the customer, or the drop once a tow is loaded.
  const activeJobRouteTarget = useMemo(
    () => resolveActiveJobNavigationTarget(activeJob, activeJob?.status),
    [activeJob],
  );
  const activeJobRoadRoute = useRoadRouteEstimate(
    currentLocation,
    activeJobRouteTarget,
    defaultNavigationVehicleMode(technician?.vehicle_types),
  );
  const { acceptedJobId, setAcceptedJobId, clearAcceptedJobId, acceptJob, pendingAcceptanceId, acceptanceMessage, checkAcceptance, canRetryAcceptance, retryAcceptance } = useTechnicianJob();
  const JOB_TAKEN_MESSAGE = "This job has already been taken by another technician.";

  const socketRef = useRef<Socket | null>(null);
  const [socketLive, setSocketLive] = useState(false);
  const trackingInterval = useRef<NodeJS.Timeout | null>(null);
  const trackingWanted = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const confirmationAudioContextRef = useRef<AudioContext | null>(null);
  const isOnlineRef = useRef(false);
  const activeJobIdRef = useRef<string | null>(null);
  const activeJobStatusRef = useRef<string>("");
  const activeJobAmountRef = useRef<number>(0);
  const activeJobSnapshotRef = useRef<any | null>(null);
  const acceptedJobIdRef = useRef<string | null>(acceptedJobId);
  const pendingAcceptanceRef = useRef(pendingAcceptanceId);
  pendingAcceptanceRef.current = pendingAcceptanceId;
  const checkAcceptanceRef = useRef(checkAcceptance);
  checkAcceptanceRef.current = checkAcceptance;
  const incomingJobRef = useRef<JobRequest | null>(incomingJob);
  const handledRouteJobRef = useRef<string | null>(null);
  const locationPermissionRef = useRef<"granted" | "denied" | null>(null);
  const isMountedRef = useRef(true);
  const celebratedCompletionJobRef = useRef<string | null>(null);

  const isPaidPaymentStatus = (value: unknown) =>
    ["paid", "completed"].includes(String(value || "").trim().toLowerCase());

  const isTowingJob = (job: any) =>
    Boolean(job?.isTowing);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const stopAlertSound = () => {
    if (!audioRef.current) return;
    audioRef.current.pause();
    audioRef.current.currentTime = 0;
    try {
      delete (window as any).currentSiren;
    } catch {
      // no-op
    }
  };

  const playAlertSound = () => {
    if (!audioRef.current) return;
    // Off screen, the phone's own alert rings instead (see lib/jobAlertSound).
    if (document.visibilityState !== "visible") return;
    audioRef.current.currentTime = 0;
    audioRef.current.play().catch((error) => {
      console.error("Siren play failed", error);
    });
    (window as any).currentSiren = audioRef.current;
  };

  const startLocationTracking = useLatestCallback(() => {
    if (trackingWanted.current) return;
    trackingWanted.current = true;

    const applyLocationUpdate = (latitude: number, longitude: number) => {
      setCurrentLocation({ lat: latitude, lng: longitude });
      socketRef.current?.emit("technician:location_update", {
        technicianId: technician?.id,
        lat: latitude,
        lng: longitude
      });
      apiFetch('/api/technicians/me/location', {
        method: 'PATCH',
        technician: true,
        body: JSON.stringify({ latitude, longitude })
      }).catch(console.error);
    };

    const ensureNativePermission = async () => {
      if (!isNativePlatform) return true;
      if (locationPermissionRef.current === "granted") return true;
      try {
        const current = await Geolocation.checkPermissions();
        const status = String(
          (current as any).location || (current as any).coarseLocation || (current as any).fineLocation || ""
        ).toLowerCase();
        if (status === "granted") {
          locationPermissionRef.current = "granted";
          return true;
        }
        const requested = await Geolocation.requestPermissions();
        const nextStatus = String(
          (requested as any).location || (requested as any).coarseLocation || (requested as any).fineLocation || ""
        ).toLowerCase();
        locationPermissionRef.current = nextStatus === "granted" ? "granted" : "denied";
        return locationPermissionRef.current === "granted";
      } catch (error) {
        console.warn("Location permission check failed", error);
        locationPermissionRef.current = "denied";
        return false;
      }
    };

    const fetchNativeLocation = async () => {
      try {
        const position = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 10000,
        });
        const { latitude, longitude } = position.coords;
        applyLocationUpdate(latitude, longitude);
      } catch (err) {
        console.warn("Native geolocation error", err);
      }
    };

    const fetchWebLocation = () => {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          applyLocationUpdate(latitude, longitude);
        },
        (err) => console.warn("Web geolocation error", err),
        { enableHighAccuracy: true }
      );
    };

    const start = async () => {
      if (isNativePlatform) {
        const granted = await ensureNativePermission();
        if (!granted) {
          trackingWanted.current = false;
          toast.error("Location permission is required to accept jobs.");
          return;
        }
      }
      // Went offline, or another start finished first, while the permission was being asked.
      if (!trackingWanted.current || trackingInterval.current) return;

      trackingInterval.current = setInterval(() => {
        if (isNativePlatform) {
          void fetchNativeLocation();
        } else {
          fetchWebLocation();
        }
      }, 5000);

      if (isNativePlatform) {
        void fetchNativeLocation();
      } else {
        fetchWebLocation();
      }
    };

    void start();
  });

  const stopLocationTracking = () => {
    trackingWanted.current = false;
    if (trackingInterval.current) {
      clearInterval(trackingInterval.current);
      trackingInterval.current = null;
    }
  };

  const playAcceptConfirmationSound = useLatestCallback(() => {
    try {
      if (isNativePlatform) return;
      const AudioContextClass =
        (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;

      const context: AudioContext =
        confirmationAudioContextRef.current ||
        new AudioContextClass();
      confirmationAudioContextRef.current = context;
      if (context.state === "suspended") {
        void context.resume();
      }

      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gainNode = context.createGain();

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(720, now);
      oscillator.frequency.exponentialRampToValueAtTime(1240, now + 0.18);
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      oscillator.connect(gainNode);
      gainNode.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.26);
    } catch (error) {
      console.error("Confirmation sound failed", error);
    }
  });

  const normalizeIncomingAssignedJob = useLatestCallback((payload: any) => {
    const raw = payload?.request || payload || {};
    const amountRaw =
      raw.technicianEstimatedEarning ??
      raw.technician_estimated_earning ??
      raw.estimatedEarnings ??
      raw.amount ??
      raw.service_charge ??
      raw.serviceCharge ??
      incomingJob?.amount ??
      activeJob?.amount ??
      null;
    const amount = amountRaw != null && !Number.isNaN(Number(amountRaw)) ? Number(amountRaw) : null;
    const lat = raw.location?.lat ?? raw.location_lat ?? raw.locationLat ?? incomingJob?.location?.lat ?? null;
    const lng = raw.location?.lng ?? raw.location_lng ?? raw.locationLng ?? incomingJob?.location?.lng ?? null;
    const address = raw.location?.address ?? raw.address ?? incomingJob?.location?.address ?? activeJob?.address ?? "";
    const dropLocation = raw.dropLocation || incomingJob?.dropLocation || activeJob?.dropLocation || null;

    return {
      ...raw,
      id: String(raw.id ?? raw.requestId ?? incomingJob?.id ?? activeJob?.id ?? ""),
      isTowing: Boolean(raw.isTowing),
      status: normalizeTechnicianStatus(raw.status ?? raw.current_status ?? raw.job_status),
      service_type: raw.service_type ?? raw.serviceType ?? incomingJob?.serviceType ?? activeJob?.service_type,
      vehicle_type: raw.vehicle_type ?? raw.vehicleType ?? incomingJob?.vehicleType ?? activeJob?.vehicle_type,
      contact_name: raw.contact_name ?? raw.customerName ?? incomingJob?.customerName ?? activeJob?.contact_name,
      amount,
      distance: raw.distance ?? incomingJob?.distance ?? activeJob?.distance ?? null,
      eta: raw.eta ?? incomingJob?.eta ?? activeJob?.eta ?? null,
      dropAddress: raw.dropAddress ?? raw.drop_address ?? dropLocation?.address ?? activeJob?.dropAddress ?? null,
      drop_address: raw.dropAddress ?? raw.drop_address ?? dropLocation?.address ?? activeJob?.drop_address ?? null,
      dropLocation,
      routeDistanceKm: raw.routeDistanceKm ?? raw.route_distance_km ?? incomingJob?.routeDistanceKm ?? activeJob?.routeDistanceKm ?? null,
      route_distance_km: raw.routeDistanceKm ?? raw.route_distance_km ?? incomingJob?.routeDistanceKm ?? activeJob?.route_distance_km ?? null,
      estimatedDuration: raw.estimatedDuration ?? raw.estimated_duration ?? incomingJob?.estimatedDuration ?? activeJob?.estimatedDuration ?? null,
      estimated_duration: raw.estimatedDuration ?? raw.estimated_duration ?? incomingJob?.estimatedDuration ?? activeJob?.estimated_duration ?? null,
      routeMetadata: raw.routeMetadata ?? raw.route_metadata ?? activeJob?.routeMetadata ?? null,
      routePolyline: raw.routePolyline ?? raw.route_polyline ?? raw.routeMetadata?.polyline ?? activeJob?.routePolyline ?? null,
      technicianEstimatedEarning: raw.technicianEstimatedEarning ?? raw.technician_estimated_earning ?? raw.estimatedEarnings ?? amount,
      vehicleCategory: raw.vehicleCategory ?? raw.vehicle_category ?? incomingJob?.vehicleCategory ?? activeJob?.vehicleCategory ?? null,
      cancelled_at: raw.cancelled_at ?? raw.cancelledAt ?? activeJob?.cancelled_at ?? null,
      location: { lat, lng, address },
      location_lat: lat,
      location_lng: lng,
      address,
    };
  });

  const isCancelledStatus = (status: unknown) => {
    const raw = String(status || "").trim().toLowerCase();
    return raw === "cancelled_by_user" || normalizeTechnicianStatus(raw) === "cancelled";
  };

  const buildCancelledJobDetails = (source: any, payload?: any): CancelledJobDetails | null => {
    const requestId = String(payload?.requestId ?? payload?.id ?? source?.requestId ?? source?.id ?? "").trim();
    if (!requestId) return null;

    const contactName = String(
      payload?.contact_name ??
        payload?.customerName ??
        payload?.customer_name ??
        payload?.user?.name ??
        source?.contact_name ??
        source?.customerName ??
        source?.customer_name ??
        source?.user?.name ??
        ""
    ).trim();
    const address = String(
      payload?.location?.address ??
        payload?.address ??
        source?.location?.address ??
        source?.address ??
        ""
    ).trim();
    const serviceType = String(
      payload?.service_type ??
        payload?.serviceType ??
        source?.service_type ??
        source?.serviceType ??
        ""
    ).trim();
    const cancellationReason = String(
      payload?.cancellation_reason ??
        payload?.reason ??
        source?.cancellation_reason ??
        source?.reason ??
        ""
    ).trim();
    const cancelledAt = String(
      payload?.cancelled_at ??
        payload?.cancelledAt ??
        payload?.updated_at ??
        source?.cancelled_at ??
        source?.cancelledAt ??
        source?.updated_at ??
        ""
    ).trim();

    return {
      id: requestId,
      contactName: contactName || null,
      address: address || null,
      serviceType: serviceType || null,
      cancellationReason: cancellationReason || null,
      cancelledAt: cancelledAt || null,
    };
  };

  useEffect(() => {
    // Initialize audio ref once
    audioRef.current = new Audio(JOB_ALERT_SOUND_URL);
    audioRef.current.loop = true;
    audioRef.current.volume = 1.0;
    const stopWhenHidden = () => {
      if (document.visibilityState !== "visible") stopAlertSound();
    };
    document.addEventListener("visibilitychange", stopWhenHidden);

    return () => {
      document.removeEventListener("visibilitychange", stopWhenHidden);
      if (audioRef.current) {
        stopAlertSound();
        audioRef.current = null;
      }
      if (confirmationAudioContextRef.current) {
        confirmationAudioContextRef.current.close().catch(() => { });
        confirmationAudioContextRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);

  useEffect(() => {
    activeJobIdRef.current = activeJob?.id ? String(activeJob.id) : null;
    activeJobStatusRef.current = activeJob?.status ? normalizeTechnicianStatus(activeJob.status) : "";
    activeJobAmountRef.current = Number(activeJob?.technicianEstimatedEarning ?? activeJob?.technician_estimated_earning ?? activeJob?.estimatedEarnings ?? activeJob?.amount ?? 0);
    if (activeJob) {
      activeJobSnapshotRef.current = activeJob;
    }
  }, [activeJob]);

  useEffect(() => {
    if (activeJob?.id && !isCancelledStatus(activeJob?.status)) {
      setCancelledJob(null);
    }
  }, [activeJob?.id, activeJob?.status]);

  useEffect(() => {
    const nextIsCancelled = Boolean(cancelledJob) || isCancelledStatus(activeJob?.status);
    setIsCancelled(nextIsCancelled);
  }, [activeJob?.status, cancelledJob]);

  useEffect(() => {
    acceptedJobIdRef.current = acceptedJobId || null;
  }, [acceptedJobId]);

  useEffect(() => {
    incomingJobRef.current = incomingJob;
  }, [incomingJob]);

  const triggerCompletionCelebration = (jobId: string, amount: number, message = "Job Completed! Great work.") => {
    const normalizedJobId = String(jobId || "").trim();
    if (!normalizedJobId || celebratedCompletionJobRef.current === normalizedJobId) {
      return;
    }

    celebratedCompletionJobRef.current = normalizedJobId;
    const earned = Number(amount);
    setLastEarned(Number.isFinite(earned) && earned > 0 ? earned : 0);
    setShowCompletionModal(true);
    toast.success(message);
  };

  useEffect(() => {
    const status = normalizeTechnicianStatus(activeJob?.status);
    const activeJobId = String(activeJob?.id || "").trim();
    if (activeJobId && !["completed", "closed", "cancelled", "rejected"].includes(status)) {
      setAcceptedJobId(activeJobId);
      return;
    }
    if (!activeJobId || ["completed", "closed", "cancelled", "rejected"].includes(status)) {
      clearAcceptedJobId();
    }
  }, [activeJob?.id, activeJob?.status, setAcceptedJobId, clearAcceptedJobId]);

  // Online means findable: dispatch measures from the last position this phone sent, so it must
  // flow whenever the page is open and online, not only after the Online switch is tapped (#40).
  useEffect(() => {
    if (activeJob || isOnline) startLocationTracking();
    else stopLocationTracking();
  }, [activeJob, isOnline, startLocationTracking]);
  useEffect(() => () => stopLocationTracking(), []);

  // Status, stats and lists: at the start, and again from time to time (seldom while the socket brings the changes).
  const fetchData = useLatestCallback(async () => {
    try {
      const [meRes, statsRes, historyRes, earningsRes, reviewsRes, notificationsRes, financialsRes, walletRes] = await Promise.all([
        apiFetch("/api/technicians/me", { technician: true }),
        apiFetch("/api/technicians/dashboard-stats", { technician: true }),
        apiFetch(JOBS_PATH, { technician: true }),
        apiFetch("/api/technicians/earnings-history", { technician: true }),
        apiFetch("/api/technicians/me/reviews", { technician: true }),
        apiFetch("/api/technicians/me/notifications", { technician: true }),
        apiFetch("/api/technicians/me/financials", { technician: true }),
        apiFetch("/api/technicians/me/wallet", { technician: true })
      ]);

      let meData = null;
      if (meRes.ok) {
        meData = await meRes.json();
        setDashboardTechnician(meData);
        applyOnline(!!meData.is_active);
        if (meData.latitude && meData.longitude) {
          setCurrentLocation({ lat: meData.latitude, lng: meData.longitude });
        }
      }

      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats({
          jobs: statsData.completedJobs || 0,
          earnings: statsData.totalEarnings || 0,
          today: statsData.todayEarnings || 0,
          todayJobs: statsData.todayJobs,
        });
      }

      if (historyRes.ok) {
        const data = await historyRes.json();
        setJobHistory(Array.isArray(data) ? data : []);
      }

      if (earningsRes.ok) {
        const data = await earningsRes.json();
        setEarningsHistory(Array.isArray(data) ? data : []);
      }

      if (reviewsRes.ok) {
        const data = await reviewsRes.json();
        setReviews(Array.isArray(data) ? data : []);
      }

      if (notificationsRes.ok) {
        const data = await notificationsRes.json();
        setNotifications(Array.isArray(data) ? data : []);
      }

      if (financialsRes && financialsRes.ok) {
        const data = await financialsRes.json();
        setFinancials(data);
      }

      if (walletRes && walletRes.ok) {
        const data = await walletRes.json();
        setWalletSummary(data);
      }
    } catch (err) {
      console.error("Failed to fetch dashboard data", err);
    }
  });
  useEffect(() => {
    if (technician) void fetchData();
  }, [technician, fetchData]);
  useLiveRefresh(fetchData, { enabled: Boolean(technician), live: socketLive, everyMs: 15_000, liveMs: 60_000 });

  // The messages are read once the Messages page has shown them (T-20). If that is not saved, they simply stay new.
  const markMessagesRead = useCallback((ids: string[]) => {
    void apiFetch("/api/technicians/me/notifications/read", { method: "POST", technician: true, body: JSON.stringify({ ids }) })
      .then((response) => {
        if (response.ok) setNotifications((rows) => rows.map((row) => (ids.includes(String(row?.id)) ? { ...row, is_read: true } : row)));
      })
      .catch(() => {});
  }, []);

  // Socket Effect
  useEffect(() => { // Start socket effect
    if (!technician?.id || FRONTEND_ONLY_MODE) return;
    const socketUrl = getRequiredApiBaseUrl();

    // Connect Socket
    const socket = io(socketUrl, {
      path: "/socket.io",
      transports: ["websocket", "polling"],
      auth: { token: localStorage.getItem("resqnow_technician_token") || undefined }
    });
    socketRef.current = socket;

    socket.on("disconnect", () => setSocketLive(false));
    socket.on("connect", () => {
      console.log("Socket connected");
      setSocketLive(true);
      if (technician?.id) {
        // Correct event name to join room
        socket.emit("join_technician_room", technician.id);
      }
    });



    const handleAssignedJob = (jobData: any) => {
      console.log("Job assigned directly!", jobData);
      stopAlertSound();
      setIncomingJob(null); // Clear offer if any
      setIncomingJobUnavailable(false);
      setCancelledJob(null);
      const normalized = normalizeIncomingAssignedJob(jobData);
      applyActiveJob(normalized);
      setShowJobModal(false);
    };

    socket.on("job:assigned", handleAssignedJob);
    socket.on("job_assigned", handleAssignedJob);



    // New: Listen for Broadcast Offers
    const handleJobOffer = async (offerData: any) => {
      console.log("New Job Offer Received!", offerData);
      const rawRequestId = offerData?.requestId ?? offerData?.id;
      const requestId = rawRequestId != null ? String(rawRequestId).trim() : "";
      if (!requestId || requestId === "undefined") {
        console.warn("Skipping malformed job_offer payload: missing requestId", offerData);
        return;
      }

      // The Android app shows this card too. Its full-screen alarm rings only while the app
      // is off screen (MyFirebaseMessagingService), so the two never show at once.
      if (acceptedJobIdRef.current && acceptedJobIdRef.current === requestId) {
        return;
      }

      const currentActiveStatus = activeJobStatusRef.current;
      const currentActiveJobId = activeJobIdRef.current;
      if (
        currentActiveJobId &&
        !["pending", "completed", "closed", "cancelled", "rejected"].includes(currentActiveStatus)
      ) {
        return;
      }

      try {
        const latestActiveJob = await refreshActiveJob();
        const latestStatus = normalizeTechnicianStatus(latestActiveJob?.status);
        if (
          latestActiveJob?.id &&
          !["pending", "completed", "closed", "cancelled", "rejected"].includes(latestStatus)
        ) {
          return;
        }
      } catch {
        // Ignore refresh failures and continue showing incoming offer.
      }

      // Map offer payload to JobRequest interface expected by Modal
      const offerLocation = offerData?.location || {};
      const dropLocation = offerData?.dropLocation || {};
      const jobRequest: JobRequest = {
        id: requestId,
        offerId: offerData.offerId != null || offerData.offer_id != null ? String(offerData.offerId ?? offerData.offer_id) : undefined,
        expiresAt: offerDeadline(offerData),
        isTowing: Boolean(offerData?.isTowing),
        customerName: String(offerData?.customerName || "Customer"),
        serviceType: String(offerData?.serviceType || offerData?.service_type || "Service"),
        vehicleType: String(offerData?.vehicleType || offerData?.vehicle_type || "car"),
        location: {
          lat: Number(offerLocation?.lat ?? offerData?.location_lat ?? 0),
          lng: Number(offerLocation?.lng ?? offerData?.location_lng ?? 0),
          address: String(offerData?.address || offerLocation?.address || "Location not available")
        },
        distance: parseFloat(String(offerData?.routeDistanceKm ?? offerData?.distance ?? 0)) || 0,
        pickupDistanceKm: readOfferNumber(offerData?.distance ?? offerData?.locationDistance),
        etaMinutes: readOfferNumber(offerData?.eta),
        routeDistanceKm: Number(offerData?.routeDistanceKm ?? offerData?.route_distance_km ?? 0) || null,
        estimatedDuration: Number(offerData?.estimatedDuration ?? offerData?.estimated_duration ?? 0) || null,
        dropLocation: {
          lat: Number((dropLocation as any)?.lat ?? offerData?.drop_latitude ?? 0) || null,
          lng: Number((dropLocation as any)?.lng ?? offerData?.drop_longitude ?? 0) || null,
          address: String((dropLocation as any)?.address || offerData?.dropAddress || offerData?.drop_address || "").trim() || null,
        },
        vehicleCategory: String(offerData?.vehicleCategory || offerData?.vehicle_category || "").trim() || null,
        details: readJobDetails(offerData),
        amount: offerData?.technicianEstimatedEarning != null && !Number.isNaN(Number(offerData?.technicianEstimatedEarning))
          ? Number(offerData.technicianEstimatedEarning)
          : offerData?.estimatedEarnings != null && !Number.isNaN(Number(offerData?.estimatedEarnings))
            ? Number(offerData.estimatedEarnings)
            : offerData?.amount != null && !Number.isNaN(Number(offerData?.amount))
              ? Number(offerData.amount)
              : 0
      };
      (jobRequest as any).eta = offerData.eta ?? null;
      setCancelledJob(null);
      setIncomingJob(jobRequest);
      setIncomingJobUnavailable(false);
      setShowJobModal(true);

      playAlertSound();
    };

    socket.on("job_offer", handleJobOffer);
    socket.on("JOB_ALERT", handleJobOffer);

    // New: Listen for Revocations (Job Taken)
    const handleRevoked = (data: any) => {
      console.log("Job Offer Revoked/Taken", data);
      const revokedRequestId = String(data?.requestId || data?.jobId || data?.id || "").trim();
      if (!revokedRequestId) return;
      const currentOffer = incomingJobRef.current;
      if (!currentOffer || String(currentOffer.id) !== revokedRequestId) return;
      if (pendingAcceptanceRef.current === revokedRequestId) { void checkAcceptanceRef.current(); return; }
      stopAlertSound();
      const message = String(data?.message || JOB_TAKEN_MESSAGE);
      setIncomingJobUnavailableMessage(message);
      setIncomingJobUnavailable(true);
      setShowJobModal(true);
      toast.warning(message);
    };

    socket.on("job:revoked", handleRevoked);
    socket.on("JOB_TAKEN", handleRevoked);

    // ... (rest of listeners)

    // ...

    // handleAcceptJob moved to outer scope

    socket.on('dashboard:stats_update', (data: any) => {
      console.log('Received real-time stats update:', data);
      setStats(prev => ({
        ...prev,
        earnings: data.totalEarnings,
        jobs: data.completedJobs,
        today: data.todayEarnings
      }));

      // Also update financials optimistically
      setFinancials(prev => ({
        ...prev,
        total_earnings: data.totalEarnings
      }));
      setWalletSummary((prev: any) =>
        prev
          ? {
              ...prev,
              total_earnings: Number(data.totalEarnings ?? prev.total_earnings ?? 0),
            }
          : prev
      );

      if (data?.newJobAmount != null && !Number.isNaN(Number(data.newJobAmount))) {
        toast.success("New earnings recorded!", {
          description: `Rs ${parseFloat(data.newJobAmount).toFixed(2)} added to your wallet.`
        });
      }
    });

    socket.on('technician:financials_update', (data: any) => {
      if (!data) return;
      setFinancials((prev) => ({
        ...prev,
        total_earnings: Number(data.total_earnings ?? prev.total_earnings ?? 0),
        pending_dues: Number(data.pending_dues ?? prev.pending_dues ?? 0)
      }));
      void apiFetch("/api/technicians/me/wallet", { technician: true })
        .then((response) => (response.ok ? response.json() : null))
        .then((wallet) => {
          if (wallet) {
            setWalletSummary(wallet);
          }
        })
        .catch(() => {
          // Ignore transient wallet refresh failures.
        });
    });

    // Listen for new reviews
    socket.on('technician:new_review', (review: any) => {
      setReviews(prev => [review, ...prev]);
      toast("New Review Received!", {
        description: `${review.rating} Stars`
      });
    });

    // Listen for real-time job list updates
    socket.on('job:list_update', async (data: any) => {
      console.log('Real-time job list update received:', data);
      const requestId = String(data?.requestId || data?.id || "").trim();
      const action = String(data?.action || "").trim().toLowerCase();

      if (
        requestId &&
        activeJobIdRef.current &&
        requestId === activeJobIdRef.current &&
        ["updated", "revoked", "removed", "completed"].includes(action)
      ) {
        refreshActiveJob();
      }

      // Fetch updated job list
      try {
        const [jobListRes, notificationsRes] = await Promise.all([
          apiFetch(JOBS_PATH, { technician: true }),
          apiFetch("/api/technicians/me/notifications", { technician: true }),
        ]);

        if (jobListRes.ok) {
          const updatedJobs = await jobListRes.json();
          if (Array.isArray(updatedJobs)) {
            setJobHistory(prev => {
              const prevSig = JSON.stringify((prev || []).map((j: any) => `${j.id}:${j.status}:${j.updated_at || j.created_at}`));
              const nextSig = JSON.stringify((updatedJobs || []).map((j: any) => `${j.id}:${j.status}:${j.updated_at || j.created_at}`));
              if (prevSig !== nextSig) {
                const prevIds = new Set((prev || []).map((j: any) => String(j.id)));
                // An old job can move into the newest ones again when another one leaves the list.
                const newJobs = updatedJobs.filter((j: any) => !prevIds.has(String(j.id)) && !isOver(j));
                if (newJobs.length > 0) {
                  toast.info(`${newJobs.length} new request(s) available!`);
                }
                return updatedJobs;
              }
              return prev;
            });
          }
        }

        if (notificationsRes.ok) {
          const notificationRows = await notificationsRes.json();
          setNotifications(Array.isArray(notificationRows) ? notificationRows : []);
        }
      } catch (err) {
        console.warn('Failed to fetch updated job list:', err);
      }
    });

    const handleStatusUpdate = async (data: any) => {
      const requestId = String(data?.requestId || data?.id || "");
      if (!requestId) return;
      const normalizedStatus = normalizeTechnicianStatus(data?.status);
      const matchesTrackedJob =
        (activeJobIdRef.current && requestId === activeJobIdRef.current) ||
        (acceptedJobIdRef.current && acceptedJobIdRef.current === requestId);

      if (matchesTrackedJob && isTechnicianCompletionStatus(normalizedStatus)) {
        const earnedAmount = Number(data?.technicianEstimatedEarning ?? data?.technician_estimated_earning ?? data?.estimatedEarnings ?? activeJobAmountRef.current ?? data?.amount ?? 0);
        triggerCompletionCelebration(requestId, earnedAmount, "Customer payment received. Job completed.");
        stopLocationTracking();
        if (isOnlineRef.current) {
          startLocationTracking();
        }
      }

      if (matchesTrackedJob && isCancelledStatus(data?.status)) {
        const cancelledDetails = buildCancelledJobDetails(activeJobSnapshotRef.current, data);
        if (cancelledDetails) {
          setCancelledJob(cancelledDetails);
        }
        stopLocationTracking();
        if (isOnlineRef.current) {
          startLocationTracking();
        }
      }

      if (activeJobIdRef.current && requestId === activeJobIdRef.current && data?.status) {
        applyActiveJob((prev: any) =>
          prev
            ? {
                ...prev,
                status: normalizedStatus,
                cancellation_reason:
                  data?.cancellation_reason ?? data?.reason ?? prev.cancellation_reason ?? null,
              }
            : prev
        );
      }

      if (
        incomingJobRef.current &&
        String(incomingJobRef.current.id || "").trim() === requestId &&
        normalizedStatus !== "pending"
      ) {
        stopAlertSound();
        setIncomingJob(null);
        setIncomingJobUnavailable(false);
        setShowJobModal(false);
      }

      if (['paid', 'completed', 'closed', 'cancelled', 'rejected'].includes(normalizedStatus)) {
        if (acceptedJobIdRef.current && acceptedJobIdRef.current === requestId) {
          clearAcceptedJobId();
        }
      }

      if (['payment_pending', 'paid', 'completed', 'closed', 'cancelled', 'rejected'].includes(normalizedStatus)) {
        try {
          const [activeJobRes, statsRes, historyRes, financialsRes, notificationsRes, walletRes] = await Promise.all([
            apiFetch("/api/technicians/me/active-job", { technician: true }),
            apiFetch("/api/technicians/dashboard-stats", { technician: true }),
            apiFetch(JOBS_PATH, { technician: true }),
            apiFetch("/api/technicians/me/financials", { technician: true }),
            apiFetch("/api/technicians/me/notifications", { technician: true }),
            apiFetch("/api/technicians/me/wallet", { technician: true }),
          ]);

          if (activeJobRes.ok) {
            const latestActiveJob = await readJsonSafely<any>(activeJobRes);
            applyActiveJob(
              latestActiveJob ? normalizeIncomingAssignedJob({ request: latestActiveJob }) : null
            );
          } else {
            applyActiveJob(null);
          }
          if (statsRes.ok) {
            const statsData = await statsRes.json();
            setStats({
              jobs: statsData.completedJobs || 0,
              earnings: statsData.totalEarnings || 0,
              today: statsData.todayEarnings || 0,
              todayJobs: statsData.todayJobs,
            });
          }
          if (historyRes.ok) {
            const historyData = await historyRes.json();
            setJobHistory(Array.isArray(historyData) ? historyData : []);
          }
          if (financialsRes.ok) {
            const finData = await financialsRes.json();
            setFinancials(finData);
          }
          if (notificationsRes.ok) {
            const notificationsData = await notificationsRes.json();
            setNotifications(Array.isArray(notificationsData) ? notificationsData : []);
          }
          if (walletRes.ok) {
            const walletData = await walletRes.json();
            setWalletSummary(walletData);
          }
        } catch (err) {
          console.warn("Failed to sync dashboard after status update:", err);
        }
      }
    };
    socket.on('job:status_update', handleStatusUpdate);
    ["vehicle_loaded", "tow_started", "arrived_drop", "service_completed", "payment_pending", "job_closed"].forEach((eventName) => {
      socket.on(eventName, handleStatusUpdate);
    });

    // While the socket is down: look for new jobs every 10 seconds.
    const stopPolling = pollWhileVisible(async () => {
      if (!socket.connected && (isOnlineRef.current || !!activeJobIdRef.current)) {
        try {
          const jobListRes = await apiFetch(JOBS_PATH, { technician: true });
          if (jobListRes.ok) {
            const updatedJobs = await jobListRes.json();
            if (Array.isArray(updatedJobs)) {
              setJobHistory(prev => {
                const prevSig = JSON.stringify((prev || []).map((j: any) => `${j.id}:${j.status}:${j.updated_at || j.created_at}`));
                const nextSig = JSON.stringify((updatedJobs || []).map((j: any) => `${j.id}:${j.status}:${j.updated_at || j.created_at}`));
                if (prevSig !== nextSig) {
                  return updatedJobs;
                }
                return prev;
              });
            }
          }
        } catch (err) {
          console.warn('Polling failed:', err);
        }
      }
    }, 10_000);

    return () => {
      socket.off("job:assigned", handleAssignedJob);
      socket.off("job_assigned", handleAssignedJob);
      socket.off("job_offer", handleJobOffer);
      socket.off("JOB_ALERT", handleJobOffer);
      socket.off("job:revoked", handleRevoked);
      socket.off("JOB_TAKEN", handleRevoked);
      socket.off("job:status_update");
      ["vehicle_loaded", "tow_started", "arrived_drop", "service_completed", "payment_pending", "job_closed"].forEach((eventName) => {
        socket.off(eventName);
      });
      socket.off("job:list_update");
      socket.off("dashboard:stats_update");
      socket.off("technician:financials_update");
      socket.off("technician:new_review");
      stopAlertSound();
      socket.disconnect();
      setSocketLive(false);
      stopPolling();
    };
  }, [technician?.id, refreshActiveJob, clearAcceptedJobId, applyActiveJob, normalizeIncomingAssignedJob, startLocationTracking]); // Close socket effect

  // An offer pushed while the app is open (lib/jobOfferEvents), for when the socket missed it.
  useEffect(() => {
    if (!technician?.id) return;
    const isShowing = (requestId: string) => String(incomingJobRef.current?.id || "") === requestId;
    const stopOffers = onPushedJobOffer((offer) => {
      const requestId = offerRequestId(offer);
      if (!requestId) return false;
      void (async () => {
        if (isShowing(requestId) || acceptedJobIdRef.current === requestId) return;
        const isBusy =
          activeJobIdRef.current &&
          !["pending", "completed", "closed", "cancelled", "rejected"].includes(activeJobStatusRef.current);
        if (isBusy) return;
        const pushed = await fetchTechnicianOffer(requestId).catch(() => null);
        if (!pushed?.available || !pushed.job || !isMountedRef.current || isShowing(requestId)) return;
        setCancelledJob(null);
        setIncomingJob(pushed.job);
        setIncomingJobUnavailable(false);
        setShowJobModal(true);
        playAlertSound();
      })();
      return true;
    });
    const stopClosed = onClosedJobOffer((requestId) => {
      if (!isShowing(requestId)) return;
      if (pendingAcceptanceRef.current === requestId) { void checkAcceptanceRef.current(); return; }
      stopAlertSound();
      setIncomingJobUnavailable(true);
      setShowJobModal(true);
      toast.warning(JOB_TAKEN_MESSAGE);
    });
    return () => {
      stopOffers();
      stopClosed();
    };
  }, [technician?.id]);

  // An offer that came while the app was closed, reloading or without signal (T-07).
  useOpenJobOffers({
    enabled: Boolean(technician?.id),
    live: socketLive,
    // A link that opens one job (a tapped alert) brings its own card.
    busy: () => Boolean(
      (incomingJobRef.current && !incomingJobUnavailable) || pendingAcceptanceRef.current
        || new URLSearchParams(location.search).get("jobId") || (location.state as { jobId?: string } | null)?.jobId,
    ),
  });

  useEffect(() => {
    const trackedJobId = String(activeJob?.id || acceptedJobId || "").trim();
    if (!trackedJobId || cancelledJob || activeJob) return;
    const historyMatch = Array.isArray(jobHistory)
      ? jobHistory.find((job: any) => String(job?.id || job?.requestId || "").trim() === trackedJobId)
      : null;
    if (!historyMatch || !isCancelledStatus(historyMatch?.status)) return;
    const cancelledDetails = buildCancelledJobDetails(activeJobSnapshotRef.current ?? historyMatch, historyMatch);
    if (cancelledDetails) {
      setCancelledJob(cancelledDetails);
    }
  }, [jobHistory, activeJob, acceptedJobId, cancelledJob]);



  const toggleAvailability = async (checked: boolean) => {
    try {
      const res = await fetch(apiUrl("/api/technicians/me/status"), {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${localStorage.getItem("resqnow_technician_token")}`
        },
        body: JSON.stringify({ active: checked })
      });

      if (res.ok) {
        setIsOnline(checked);
        if (checked) {
          socketRef.current?.emit("technician:online", technician?.id);
          toast.success("You are now Online");
          // Start tracking location
          startLocationTracking();
        } else {
          socketRef.current?.emit("technician:offline", technician?.id);
          toast.success("You are now Offline");
          stopLocationTracking();
        }
      } else {
        const answer = await res.json().catch(() => ({}));
        toast.error(answer?.error || "Failed to update status");
      }
    } catch (e) {
      toast.error("Error updating status");
    }
  };

  const updateJobStatus = async (
    status: string,
    jobId: string,
    options?: { useAcceptEndpoint?: boolean; offerId?: string; reason?: string }
  ) => {
    try {
      const normalizedJobId = String(jobId || "").trim();
      if (!normalizedJobId || normalizedJobId === "undefined") {
        throw new Error("Invalid job id");
      }

      const useAcceptEndpoint =
        status === "accepted" && options?.useAcceptEndpoint !== false;
      if (useAcceptEndpoint) return await acceptJob(normalizedJobId, options?.offerId ?? (incomingJobRef.current?.id === normalizedJobId ? incomingJobRef.current.offerId : undefined) ?? activeJob?.offerId ?? activeJob?.offer_id);
      const endpoint = useAcceptEndpoint
        ? "/api/jobs/accept"
        : `/api/service-requests/${encodeURIComponent(normalizedJobId)}/technician-status`;

      const method = useAcceptEndpoint ? 'POST' : 'PATCH';
      const body = useAcceptEndpoint ? { jobId: normalizedJobId } : jobStepBody(status, options?.reason);

      const res = await apiFetch(endpoint, {
        method,
        technician: true,
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      const data = await readJsonSafely<any>(res);
      if (!res.ok) {
        const error = new Error(data?.error || data?.message || "Failed");
        (error as any).status = res.status;
        (error as any).code = data?.code || null;
        throw error;
      }
      return (
        data || {
          success: true,
          request: {
            id: normalizedJobId,
            status,
          },
          job: {
            id: normalizedJobId,
            status,
          },
        }
      );
    } catch (e: any) {
      const statusCode = Number(e?.status || 0);
      // 409 on accept is handled by the caller so we can keep modal state visible and disabled.
      // An arrival marked from far away is not a failure: the technician is asked why.
      if (status !== "accepted" && e?.code !== "too_far") {
        toast.error(`Failed: ${e.message || "Unknown error"}`);
      }
      throw e;
    }
  };
  // Made anew on every render, so the effect below reads it from here: listed as a dependency,
  // it restarted the effect, and its job request, on every render.
  const updateJobStatusRef = useRef(updateJobStatus);
  updateJobStatusRef.current = updateJobStatus;

  useEffect(() => {
    if (!technician?.id) return;
    let cancelled = false;

    const params = new URLSearchParams(location.search);
    const routeState = (location.state || {}) as {
      acceptedJobId?: string;
      jobId?: string;
      alertAction?: string;
      offerId?: string;
      offer_id?: string;
    };

    const routeJobId = String(
      routeState.acceptedJobId || routeState.jobId || params.get("jobId") || ""
    ).trim();
    const routeAction = String(
      routeState.alertAction ||
      params.get("alertAction") ||
      params.get("alert_action") ||
      ""
    ).trim().toLowerCase();
    const routeOfferId = String(routeState.offerId || routeState.offer_id || params.get("offerId") || params.get("offer_id") || "").trim();

    const normalizedJobId = routeJobId || String(acceptedJobId || "").trim();
    if (!normalizedJobId || normalizedJobId === "undefined") return;

    const handledKey = `${routeAction}:${normalizedJobId}:${routeOfferId}`;
    if (handledRouteJobRef.current === handledKey) return;
    handledRouteJobRef.current = handledKey;
    let finished = false;

    const hydrateIncomingJobFromDeepLink = async () => {
      const offerRes = await apiFetch(
        `/api/service-requests/${encodeURIComponent(normalizedJobId)}/technician-offer`,
        { technician: true }
      );
      const offerData = (await readJsonSafely<any>(offerRes)) || {};
      if (cancelled || !isMountedRef.current) return;
      // Shown now: a later re-render must not show it again over a closed or answered card.
      finished = true;

      const offerRequest = offerData?.request || {};
      const location = offerRequest?.location || {};
      const lat = Number(location?.lat ?? offerRequest?.location_lat ?? 0);
      const lng = Number(location?.lng ?? offerRequest?.location_lng ?? 0);
      const parsedDistance = Number.parseFloat(
        String(offerRequest?.distance ?? offerRequest?.locationDistance ?? 0)
      );
      const parsedAmount = Number(offerRequest?.technicianEstimatedEarning ?? offerRequest?.technician_estimated_earning ?? offerRequest?.estimatedEarnings ?? offerRequest?.amount ?? 0);

      const fallbackJob: JobRequest = {
        id: normalizedJobId,
        offerId: offerRequest.offerId != null || offerRequest.offer_id != null ? String(offerRequest.offerId ?? offerRequest.offer_id) : undefined,
        expiresAt: offerDeadline(offerRequest),
        isTowing: Boolean(offerRequest?.isTowing),
        customerName: String(offerRequest?.customerName || "Customer"),
        serviceType: String(offerRequest?.serviceType || offerRequest?.service_type || "Service"),
        vehicleType: String(offerRequest?.vehicleType || offerRequest?.vehicle_type || "car"),
        location: {
          lat: Number.isFinite(lat) ? lat : 0,
          lng: Number.isFinite(lng) ? lng : 0,
          address: String(location?.address || offerRequest?.address || "Location not available"),
        },
        distance: Number.isFinite(parsedDistance) ? parsedDistance : 0,
        pickupDistanceKm: readOfferNumber(offerRequest?.distance ?? offerRequest?.locationDistance),
        etaMinutes: readOfferNumber(offerRequest?.eta),
        dropLocation: offerRequest?.dropLocation ?? null,
        routeDistanceKm: Number(offerRequest?.routeDistanceKm ?? offerRequest?.route_distance_km ?? 0) || null,
        estimatedDuration: Number(offerRequest?.estimatedDuration ?? offerRequest?.estimated_duration ?? 0) || null,
        amount: Number.isFinite(parsedAmount) ? parsedAmount : 0,
        details: readJobDetails(offerRequest),
      };
      (fallbackJob as any).eta = offerRequest?.eta ?? null;

      if (!offerRes.ok || !offerData?.available) {
        const unavailableText = String(offerData?.message || JOB_TAKEN_MESSAGE);
        setIncomingJob(fallbackJob);
        setIncomingJobUnavailable(true);
        setShowJobModal(true);
        toast.warning(unavailableText);
        return;
      }

      setIncomingJob(fallbackJob);
      setIncomingJobUnavailable(false);
      setShowJobModal(true);
      playAlertSound();
    };

    const syncRouteState = async () => {
      const shouldStop = () => cancelled || !isMountedRef.current;
      const currentJobId = String(activeJob?.id || "").trim();
      const currentStatus = normalizeTechnicianStatus(activeJob?.status);
      const isSameJob = currentJobId === normalizedJobId;
      const isAlreadyAccepted =
        isSameJob &&
        ["accepted", "en-route", "arrived", "in-progress", "payment_pending", "paid", "completed"].includes(currentStatus);

      if (routeAction === "accept" && !isAlreadyAccepted) {
        if (!routeOfferId) {
          await hydrateIncomingJobFromDeepLink();
          return;
        }
        try {
          stopAlertSound();
          await updateJobStatusRef.current("accepted", normalizedJobId, { useAcceptEndpoint: true, offerId: routeOfferId });
          if (shouldStop()) return;
          playAcceptConfirmationSound();
          toast.success("Job Accepted!");
        } catch (error: any) {
          if (shouldStop()) return;
          const statusCode = Number(error?.status || 0);
          if (statusCode === 409) {
            setIncomingJobUnavailableMessage(error.message || JOB_TAKEN_MESSAGE);
            setIncomingJobUnavailable(true);
            setShowJobModal(true);
            toast.error(error.message || JOB_TAKEN_MESSAGE);
            return;
          }
          if (error?.code === "acceptance_unknown") { toast.info(error.message); return; }
          throw error;
        }
      }

      if (routeAction === "reject") {
        let canReject = false;
        try {
          const offerRes = await apiFetch(
            `/api/service-requests/${encodeURIComponent(normalizedJobId)}/technician-offer`,
            { technician: true }
          );
          const offerBody = (await readJsonSafely<any>(offerRes)) || {};
          const offerStatus = String(offerBody?.request?.offer_status || "").trim().toLowerCase();
          canReject = offerRes.ok && offerBody?.available === true && offerStatus === "pending";
        } catch {
          canReject = false;
        }
        if (shouldStop()) return;

        try {
          stopAlertSound();
          if (canReject) {
            await updateJobStatusRef.current("rejected", normalizedJobId);
            toast.info("Job Rejected");
          } else {
            toast.info("Job offer is already closed.");
          }
        } catch (error: any) {
          const statusCode = Number(error?.status || 0);
          if (statusCode !== 404 && statusCode !== 409) {
            throw error;
          }
        }
        if (shouldStop()) return;
        setIncomingJob(null);
        setIncomingJobUnavailable(false);
        setShowJobModal(false);
      }

      if (routeAction === "accept" || isAlreadyAccepted) {
        if (shouldStop()) return;
        setAcceptedJobId(normalizedJobId);
      }

      if (!routeAction && !isAlreadyAccepted) {
        await hydrateIncomingJobFromDeepLink();
        if (shouldStop()) return;
      }

      const refreshedActiveJob = await refreshActiveJob();
      if (shouldStop()) return;

      if (routeAction === "accept") {
        setIncomingJob(null);
        setIncomingJobUnavailable(false);
        setShowJobModal(false);
        navigate(getTechnicianActiveJobPath(normalizedJobId), {
          replace: true,
          state: {
            jobId: normalizedJobId,
            job:
              refreshedActiveJob &&
              String(refreshedActiveJob?.id || "").trim() === normalizedJobId
                ? refreshedActiveJob
                : { id: normalizedJobId, status: "accepted" },
            alertAction: "accept",
            alertSource: "system",
          },
        });
        return;
      }

      if (location.search || location.state) {
        navigate("/technician/dashboard", { replace: true });
      }
    };

    syncRouteState()
      .catch((error) => {
        if (cancelled || !isMountedRef.current) return;
        console.error("Failed to sync dashboard route job state", error);
        toast.error("Unable to restore accepted job automatically.");
      })
      .finally(() => {
        finished = true;
      });
    return () => {
      cancelled = true;
      // A re-render cut the offer lookup short: let the next run show it. Accept and
      // reject links keep their guard so the action is never sent twice.
      if (!finished && (!routeAction || (routeAction === "accept" && !routeOfferId)) && handledRouteJobRef.current === handledKey) {
        handledRouteJobRef.current = null;
      }
    };
  }, [
    technician?.id,
    location.search,
    location.state,
    acceptedJobId,
    activeJob?.id,
    activeJob?.status,
    navigate,
    refreshActiveJob,
    setAcceptedJobId,
    playAcceptConfirmationSound,
  ]);

  const handleAcceptJob = async (jobId: string, offerId?: string) => {
    if (isJobActionLoading || pendingAcceptanceId) return;
    const normalizedJobId = String(jobId || "").trim();
    if (!normalizedJobId || normalizedJobId === "undefined") {
      toast.error("Invalid job request id");
      return;
    }

    try {
      setIsJobActionLoading(true);
      stopAlertSound();
      const displayedOfferId = offerId
        ?? (incomingJobRef.current?.id === normalizedJobId ? incomingJobRef.current.offerId : undefined)
        ?? (String(activeJob?.id) === normalizedJobId ? activeJob?.offerId ?? activeJob?.offer_id : undefined);
      if (!displayedOfferId) {
        const latest = await fetchTechnicianOffer(normalizedJobId);
        if (!isMountedRef.current) return;
        if (!latest.available || !latest.job?.offerId) {
          toast.error('This offer is no longer available.');
          return;
        }
        setIncomingJob(latest.job);
        setIncomingJobUnavailable(false);
        setShowJobModal(true);
        return;
      }
      await updateJobStatus("accepted", normalizedJobId, { useAcceptEndpoint: true, offerId: String(displayedOfferId) });
      if (!isMountedRef.current) return;
      playAcceptConfirmationSound();
      toast.success("Job Accepted!");
      const sourceIncomingJob = incomingJobRef.current;
      setIncomingJob(null);
      setIncomingJobUnavailable(false);
      setShowJobModal(false);
      setAcceptedJobId(normalizedJobId);
      setCancelledJob(null);

      // Fix: Update activeJob state reliably even if incomingJob is null
      setActiveJob((prev: any) => {
        if (prev && String(prev.id) === normalizedJobId) {
          return { ...prev, status: 'accepted' };
        }
        if (!sourceIncomingJob) return prev;
        return {
          id: sourceIncomingJob.id,
          isTowing: Boolean(sourceIncomingJob.isTowing),
          status: 'accepted',
          service_type: sourceIncomingJob.serviceType,
          vehicle_type: sourceIncomingJob.vehicleType,
          contact_name: sourceIncomingJob.customerName,
          amount: sourceIncomingJob.amount != null && !Number.isNaN(Number(sourceIncomingJob.amount)) ? Number(sourceIncomingJob.amount) : null,
          distance: sourceIncomingJob.distance ?? null,
          location: sourceIncomingJob.location,
          address: sourceIncomingJob.location?.address || "",
        };
      });

      const refreshedActiveJob = await refreshActiveJob();
      if (!isMountedRef.current) return;
      startLocationTracking();
      navigate(getTechnicianActiveJobPath(normalizedJobId), {
        state: {
          jobId: normalizedJobId,
          job:
            refreshedActiveJob &&
            String(refreshedActiveJob?.id || "").trim() === normalizedJobId
              ? refreshedActiveJob
              : { id: normalizedJobId, status: "accepted" },
          alertAction: "accept",
          alertSource: "system",
        },
      });
    } catch (e: any) {
      const statusCode = Number(e?.status || 0);
      if (statusCode === 409) {
        if (!isMountedRef.current) return;
        setIncomingJobUnavailableMessage(e.message || JOB_TAKEN_MESSAGE);
        setIncomingJobUnavailable(true);
        setShowJobModal(true);
        toast.error(e.message || JOB_TAKEN_MESSAGE);
        return;
      }
      toast.error(e.message || "Unable to confirm job acceptance.");
    } finally {
      if (isMountedRef.current) {
        setIsJobActionLoading(false);
      }
    }
  };

  const handleRejectJob = async (jobId: string) => {
    if (isJobActionLoading || pendingAcceptanceId) return;
    const normalizedJobId = String(jobId || "").trim();
    if (!normalizedJobId || normalizedJobId === "undefined") {
      toast.error("Invalid job request id");
      return;
    }

    if (
      incomingJobUnavailable &&
      incomingJob &&
      String(incomingJob.id) === normalizedJobId
    ) {
      stopAlertSound();
      setIncomingJob(null);
      setIncomingJobUnavailable(false);
      setShowJobModal(false);
      return;
    }

    const currentActiveJobId = String(activeJob?.id || "").trim();
    const currentActiveStatus = normalizeTechnicianStatus(activeJob?.status);
    if (
      currentActiveJobId &&
      currentActiveJobId === normalizedJobId &&
      !["pending", "assigned"].includes(currentActiveStatus)
    ) {
      stopAlertSound();
      setIncomingJob(null);
      setIncomingJobUnavailable(false);
      setShowJobModal(false);
      toast.info("This job can no longer be rejected.");
      return;
    }

    try {
      setIsJobActionLoading(true);
      stopAlertSound();
      await updateJobStatus("rejected", normalizedJobId);
      setIncomingJob(null);
      setIncomingJobUnavailable(false);
      setShowJobModal(false);
      if (acceptedJobId && acceptedJobId === normalizedJobId) {
        clearAcceptedJobId();
      }
      toast.info("Job Rejected");
    } catch (e) {
      console.error(e);
    } finally {
      setIsJobActionLoading(false);
    }
  };

  const handleStatusChange = async (newStatus: string, reason?: string) => {
    if (!activeJob) return;
    try {
      setIsJobActionLoading(true);
      const data = await updateJobStatus(newStatus, activeJob.id, { reason });
      setReasonAsk(null);
      const resolvedStatus = normalizeTechnicianStatus(data?.status ?? newStatus);
      if (isTechnicianCompletionStatus(resolvedStatus)) {
        const earned = Number(data?.request?.technicianEstimatedEarning ?? data?.request?.technician_estimated_earning ?? activeJob?.technicianEstimatedEarning ?? activeJob?.technician_estimated_earning ?? activeJob?.estimatedEarnings ?? activeJob?.amount ?? data?.request?.amount ?? 0);
        triggerCompletionCelebration(String(activeJob.id || ""), earned);
        clearAcceptedJobId();
        setActiveJob(null);
        setStats(prev => ({ ...prev, jobs: prev.jobs + 1 }));
        stopLocationTracking();
        if (isOnline) startLocationTracking();
      } else {
        setActiveJob(prev => (prev ? { ...prev, status: resolvedStatus } : prev));
        toast.success(`Status updated to: ${formatTechnicianStatus(resolvedStatus)}`);
      }
    } catch (error) {
      const failure = error as { code?: string; message?: string };
      const farAway = tooFarAsk(newStatus, { code: failure?.code, error: failure?.message });
      setReasonAsk(farAway);
      if (farAway) return;
      console.error("Status update failed", error);
      toast.error(error instanceof Error && error.message ? error.message : "The status was not saved. Please try again.");
    } finally {
      setIsJobActionLoading(false);
    }
  };

  /** The technician cannot go on: the job goes to another one, and this phone is free again (T-11). */
  const handOverJob = async (reason: string) => {
    if (!activeJob) return;
    try {
      setIsJobActionLoading(true);
      await updateJobStatus("cancelled", activeJob.id, { reason });
      setReasonAsk(null);
      clearAcceptedJobId();
      setActiveJob(null);
      toast.success(t("why.handedOver"));
      void fetchData();
    } catch (error) {
      console.error("The job was not handed over", error);
    } finally {
      setIsJobActionLoading(false);
    }
  };


  // Location Tracking Simulation

  const handlePayDues = async () => {
    try {
      const orderRes = await apiFetch("/api/technicians/me/pay-dues/order", {
        method: "POST",
        technician: true
      });

      if (!orderRes.ok) {
        const err = await orderRes.json();
        if (orderRes.status === 400 && err.error === "No pending dues") {
          toast.success("All dues are already cleared!");
          setFinancials(prev => ({ ...prev, pending_dues: 0 }));
          return;
        }
        throw new Error(err.error || "Failed to create order");
      }

      const orderData = await orderRes.json();

      await loadRazorpay();

      // The key the server made the order with; the app's own key only as a fallback for an older server.
      const keyId = orderData.key_id || import.meta.env.VITE_RAZORPAY_KEY_ID;
      if (!keyId) {
        toast.error("Payment Configuration Error", { description: "Razorpay Key ID is missing." });
        console.error("VITE_RAZORPAY_KEY_ID is missing");
        return;
      }

      const options = {
        key: keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "ResQNow Platform Fee",
        description: "Settlement of pending dues",
        order_id: orderData.id,
        handler: async (response: any) => {
          try {
            const verifyRes = await apiFetch("/api/technicians/me/pay-dues/verify", {
              method: "POST",
              cache: "no-store",
              technician: true,
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature
              })
            });

            if (verifyRes.ok) {
              const verifyData = await verifyRes.json().catch(() => null);
              toast.success("Dues paid successfully!");
              if (verifyData?.financials) {
                setFinancials(verifyData.financials);
              } else {
                const financialsRes = await apiFetch("/api/technicians/me/financials", { technician: true });
                if (financialsRes.ok) {
                  const freshFinancials = await financialsRes.json();
                  setFinancials(freshFinancials);
                } else {
                  setFinancials(prev => ({ ...prev, pending_dues: 0 }));
                }
              }
            } else {
              const errData = await verifyRes.json().catch(() => ({}));
              toast.error("Verification failed", { description: errData.error || "Please contact support." });
            }
          } catch (e) {
            console.error(e);
            toast.error("Payment verification error");
          }
        },
        theme: { color: "#2563eb" },
        modal: {
          ondismiss: () => {
            toast.info("Payment Cancelled");
          }
        }
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on('payment.failed', function (response: any) {
        toast.error("Payment Failed", { description: response.error.description });
      });
      rzp.open();

    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Payment initialization failed");
    }
  };

  // Compute best available amount for a job using job fields and technician pricing
  const computeJobAmount = (job: any, tech: any) => {
    if (!job) return null;
    // Prefer explicit amount fields
    const a = job.technicianEstimatedEarning ?? job.technician_estimated_earning ?? job.estimatedEarnings ?? job.amount ?? job.service_charge ?? job.serviceCharge;
    if (a && Number(a) > 0) return Number(a);

    // Try technician pricing structures
    // Try technician pricing structures
    const pricing = (tech?.pricing ?? tech?.pricing_config) || tech?.pricing || null; // Simplified logic, assuming redundancies were unintentional
    const serviceCosts = (tech?.service_costs ?? tech?.service_costs) || tech?.serviceCosts || null;

    const svcKey = (job.service_type || job.serviceType || '').toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_');
    let computed = null;

    try {
      if (pricing && typeof pricing === 'object') {
        const flat = pricing[job.service_type] ?? pricing[svcKey];
        if (typeof flat === 'number') computed = flat;
        else if (flat && typeof flat === 'object' && job.vehicle_type) {
          const vehicleKey = job.vehicle_type.toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_');
          const nested = flat[job.vehicle_type] ?? flat[vehicleKey] ?? flat[vehicleKey + '_vehicle'];
          if (nested && (nested.baseCharge || nested.base_charge || nested.price || nested.amount)) {
            computed = nested.baseCharge ?? nested.base_charge ?? nested.price ?? nested.amount;
          } else if (typeof flat.baseCharge === 'number') {
            computed = flat.baseCharge;
          }
        }
      }

      if (computed == null && serviceCosts) {
        if (Array.isArray(serviceCosts)) {
          for (const sc of serviceCosts) {
            const key = (sc.service_key || sc.service || '').toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_');
            if (key && (key === svcKey || key.includes(svcKey))) {
              if (job.vehicle_type && sc.vehicle_prices) {
                const vp = sc.vehicle_prices[job.vehicle_type] ?? sc.vehicle_prices[job.vehicle_type?.toLowerCase?.().replace(/\s+/g, '_')];
                if (vp && (vp.baseCharge || vp.price || vp.amount)) {
                  computed = vp.baseCharge ?? vp.price ?? vp.amount;
                  break;
                }
              }
              if (sc.price || sc.baseCharge || sc.amount) {
                computed = sc.price ?? sc.baseCharge ?? sc.amount;
                break;
              }
            }
          }
        } else if (typeof serviceCosts === 'object') {
          const scEntry = serviceCosts[job.service_type] ?? serviceCosts[svcKey];
          if (scEntry) {
            if (job.vehicle_type && scEntry[job.vehicle_type]) {
              computed = scEntry[job.vehicle_type].baseCharge ?? scEntry[job.vehicle_type].price ?? scEntry[job.vehicle_type].amount;
            } else {
              computed = scEntry.price ?? scEntry.baseCharge ?? scEntry.amount;
            }
          }
        }
      }
    } catch (e) {
      console.error('Failed to compute job amount', e);
    }

    return computed != null ? Number(computed) : null;
  };

  const openNavigation = () => {
    // Active Job owns embedded navigation, including the correct towing leg.
    const activeJobNavigation = getTechnicianActiveJobNavigation(activeJob, {
      openNavigation: true,
    });
    if (!activeJobNavigation) {
      toast.error("No active job is available for navigation.");
      return;
    }

    navigate(activeJobNavigation.path, { state: activeJobNavigation.state });
  };

  const activeEarning = activeJob?.technicianEstimatedEarning ?? activeJob?.technician_estimated_earning ?? activeJob?.estimatedEarnings ?? activeJob?.amount ?? activeJob?.service_charge ?? activeJob?.serviceCharge;
  const activeAmountDisplay = activeJob && activeEarning != null
    ? (Number.isNaN(Number(activeEarning))
      ? null
      : Number(activeEarning))
    : null;
  const activeJobDialablePhone = String(
    activeJob?.contact_phone ?? activeJob?.phoneNumber ?? activeJob?.user?.phone ?? ""
  )
    .trim()
    .replace(/[^\d+]/g, "");
  const activeJobStatus = normalizeTechnicianStatus(activeJob?.status);
  const activeJobIsTowing = isTowingJob(activeJob);
  const activeJobDetails = readJobDetails(activeJob);
  const activeJobRouteDistance = activeJob?.routeDistanceKm ?? activeJob?.route_distance_km ?? null;
  const activeJobEstimatedDuration = activeJob?.estimatedDuration ?? activeJob?.estimated_duration ?? null;
  const activeJobTowingAction = activeJobIsTowing
    ? getTowingAction(activeJobStatus, activeJob?.payment_status ?? activeJob?.paymentStatus)
    : null;
  const activeJobDropAddress = activeJob?.dropAddress ?? activeJob?.drop_address ?? activeJob?.dropLocation?.address ?? null;
  // The booked tow trip, pickup to drop, sits with the drop address.
  const activeJobDropLabel = [
    "Drop",
    Number(activeJobRouteDistance) > 0 ? formatKm(Number(activeJobRouteDistance)) : null,
    Number(activeJobEstimatedDuration) > 0 ? formatMinutes(Number(activeJobEstimatedDuration)) : null,
  ].filter(Boolean).join(" · ");
  const visibleCancelledJob =
    activeJob && isCancelledStatus(activeJob?.status)
      ? buildCancelledJobDetails(activeJob, activeJob)
      : cancelledJob;
  const showCancelledJobCard = Boolean(isCancelled && visibleCancelledJob);
  const showActiveJobCard = Boolean(activeJob) && !showCancelledJobCard;

  if (isLoading) return <PageLoading shape="plain" />;
  if (!technician) return <Navigate to="/technician/login" replace />;
  if (technician?.verification_status !== "verified") {
    return <Navigate to="/technician/verification" replace />;
  }

  // Derived state for "Busy"
  const isBusy = Boolean(showActiveJobCard && !["completed", "closed", "cancelled", "rejected"].includes(activeJobStatus));

  // Enhanced Toggle Handler
  const handleToggleAvailability = (checked: boolean) => {
    if (isBusy && !checked) {
      toast.error("Cannot go offline while on an active job.", {
        description: "Please complete your current job first."
      });
      return;
    }
    toggleAvailability(checked);
  };

  const handleFleetDialogOpenChange = (open: boolean) => {
    setFleetDialogOpen(open);
    if (!open) {
      setSelectedVehicle(null);
    }
  };

  const handleEmployeeDialogOpenChange = (open: boolean) => {
    setEmployeeDialogOpen(open);
    if (!open) {
      setSelectedEmployee(null);
    }
  };

  const openCreateVehicleDialog = () => {
    setSelectedVehicle(null);
    setFleetDialogOpen(true);
  };

  const openCreateEmployeeDialog = () => {
    setSelectedEmployee(null);
    setEmployeeDialogOpen(true);
  };

  const handleCreateVehicle = async (payload: FleetVehicleInput) => {
    try {
      await towingManagement.createVehicle(payload);
      toast.success("Vehicle added to fleet.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to add vehicle.");
      throw error;
    }
  };

  const handleUpdateVehicle = async (id: string, payload: FleetVehicleInput) => {
    try {
      await towingManagement.updateVehicle(id, payload);
      toast.success("Fleet vehicle updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update vehicle.");
      throw error;
    }
  };

  const handleDeleteVehicle = async (vehicle: FleetVehicle) => {
    if (!window.confirm(`Delete ${vehicle.vehicle_number} from your fleet?`)) return;

    try {
      await towingManagement.deleteVehicle(vehicle.id);
      toast.success("Vehicle removed from fleet.");
      if (selectedVehicle?.id === vehicle.id) {
        handleFleetDialogOpenChange(false);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete vehicle.");
    }
  };

  const handleCreateEmployee = async (payload: TeamEmployeeInput) => {
    try {
      await towingManagement.createEmployee(payload);
      toast.success("Employee added to team.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to add employee.");
      throw error;
    }
  };

  const handleUpdateEmployee = async (id: string, payload: TeamEmployeeInput) => {
    try {
      await towingManagement.updateEmployee(id, payload);
      toast.success("Team member updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update employee.");
      throw error;
    }
  };

  const handleDeleteEmployee = async (employee: TeamEmployee) => {
    if (!window.confirm(`Delete ${employee.name} from your team?`)) return;

    try {
      await towingManagement.deleteEmployee(employee.id);
      toast.success("Employee removed from team.");
      if (selectedEmployee?.id === employee.id) {
        handleEmployeeDialogOpenChange(false);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete employee.");
    }
  };

  const totalEarningsValue = Number(walletSummary?.total_earnings ?? financials.total_earnings ?? stats.earnings ?? 0);
  const earningsBreakdown = buildEarningsBreakdown(walletSummary);
  const pointsBalance = calculateRewardPoints({
    totalEarnings: totalEarningsValue,
    completedJobs: Number(stats.jobs || 0),
  });
  const unreadNotifications = notifications.filter((notification: any) => !notification?.is_read).length;
  const defaultFleetCount = countEnabledVehicleTypes(technicianSnapshot?.vehicle_types);
  const defaultTeamCount = Number(
    (technicianSnapshot as any)?.service_providers_count ??
    (technicianSnapshot as any)?.team_members_count ??
    (technicianSnapshot as any)?.sub_providers_count ??
    (technicianSnapshot?.id ? 1 : 0)
  );
  const fleetCount = isTowingOperator ? towingManagement.vehicles.length : defaultFleetCount;
  const teamCount = isTowingOperator ? towingManagement.employees.length : defaultTeamCount;
  const technicianDisplayName = String(
    (technicianSnapshot as any)?.proprietor_name || technicianSnapshot?.name || "Technician"
  ).trim() || "Technician";
  const profilePhotoPath = String((technicianSnapshot as any)?.documents?.profile_photo || "").trim();
  const profileImageUrl = profilePhotoPath
    ? (/^https?:\/\//i.test(profilePhotoPath) ? profilePhotoPath : apiUrl(profilePhotoPath))
    : null;
  const averageRating = Array.isArray(reviews) && reviews.length > 0
    ? reviews.reduce((total, review) => total + Number(review?.rating || 0), 0) / reviews.length
    : null;

  // Home shows whenever no job is on. Messages, vehicles and team open in its place and are kept in the
  // address, so the phone's Back button closes them.
  const requestedView = new URLSearchParams(location.search).get("view");
  const homeView = showActiveJobCard
    ? "job"
    : requestedView === "messages"
      ? "messages"
      : isTowingOperator && (requestedView === "fleet" || requestedView === "team" || requestedView === "road")
        ? requestedView
        : "home";
  const openHomeView = (next: "messages" | "fleet" | "team" | "road") => navigate(`/technician/dashboard?view=${next}`);
  const closeHomeView = () => navigate("/technician/dashboard", { replace: true });

  return (
    <TechPage tab="home" wide={homeView === "job"} testId="technician-dashboard">
      {homeView === "home" ? (
        <TechHome
          name={technicianDisplayName}
          photoUrl={profileImageUrl}
          isOnline={isOnline}
          unread={unreadNotifications}
          todayEarnings={Number(stats.today || 0)}
          jobsDoneToday={stats.todayJobs ?? countJobsDoneToday(jobHistory)}
          points={pointsBalance}
          withdrawable={earningsBreakdown.withdrawable}
          jobsDone={Number(stats.jobs || 0)}
          rating={averageRating}
          pendingDues={Number(financials.pending_dues || 0)}
          towing={isTowingOperator}
          fleetCount={fleetCount}
          teamCount={teamCount}
          notice={showCancelledJobCard && visibleCancelledJob ? (
            <CancelledJobCard
              job={visibleCancelledJob}
              onViewDetails={() => {
                setCancelledJob(null);
                navigate("/technician/history");
              }}
            />
          ) : null}
          onToggleAvailability={handleToggleAvailability}
          onOpenMessages={() => openHomeView("messages")}
          onPayDues={handlePayDues}
          onOpenFleet={() => openHomeView("fleet")}
          onOpenTeam={() => openHomeView("team")}
          fleetOn={technicianSnapshot?.fleet_dispatch === true}
          onOpenRoad={() => openHomeView("road")}
        />
      ) : null}

      {homeView === "messages" ? <TechMessages messages={notifications} onBack={closeHomeView} onSeen={markMessagesRead} onOpenOffer={(requestId) => announcePushedJobOffer({ requestId })} /> : null}

      {homeView === "road" ? <TechRoad onBack={closeHomeView} onOpenTeam={() => openHomeView("team")} /> : null}

      {homeView === "fleet" ? (
        <TechFleet
          vehicles={towingManagement.vehicles}
          isLoading={towingManagement.isVehiclesLoading}
          isMutating={towingManagement.isMutating}
          error={towingManagement.vehicleError}
          dialogOpen={fleetDialogOpen}
          selectedVehicle={selectedVehicle}
          onBack={closeHomeView}
          onDialogOpenChange={handleFleetDialogOpenChange}
          onOpenCreate={openCreateVehicleDialog}
          onEditVehicle={(vehicle) => {
            setSelectedVehicle(vehicle);
            setFleetDialogOpen(true);
          }}
          onDeleteVehicle={handleDeleteVehicle}
          onRefresh={towingManagement.refreshVehicles}
          onCreateVehicle={handleCreateVehicle}
          onUpdateVehicle={handleUpdateVehicle}
        />
      ) : null}

      {homeView === "team" ? (
        <TechTeam
          employees={towingManagement.employees}
          vehicles={towingManagement.vehicles}
          isLoading={towingManagement.isEmployeesLoading}
          isMutating={towingManagement.isMutating}
          error={towingManagement.employeeError}
          dialogOpen={employeeDialogOpen}
          selectedEmployee={selectedEmployee}
          onBack={closeHomeView}
          onDialogOpenChange={handleEmployeeDialogOpenChange}
          onOpenCreate={openCreateEmployeeDialog}
          onEditEmployee={(employee) => {
            setSelectedEmployee(employee);
            setEmployeeDialogOpen(true);
          }}
          onDeleteEmployee={handleDeleteEmployee}
          onRefresh={towingManagement.refreshEmployees}
          onCreateEmployee={handleCreateEmployee}
          onUpdateEmployee={handleUpdateEmployee}
        />
      ) : null}

      {/* ACTIVE JOB HERO CARD */}
      {showActiveJobCard ? (
        <>
          <JobAlertsBanner />
          <div className="tj relative mx-auto mb-4 max-w-3xl overflow-hidden rounded-[2rem] border border-border bg-card shadow-xl shadow-slate-200/50 dark:bg-slate-900">

            {/* Live Map Header */}
            <div className="tj-map" style={{ height: 220 }}>
              <TechnicianJobMap
                techLocation={currentLocation}
                jobLocation={activeJob?.location && activeJob.location.lat != null && activeJob.location.lng != null ? { lat: Number(activeJob.location.lat), lng: Number(activeJob.location.lng) } : null}
                destinationLocation={activeJob?.dropLocation && activeJob.dropLocation.lat != null && activeJob.dropLocation.lng != null ? { lat: Number(activeJob.dropLocation.lat), lng: Number(activeJob.dropLocation.lng) } : null}
                routePolyline={activeJob?.routePolyline || activeJob?.routeMetadata?.polyline || null}
                showRoute={true}
              />

              <div className="tj-banner">
                <span className="tj-live" aria-hidden="true" />
                <div>
                  <small>Active job</small>
                  <b>{sentenceCase(formatTechnicianStatus(activeJob.status))}</b>
                </div>
              </div>
            </div>

            <div className="tj-card is-flat">
              <div className="tj-body" style={{ paddingTop: 16 }}>
                <div className="tj-stage">
                  <h2 className="tj-title">{activeJob.service_type?.replace(/-/g, " ")}</h2>
                </div>

                {activeJobDetails?.urgent ? (
                  <p className="tj-urgent" role="alert">
                    <MaterialSymbol name="warning" />
                    Urgent · {activeJobDetails.urgentReason}
                  </p>
                ) : null}

                <JobKeyStrip
                  earn={formatRupees(activeAmountDisplay)}
                  distance={formatKm(activeJobRoadRoute.distanceKm)}
                  eta={formatMinutes(activeJobRoadRoute.durationMinutes)}
                />

                <JobLocationBox
                  label={activeJobIsTowing ? "Pickup location" : "Customer location"}
                  address={activeJob.address || activeJob.location?.address || "Location not available"}
                  landmark={activeJobDetails?.landmark}
                  drop={activeJobIsTowing && activeJobDropAddress ? { label: activeJobDropLabel, address: String(activeJobDropAddress) } : null}
                />

                {activeJobDetails?.vehicleLine || activeJob.vehicle_model || activeJob.vehicle_type || activeJobDetails?.plate ? (
                  <JobVehicleRow
                    vehicleType={activeJob.vehicle_type}
                    name={activeJobDetails?.vehicleLine || activeJob.vehicle_model || activeJob.vehicle_type || "Vehicle"}
                    sub={activeJobDetails?.towTruckLabel ? `${activeJobDetails.towTruckLabel} needed` : null}
                    plate={activeJobDetails?.plate}
                  />
                ) : null}

                <div className="tj-line">
                  <span>Customer</span>
                  <b>{activeJob.contact_name || "Guest"}</b>
                </div>

                {activeJobDetails ? <JobSays details={activeJobDetails} /> : null}
              </div>

              {/* Action Buttons with Bottom Sheet flow feel */}
              <div className="tj-foot">
                {!['pending', 'assigned', 'paid'].includes(activeJobStatus) && !pendingAcceptanceId && (
                  <div className={`tj-pair ${activeJobDialablePhone ? "" : "is-single"}`}>
                    {activeJobDialablePhone && (
                      <a href={`tel:${activeJobDialablePhone}`} className="tj-act">
                        <MaterialSymbol name="call" />
                        Call
                      </a>
                    )}
                    <button type="button" className="tj-act is-dark" onClick={openNavigation}>
                      <MaterialSymbol name="navigation" />
                      Navigate
                    </button>
                  </div>
                )}

                {['pending', 'assigned'].includes(activeJobStatus) && (
                  <div className="tj-pair">
                    <button
                      type="button"
                      disabled={isJobActionLoading || Boolean(pendingAcceptanceId)}
                      onClick={() => handleRejectJob(activeJob.id)}
                      className="tj-act"
                    >
                      <MaterialSymbol name="close" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={isJobActionLoading || Boolean(pendingAcceptanceId)}
                      onClick={() => handleAcceptJob(activeJob.id)}
                      className="tj-cta"
                    >
                      <BusyLabel busy={isJobActionLoading}>Accept job</BusyLabel>
                    </button>
                  </div>
                )}

                {activeJobIsTowing && activeJobTowingAction && !['pending', 'assigned'].includes(activeJobStatus) && !pendingAcceptanceId && (
                  <button type="button" className="tj-cta" disabled={isJobActionLoading} onClick={() => handleStatusChange(activeJobTowingAction.status)}>
                    {sentenceCase(activeJobTowingAction.label)}
                  </button>
                )}

                {activeJobIsTowing && activeJobStatus === 'payment_pending' && !isPaidPaymentStatus(activeJob?.payment_status ?? activeJob?.paymentStatus) && (
                  <div className="tj-wait" role="status">
                    <LoadingLine inline />
                    Waiting for payment...
                  </div>
                )}

                {!activeJobIsTowing && activeJobStatus === 'accepted' && !pendingAcceptanceId && (
                  <button type="button" className="tj-cta" onClick={() => handleStatusChange('en-route')}>
                    Start journey
                  </button>
                )}

                {!activeJobIsTowing && activeJobStatus === 'en-route' && (
                  <button type="button" className="tj-cta" disabled={isJobActionLoading} onClick={() => handleStatusChange('arrived')}>
                    I&apos;ve arrived
                  </button>
                )}

                {!activeJobIsTowing && ['arrived', 'in-progress'].includes(activeJobStatus) && (
                  <button type="button" className="tj-cta is-dark" disabled={isJobActionLoading} onClick={() => handleStatusChange('completed')}>
                    Complete work
                  </button>
                )}

                {!activeJobIsTowing && activeJobStatus === 'payment_pending' && (
                  <div className="tj-wait" role="status">
                    <LoadingLine inline />
                    Waiting for payment...
                  </div>
                )}

                {!activeJobIsTowing && activeJobStatus === 'paid' && (
                  <button type="button" className="tj-cta" onClick={() => handleStatusChange('completed')}>
                    <MaterialSymbol name="check_circle" />
                    Finish job
                  </button>
                )}

                {canHandJobOver(activeJobStatus) && !pendingAcceptanceId && (
                  <button type="button" className="tj-ghost is-danger" disabled={isJobActionLoading} onClick={() => setReasonAsk({ kind: "hand-over" })}>
                    <MaterialSymbol name="close" />
                    {t("why.cannot")}
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      ) : null}

      <JobReasonSheet
        ask={reasonAsk}
        busy={isJobActionLoading}
        onClose={() => setReasonAsk(null)}
        onSend={(reason) => void (reasonAsk?.kind === "too-far" ? handleStatusChange(reasonAsk.status, reason) : handOverJob(reason))}
      />

      <TechnicianJobModal
        isOpen={showJobModal && !!incomingJob}
        job={incomingJob}
        isProcessing={isJobActionLoading || Boolean(pendingAcceptanceId)}
        processingMessage={acceptanceMessage}
        onRetryAcceptance={canRetryAcceptance ? () => void retryAcceptance().catch(() => {}) : undefined}
        isUnavailable={incomingJobUnavailable}
        unavailableMessage={incomingJobUnavailableMessage}
        onAccept={handleAcceptJob}
        onReject={handleRejectJob}
        onExpire={(jobId) => {
          stopAlertSound();
          setShowJobModal(false);
          setIncomingJob((current) => (String(current?.id) === jobId ? null : current));
          toast.info("The time to accept this job ran out.");
        }}
        onDismissUnavailable={(jobId) => {
          if (!incomingJob || String(incomingJob.id) !== String(jobId)) return;
          setIncomingJob(null);
          setIncomingJobUnavailable(false);
          setShowJobModal(false);
        }}
      />

      {/* Completion Modal */}
      {showCompletionModal && (
        <TechnicianJobCompletion
          amount={lastEarned}
          onClose={() => setShowCompletionModal(false)}
        />
      )}
    </TechPage>
  );
};

export default TechnicianDashboard;
