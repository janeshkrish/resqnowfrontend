import { useState, useEffect, useCallback, useRef } from "react";
import { toast } from "@/components/ui/sonner";
import { apiFetch } from "@/lib/api";
import { useSocket } from "@/contexts/SocketContext";
import { normalizeTechnicianStatus } from "@/utils/technicianStatus";

export interface TechnicianServiceRequest {
  id: string;
  service_type: string;
  vehicle_type: string | null;
  vehicle_model: string | null;
  address: string | null;
  description: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  status: string | null;
  payment_status: string | null;
  created_at: string;
  updated_at: string;
  user_id: string;
  location_lat: number | null;
  location_lng: number | null;
  drop_address?: string | null;
  dropLocation?: { lat?: number | null; lng?: number | null; address?: string | null } | null;
  drop_latitude?: number | null;
  drop_longitude?: number | null;
  routeDistanceKm?: number | null;
  route_distance_km?: number | null;
  estimatedDuration?: number | null;
  estimated_duration?: number | null;
  routeMetadata?: Record<string, any> | null;
  routeGeometry?: Record<string, any> | null;
  routePolyline?: Array<[number, number]> | null;
  vehicleCategory?: string | null;
  technicianEstimatedEarning?: number | null;
  estimatedEarnings?: number | null;
  amount?: number | null;
  pricingBreakdown?: Record<string, any> | null;
  // From the request form (see components/technician/JobDetails).
  vehicle_brand?: string | null;
  vehicle_subtype?: string | null;
  tow_truck_type?: string | null;
  request_details_json?: unknown;
  vehicleLine?: string | null;
  problem?: string[];
  answers?: unknown[];
  landmark?: string | null;
  plate?: string | null;
  customerNote?: string | null;
  urgent?: boolean;
  attachments?: unknown[];
}

interface UseRealtimeTechnicianRequestsOptions {
  onNewRequest?: (request: TechnicianServiceRequest) => void;
  onRequestUpdated?: (request: TechnicianServiceRequest) => void;
}

const TOWING_STATUS_EVENTS = [
  "vehicle_loaded",
  "tow_started",
  "arrived_drop",
  "service_completed",
  "payment_pending",
  "job_closed",
];

export const useRealtimeTechnicianRequests = (
  technicianId: string | undefined,
  options?: UseRealtimeTechnicianRequestsOptions
) => {
  const [requests, setRequests] = useState<TechnicianServiceRequest[]>([]);
  const [isLoading, setIsLoading] = useState(!!technicianId);
  const [error, setError] = useState<string | null>(null);

  const { socket, isConnected } = useSocket();
  const optionsRef = useRef(options);
  useEffect(() => { optionsRef.current = options; });

  // Fetch all requests for this technician
  const fetchRequests = useCallback(async () => {
    if (!technicianId) return;

    setIsLoading(true);
    setError(null);

    try {
      // Fetch from specific technician endpoint
      const res = await apiFetch(`/api/technicians/requests`, { technician: true });
      if (!res.ok) {
        console.warn("Failed to fetch requests via technician endpoint");
        throw new Error("Failed to fetch requests");
      }
      const data = await res.json();
      setRequests(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Error fetching requests:', err);
      setError(err.message || 'Failed to load requests');
    } finally {
      setIsLoading(false);
    }
  }, [technicianId]);

  // Update request status
  const updateRequestStatus = useCallback(async (
    requestId: string,
    newStatus: string
  ): Promise<boolean> => {
    try {
      // Use the generic status update endpoint
      const res = await apiFetch(`/api/service-requests/${requestId}/technician-status`, {
        method: "PATCH",
        technician: true,
        body: JSON.stringify({ status: newStatus })
      });

      if (!res.ok) throw new Error("Update failed");

      toast.success(`Request ${newStatus === 'completed' ? 'completed' : 'updated'} successfully`);

      // Optimistic update
      setRequests(prev => prev.map(r =>
        r.id === requestId ? { ...r, status: newStatus, updated_at: new Date().toISOString() } : r
      ));

      return true;
    } catch (err: any) {
      console.error('Error updating request:', err);
      toast.error('Failed to update request');
      return false;
    }
  }, []);

  // Listen to Socket Events
  useEffect(() => {
    if (!socket || !technicianId) return;

    const handleNewRequest = (raw: any) => {
      console.log('New request received via socket:', raw);
      const request: TechnicianServiceRequest = {
        id: String(raw.requestId || raw.id),
        service_type: raw.serviceType || raw.service_type || 'service',
        vehicle_type: raw.vehicleType || raw.vehicle_type || null,
        vehicle_model: raw.vehicle_model || null,
        address: raw.address || raw.location?.address || null,
        description: raw.description || null,
        contact_name: raw.customerName || raw.contact_name || null,
        contact_phone: raw.contact_phone || null,
        contact_email: raw.contact_email || null,
        status: normalizeTechnicianStatus(raw.status || 'assigned'),
        payment_status: raw.payment_status || null,
        created_at: raw.created_at || new Date().toISOString(),
        updated_at: raw.updated_at || new Date().toISOString(),
        user_id: String(raw.user_id || ''),
        location_lat: raw.location?.lat ?? raw.location_lat ?? null,
        location_lng: raw.location?.lng ?? raw.location_lng ?? null,
        drop_address: raw.dropAddress || raw.drop_address || raw.dropLocation?.address || null,
        dropLocation: raw.dropLocation || (raw.drop_address ? { lat: raw.drop_latitude ?? null, lng: raw.drop_longitude ?? null, address: raw.drop_address } : null),
        drop_latitude: raw.dropLocation?.lat ?? raw.drop_latitude ?? null,
        drop_longitude: raw.dropLocation?.lng ?? raw.drop_longitude ?? null,
        routeDistanceKm: raw.routeDistanceKm ?? raw.route_distance_km ?? null,
        route_distance_km: raw.route_distance_km ?? raw.routeDistanceKm ?? null,
        estimatedDuration: raw.estimatedDuration ?? raw.estimated_duration ?? null,
        estimated_duration: raw.estimated_duration ?? raw.estimatedDuration ?? null,
        routeMetadata: raw.routeMetadata || raw.route_metadata || null,
        routeGeometry: raw.routeGeometry || raw.route_geometry || raw.routeMetadata?.geometry || null,
        routePolyline: raw.routePolyline || raw.route_polyline || raw.routeMetadata?.polyline || null,
        vehicleCategory: raw.vehicleCategory || raw.vehicle_category || null,
        technicianEstimatedEarning: raw.technicianEstimatedEarning ?? raw.technician_estimated_earning ?? null,
        estimatedEarnings: raw.estimatedEarnings ?? raw.technicianEstimatedEarning ?? raw.technician_estimated_earning ?? null,
        amount: raw.technicianEstimatedEarning ?? raw.estimatedEarnings ?? raw.amount ?? raw.priceAmount ?? null,
        pricingBreakdown: raw.pricingBreakdown || raw.pricing_breakdown || null,
        vehicle_brand: raw.vehicleBrand ?? raw.vehicle_brand ?? null,
        vehicle_subtype: raw.vehicleSubtype ?? raw.vehicle_subtype ?? null,
        tow_truck_type: raw.towTruckType ?? raw.tow_truck_type ?? null,
        request_details_json: raw.request_details_json ?? null,
        vehicleLine: raw.vehicleLine ?? null,
        problem: Array.isArray(raw.problem) ? raw.problem : undefined,
        answers: Array.isArray(raw.answers) ? raw.answers : undefined,
        landmark: raw.landmark ?? null,
        plate: raw.plate ?? null,
        customerNote: raw.customerNote ?? null,
        urgent: Boolean(raw.urgent),
        attachments: Array.isArray(raw.attachments) ? raw.attachments : undefined,
      };

      setRequests(prev => {
        const exists = prev.some(r => String(r.id) === String(request.id));
        return exists ? prev : [request, ...prev];
      });
      optionsRef.current?.onNewRequest?.(request);
      toast.info("New Service Request", {
        description: `${request.service_type} nearby`
      });
    };

    const handleRequestUpdate = (request: any) => {
      console.log('Request updated via socket:', request);
      const requestId = String(request.requestId || request.id);
      setRequests(prev => {
        return prev.map(r => String(r.id) === requestId ? { ...r, ...request, id: requestId, status: normalizeTechnicianStatus(request.status || r.status) } : r);
      });
      optionsRef.current?.onRequestUpdated?.({ ...(request as any), id: requestId });
    };

    const handleListUpdate = () => {
      fetchRequests();
    };

    socket.on('job_offer', handleNewRequest);
    socket.on('JOB_ALERT', handleNewRequest);
    socket.on('job:assigned', handleNewRequest);
    socket.on('job_assigned', handleNewRequest);
    socket.on('job:status_update', handleRequestUpdate);
    socket.on('job:list_update', handleListUpdate);
    TOWING_STATUS_EVENTS.forEach((eventName) => {
      socket.on(eventName, handleRequestUpdate);
    });

    // Initial fetch
    fetchRequests();

    return () => {
      socket.off('job_offer', handleNewRequest);
      socket.off('JOB_ALERT', handleNewRequest);
      socket.off('job:assigned', handleNewRequest);
      socket.off('job_assigned', handleNewRequest);
      socket.off('job:status_update', handleRequestUpdate);
      socket.off('job:list_update', handleListUpdate);
      TOWING_STATUS_EVENTS.forEach((eventName) => {
        socket.off(eventName, handleRequestUpdate);
      });
    };
  }, [socket, technicianId, fetchRequests]);

  return {
    requests,
    isLoading,
    isConnected,
    error,
    refresh: fetchRequests,
    updateRequestStatus
  };
};
