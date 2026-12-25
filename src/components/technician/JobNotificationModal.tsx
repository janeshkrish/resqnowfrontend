import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useSocket } from '@/contexts/SocketContext';
import { useTechnicianAuth } from '@/contexts/TechnicianAuthContext';
import { useTechnicianJob } from '@/contexts/TechnicianJobContext';
import { useOpenJobOffers } from '@/hooks/useOpenJobOffers';
import { apiFetch, readJsonSafely } from '@/lib/api';
import { createJobAlertSiren } from '@/lib/jobAlertSound';
import { offerRequestId, onClosedJobOffer, onPushedJobOffer } from '@/lib/jobOfferEvents';
import { getTechnicianActiveJobPath } from '@/lib/technicianActiveJobRoute';
import { fetchTechnicianOffer, toJobRequest } from '@/lib/technicianJobOffer';
import { normalizeTechnicianStatus } from '@/utils/technicianStatus';
import { TechnicianJobModal, type JobRequest } from './TechnicianJobModal';

const JOB_TAKEN_MESSAGE = 'This job has already been taken by another technician.';
const FREE_STATUSES = ['pending', 'completed', 'closed', 'cancelled', 'rejected'];


/**
 * The new-request card on every technician page except the dashboard, which shows the same
 * card itself. Offers come from the socket, or from a push while the app is open.
 */
const JobNotificationModal = () => {
  const { socket, isConnected } = useSocket();
  const { token } = useTechnicianAuth();
  const { acceptedJobId, setAcceptedJobId, acceptJob, pendingAcceptanceId, acceptanceMessage, checkAcceptance, canRetryAcceptance, retryAcceptance } = useTechnicianJob();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isDashboardRoute = pathname.startsWith('/technician/dashboard');
  const [job, setJob] = useState<JobRequest | null>(null);
  const [isUnavailable, setIsUnavailable] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [unavailableMessage, setUnavailableMessage] = useState(JOB_TAKEN_MESSAGE);
  const jobRef = useRef<JobRequest | null>(null);
  const unavailableRef = useRef(false);
  const acceptedJobIdRef = useRef(acceptedJobId);
  const pendingAcceptanceRef = useRef(pendingAcceptanceId);
  const isMountedRef = useRef(true);
  const sirenRef = useRef<ReturnType<typeof createJobAlertSiren> | null>(null);

  jobRef.current = job;
  unavailableRef.current = isUnavailable;
  acceptedJobIdRef.current = acceptedJobId;
  pendingAcceptanceRef.current = pendingAcceptanceId;

  const siren = () => (sirenRef.current ??= createJobAlertSiren());

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      sirenRef.current?.stop();
    };
  }, []);

  const close = useCallback(() => {
    siren().stop();
    setJob(null);
    setIsUnavailable(false);
  }, []);

  const markClosed = useCallback((requestId: string, message = JOB_TAKEN_MESSAGE) => {
    const current = jobRef.current;
    if (!current || String(current.id) !== requestId) return;
    if (pendingAcceptanceRef.current === requestId) { void checkAcceptance(); return; }
    siren().stop();
    setIsUnavailable(true);
    setUnavailableMessage(message);
    toast.warning(message);
  }, [checkAcceptance]);

  const showOffer = useCallback(async (raw: Record<string, unknown>, source: 'socket' | 'push') => {
    const requestId = offerRequestId(raw);
    if (!requestId || acceptedJobIdRef.current === requestId) return;
    // JOB_ALERT, job_offer and the push are the same offer: keep the card that is open.
    const current = jobRef.current;
    const incomingOfferId = raw.offerId ?? raw.offer_id;
    if (current && String(current.id) === requestId && !unavailableRef.current && (!incomingOfferId || String(incomingOfferId) === current.offerId)) return;

    try {
      const activeJobRes = await apiFetch('/api/technicians/me/active-job', { technician: true });
      const activeJob = activeJobRes.ok ? await readJsonSafely<{ id?: unknown; status?: string }>(activeJobRes) : null;
      if (activeJob?.id && !FREE_STATUSES.includes(normalizeTechnicianStatus(activeJob.status))) return;
    } catch {
      // Still show the offer if the busy check fails.
    }

    let next = source === 'socket' ? toJobRequest(raw) : null;
    if (source === 'push') {
      // A push carries a short summary and may be late: read the offer, and skip it once closed.
      const offer = await fetchTechnicianOffer(requestId).catch(() => null);
      if (!offer?.available) return;
      next = offer.job;
    }
    if (!next || !isMountedRef.current) return;
    setJob(next);
    setIsUnavailable(false);
    setUnavailableMessage(JOB_TAKEN_MESSAGE);
    siren().start();
  }, []);

  useEffect(() => {
    if (!socket || isDashboardRoute) return;
    const handleOffer = (data: Record<string, unknown>) => void showOffer(data || {}, 'socket');
    const handleRevoked = (data: Record<string, unknown>) => markClosed(offerRequestId(data), String(data.message || JOB_TAKEN_MESSAGE));
    const handleStatus = (data: Record<string, unknown>) => {
      const current = jobRef.current;
      if (!current || String(current.id) !== offerRequestId(data)) return;
      if (normalizeTechnicianStatus(String(data?.status || '')) !== 'pending') close();
    };

    socket.on('job_offer', handleOffer);
    socket.on('JOB_ALERT', handleOffer);
    socket.on('job:revoked', handleRevoked);
    socket.on('JOB_TAKEN', handleRevoked);
    socket.on('job:status_update', handleStatus);
    return () => {
      socket.off('job_offer', handleOffer);
      socket.off('JOB_ALERT', handleOffer);
      socket.off('job:revoked', handleRevoked);
      socket.off('JOB_TAKEN', handleRevoked);
      socket.off('job:status_update', handleStatus);
    };
  }, [socket, isDashboardRoute, showOffer, markClosed, close]);

  useEffect(() => {
    if (isDashboardRoute || !token) return;
    const stopOffers = onPushedJobOffer((offer) => {
      void showOffer(offer, 'push');
      return true;
    });
    const stopClosed = onClosedJobOffer(markClosed);
    return () => {
      stopOffers();
      stopClosed();
    };
  }, [isDashboardRoute, token, showOffer, markClosed]);

  // An offer that came while the app was closed or without signal (T-07).
  useOpenJobOffers({
    enabled: !isDashboardRoute && Boolean(token),
    live: Boolean(isConnected),
    busy: () => Boolean((jobRef.current && !unavailableRef.current) || pendingAcceptanceRef.current),
  });

  // Leaving for the dashboard hands the offer to its own card.
  useEffect(() => {
    if (isDashboardRoute) close();
  }, [isDashboardRoute, close]);

  const handleAccept = async (jobId: string, offerId?: string) => {
    const requestId = String(jobId || '').trim();
    if (!requestId || isSubmitting || pendingAcceptanceId) return;
    if (isUnavailable) {
      toast.error(JOB_TAKEN_MESSAGE);
      return;
    }
    if (!token) {
      toast.error('Your technician session has expired. Please log in again.');
      return;
    }

    try {
      setIsSubmitting(true);
      siren().stop();
      const data = await acceptJob(requestId, offerId ?? jobRef.current?.offerId);
      if (!isMountedRef.current) return;

      const acceptedRequest = data.request || data.job || null;
      const acceptedId = String(acceptedRequest?.id || requestId).trim();
      toast.success('Job Accepted!');
      close();
      setAcceptedJobId(acceptedId);
      navigate(getTechnicianActiveJobPath(acceptedId), {
        replace: true,
        state: {
          jobId: acceptedId,
          job: acceptedRequest
            ? {
                ...acceptedRequest,
                id: acceptedId,
                status: normalizeTechnicianStatus(acceptedRequest.status || acceptedRequest.job_status || 'accepted'),
              }
            : { id: acceptedId, status: 'accepted' },
          alertAction: 'accept',
          alertSource: 'modal',
        },
      });
    } catch (error) {
      if (!isMountedRef.current) return;
      const failure = error as { code?: string; message?: string };
      const message = failure.message || 'Unable to confirm job acceptance.';
      if (failure.code !== 'acceptance_unknown') {
        setUnavailableMessage(message);
        setIsUnavailable(true);
      }
      toast.error(message);
    } finally {
      if (isMountedRef.current) setIsSubmitting(false);
    }
  };

  const handleReject = async (jobId: string) => {
    if (isSubmitting || pendingAcceptanceId) return;
    const requestId = String(jobId || '').trim();
    const wasUnavailable = isUnavailable;
    close();
    if (!requestId || wasUnavailable) return;
    try {
      // Frees the offer for the next technician now instead of at its timeout.
      const res = await apiFetch(`/api/service-requests/${encodeURIComponent(requestId)}/technician-status`, {
        method: 'PATCH',
        technician: true,
        body: JSON.stringify({ status: 'rejected' }),
      });
      if (res.ok) toast.info('Job Rejected');
    } catch {
      // The offer times out on the server anyway.
    }
  };

  if (!job || isDashboardRoute) return token && acceptanceMessage ? (
    <div role="status" className="mx-4 my-2 rounded-lg border border-amber-400/40 bg-amber-50 p-3 text-sm text-slate-900">
      {acceptanceMessage}
      {pendingAcceptanceId ? <button className="ml-2 underline" onClick={() => void checkAcceptance()}>Check again</button> : null}
      {canRetryAcceptance ? <button className="ml-2 underline" onClick={() => void retryAcceptance().catch(() => {})}>Retry acceptance</button> : null}
    </div>
  ) : null;

  return (
    <TechnicianJobModal
      isOpen
      job={job}
      isProcessing={isSubmitting || Boolean(pendingAcceptanceId)}
      processingMessage={acceptanceMessage}
      onRetryAcceptance={canRetryAcceptance ? () => void retryAcceptance().catch(() => {}) : undefined}
      isUnavailable={isUnavailable}
      unavailableMessage={unavailableMessage}
      onAccept={handleAccept}
      onReject={handleReject}
      onExpire={close}
      onDismissUnavailable={close}
    />
  );
};

export default JobNotificationModal;
