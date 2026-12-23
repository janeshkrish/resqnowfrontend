import React, { useEffect, useRef, useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@/components/ui/dialog";
import MaterialSymbol from "@/components/home/MaterialSymbol";
import SlideToSend from "@/components/request-form/SlideToSend";
import { cn } from "@/lib/utils";
import type { TechnicianJobDetails } from "@/lib/technicianJobDetails";
import { formatKm, formatMinutes, formatRupees, vehicleImageFor } from "@/lib/technicianJobCard";
import { JobKeyStrip, JobLocationBox, JobSays } from "./JobCardParts";

export interface JobRequest {
    id: string; // Job ID / Service Request ID
    offerId?: string;
    /** When this card stops, on this phone's clock (`offerDeadline`). Null when the server gave no end. */
    expiresAt?: number | null;
    isTowing?: boolean;
    customerName: string;
    serviceType: string;
    vehicleType: string;
    location: {
        lat: number;
        lng: number;
        address: string;
    };
    distance: number; // km
    amount: number;
    eta?: string | number | null;
    dropLocation?: {
        lat?: number | null;
        lng?: number | null;
        address?: string | null;
    } | null;
    routeDistanceKm?: number | null;
    estimatedDuration?: number | null;
    vehicleCategory?: string | null;
    /** The technician's way to the customer, as dispatch measured it. Null when it wasn't sent. */
    pickupDistanceKm?: number | null;
    etaMinutes?: number | null;
    /** What the customer told us in the request form. */
    details?: TechnicianJobDetails | null;
}

interface TechnicianJobModalProps {
    job: JobRequest | null;
    isOpen: boolean;
    isProcessing?: boolean;
    processingMessage?: string | null;
    onRetryAcceptance?: () => void;
    isUnavailable?: boolean;
    unavailableMessage?: string;
    onAccept: (jobId: string, offerId?: string) => void;
    onReject: (jobId: string) => void;
    /** Time ran out on an offer the server closes itself: not a refusal, so the job may be offered again. */
    onExpire?: (jobId: string) => void;
    onDismissUnavailable?: (jobId: string) => void;
}

// For an offer the server gave no end.
const OFFER_SECONDS = 30;

export function TechnicianJobModal({
    job,
    isOpen,
    isProcessing = false,
    processingMessage,
    onRetryAcceptance,
    isUnavailable = false,
    unavailableMessage = "This job has already been taken by another technician.",
    onAccept,
    onReject,
    onExpire,
    onDismissUnavailable,
}: TechnicianJobModalProps) {
    const [timeLeft, setTimeLeft] = useState(OFFER_SECONDS);
    const [offerSeconds, setOfferSeconds] = useState(OFFER_SECONDS);
    const jobId = job?.id;
    const offerId = job?.offerId;
    const expiresAt = job?.expiresAt ?? null;
    const timeUpRef = useRef<(id: string) => void>(() => { });
    timeUpRef.current = expiresAt !== null && onExpire ? onExpire : onReject;

    useEffect(() => {
        if (!isOpen || isUnavailable || isProcessing || !jobId) return;
        // Read from the clock at every tick: a sleeping phone stops timers, not the offer.
        const deadline = expiresAt ?? Date.now() + OFFER_SECONDS * 1000;
        const secondsLeft = () => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        setOfferSeconds(Math.max(1, secondsLeft()));
        setTimeLeft(secondsLeft());
        const timer = setInterval(() => {
            const left = secondsLeft();
            setTimeLeft(left);
            if (left > 0) return;
            clearInterval(timer);
            timeUpRef.current(jobId);
        }, 1000);
        return () => clearInterval(timer);
    }, [isOpen, isUnavailable, isProcessing, jobId, offerId, expiresAt]);

    if (!job) return null;

    const details = job.details ?? null;
    const serviceLabel = String(job.serviceType || "Service").replace(/-/g, " ");
    const vehicleLabel = details?.vehicleLine || String(job.vehicleType || "Vehicle").replace(/-/g, " ");
    const isTowing = Boolean(job.isTowing);
    // For a tow, `distance` and `estimatedDuration` are the trip to the drop point, so the way
    // to the pickup comes only from what dispatch measured for this technician.
    const pickupKm = job.pickupDistanceKm ?? (!isTowing && job.distance > 0 ? job.distance : null);
    const dropAddress = String(job.dropLocation?.address || "").trim();
    const dropParts = [
        job.routeDistanceKm ? formatKm(Number(job.routeDistanceKm)) : null,
        job.estimatedDuration ? formatMinutes(Number(job.estimatedDuration)) : null,
    ].filter(Boolean);
    const kicker = isUnavailable
        ? "Offer closed"
        : ["New request", details?.towTruckLabel ? `${details.towTruckLabel} needed` : null].filter(Boolean).join(" · ");

    const dismiss = () => {
        if (isUnavailable && onDismissUnavailable) onDismissUnavailable(job.id);
        else onReject(job.id);
    };

    return (
        <Dialog open={isOpen} onOpenChange={() => { }}>
            <DialogContent
                className={cn(
                    "tj tj-sheet fixed top-auto bottom-0 left-0 right-0 w-full !max-w-full sm:!max-w-lg sm:left-1/2 sm:-translate-x-1/2",
                    // A bottom sheet on a phone; on a wide screen the whole card sits in the middle.
                    "sm:top-1/2 sm:bottom-auto",
                    "gap-0 p-0 !m-0 border-0 shadow-[0_-24px_60px_rgba(0,0,0,0.45)]",
                    "data-[state=closed]:slide-out-to-bottom-full data-[state=open]:slide-in-from-bottom-full duration-500",
                    "transform-none sm:transform",
                    "z-[200] [&>button]:hidden"
                )}
                autoFocus={false}
                onPointerDownOutside={(e) => e.preventDefault()}
            >
                <span className="tj-grab" aria-hidden="true" />
                <div className="tj-body">
                    <div className="tj-head">
                        <span className="tj-thumb is-big">
                            <img src={vehicleImageFor(job.vehicleType)} alt="" draggable={false} />
                        </span>
                        <div className="tj-head-id">
                            <p className="tj-kicker">{kicker}</p>
                            <DialogTitle className="tj-title">{serviceLabel}</DialogTitle>
                            <p className="tj-veh">{vehicleLabel}</p>
                        </div>
                    </div>
                    <DialogDescription className="sr-only">
                        New service request from {job.customerName || "a customer"}. Slide to accept or reject it.
                    </DialogDescription>

                    {details?.urgent && !isUnavailable ? (
                        <p className="tj-urgent" role="alert">
                            <MaterialSymbol name="warning" />
                            Urgent · {details.urgentReason}
                        </p>
                    ) : null}

                    <JobKeyStrip
                        earn={formatRupees(Number.isFinite(Number(job.amount)) && Number(job.amount) > 0 ? Number(job.amount) : null)}
                        distance={formatKm(pickupKm)}
                        eta={formatMinutes(job.etaMinutes ?? null)}
                    />

                    <JobLocationBox
                        label={isTowing ? "Pickup location" : "Customer location"}
                        address={job.location?.address || "Location not available"}
                        landmark={details?.landmark}
                        drop={dropAddress ? { label: ["Drop", ...dropParts].join(" · "), address: dropAddress } : null}
                    />

                    {details ? <JobSays details={details} /> : null}

                    {isUnavailable ? (
                        <p className="tj-closed" role="status">
                            <MaterialSymbol name="info" />
                            {unavailableMessage}
                        </p>
                    ) : null}
                </div>

                <div className="tj-foot">
                    {processingMessage ? <p role="status">{processingMessage}</p> : null}
                    {onRetryAcceptance ? <button type="button" className="tj-ghost rq-press" onClick={onRetryAcceptance}>Retry acceptance</button> : null}
                    {isUnavailable ? (
                        <button type="button" className="tj-ghost rq-press" onClick={dismiss}>
                            Dismiss
                        </button>
                    ) : (
                        <>
                            <div className="tj-time" role="timer" aria-label={`${timeLeft} seconds left to accept`}>
                                <div className="tj-bar" aria-hidden="true"><i style={{ width: `${Math.min(1, timeLeft / offerSeconds) * 100}%` }} /></div>
                                <b>{timeLeft} sec</b>
                            </div>
                            <SlideToSend
                                text="Slide to accept"
                                busyText={processingMessage ? "Checking acceptance…" : "Accepting…"}
                                busy={isProcessing}
                                urgent={Boolean(details?.urgent)}
                                onSend={() => job.offerId ? onAccept(job.id, job.offerId) : onAccept(job.id)}
                            />
                            <button type="button" className="tj-ghost rq-press" onClick={() => onReject(job.id)} disabled={isProcessing}>
                                <MaterialSymbol name="close" />
                                Reject
                            </button>
                        </>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
