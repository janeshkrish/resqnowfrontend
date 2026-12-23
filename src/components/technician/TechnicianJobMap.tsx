import React, { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { Card, CardContent } from "../ui/card";
import { fetchRoute, routePolylineFromMetadata } from "@/lib/geo";
import { routeLookupDue, type RouteLookup } from "@/hooks/useRoadRouteEstimate";
import { TOMTOM_ATTRIBUTION, tomTomTileUrl } from '@/lib/mapProvider/tiles';

// Fix Leaflet icons
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

const DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

// Custom Icons
const getCustomIcon = (color: string) => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="${color}" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
        <circle cx="12" cy="10" r="3"/>
      </svg>`;

    return L.divIcon({
        className: 'custom-icon',
        html: svg,
        iconSize: [36, 36],
        iconAnchor: [18, 36],
        popupAnchor: [0, -36]
    });
};

const techIcon = getCustomIcon('#3B82F6'); // Blue
const customerIcon = getCustomIcon('#EF4444'); // Red

type Point = { lat: number; lng: number };

/** The same object for as long as the place is the same: callers build a new one on every render. */
function useSamePoint(point: Point | null | undefined): Point | null {
    const ref = useRef<Point | null>(null);
    if (!point) ref.current = null;
    else if (ref.current?.lat !== point.lat || ref.current?.lng !== point.lng) ref.current = { lat: point.lat, lng: point.lng };
    return ref.current;
}

interface TechnicianJobMapProps {
    techLocation: { lat: number; lng: number } | null;
    jobLocation: { lat: number; lng: number } | null;
    destinationLocation?: { lat: number; lng: number } | null;
    showRoute?: boolean;
    routePolyline?: Array<[number, number]> | null;
}

function MapController({ techLoc, jobLoc, destLoc }: { techLoc: { lat: number, lng: number } | null, jobLoc: { lat: number, lng: number } | null, destLoc?: { lat: number, lng: number } | null }) {
    const map = useMap();

    useEffect(() => {
        const points = [techLoc, jobLoc, destLoc].filter(Boolean) as { lat: number; lng: number }[];
        if (points.length > 1) {
            const bounds = L.latLngBounds(points.map((point) => [point.lat, point.lng] as [number, number]));
            map.fitBounds(bounds, { padding: [50, 50] });
        } else if (techLoc) {
            map.setView([techLoc.lat, techLoc.lng], 13);
        } else if (jobLoc) {
            map.setView([jobLoc.lat, jobLoc.lng], 13);
        }
    }, [map, techLoc, jobLoc, destLoc]);

    return null;
}

const TechnicianJobMap: React.FC<TechnicianJobMapProps> = ({ showRoute = false, routePolyline, ...places }) => {
    const [routePath, setRoutePath] = useState<[number, number][]>([]);
    const techLocation = useSamePoint(places.techLocation);
    const jobLocation = useSamePoint(places.jobLocation);
    const destinationLocation = useSamePoint(places.destinationLocation);
    const askedRef = useRef<(RouteLookup & { trip: string }) | null>(null);

    useEffect(() => {
        const suppliedRoute = routePolylineFromMetadata({ polyline: routePolyline });
        if (suppliedRoute.length > 1) {
            askedRef.current = null;
            setRoutePath(suppliedRoute);
            return;
        }

        const waypoints = [techLocation, jobLocation, destinationLocation].filter(Boolean) as Point[];
        if (!showRoute || waypoints.length < 2) {
            askedRef.current = null;
            setRoutePath([]);
            return;
        }

        // A moving technician's route is asked for again only after some ground, not at every step.
        const trip = JSON.stringify([jobLocation, destinationLocation]);
        const from = waypoints[0];
        if (askedRef.current?.trip === trip && !routeLookupDue(askedRef.current, from)) return;
        const lookup = { from, at: Date.now(), failed: false, trip };
        askedRef.current = lookup;
        const loadRoute = async () => {
            try {
                const route = await fetchRoute(waypoints, "full");
                if (askedRef.current !== lookup) return;
                const coords = routePolylineFromMetadata(route);
                if (coords.length > 1) {
                    setRoutePath(coords);
                }
            } catch (e) {
                if (askedRef.current !== lookup) return;
                console.error("Route Fetch Error:", e);
                lookup.failed = true;
                setRoutePath([]);
            }
        };
        void loadRoute();
    }, [showRoute, techLocation, jobLocation, destinationLocation, routePolyline]);

    const center: [number, number] = techLocation
        ? [techLocation.lat, techLocation.lng]
        : jobLocation
            ? [jobLocation.lat, jobLocation.lng]
            : [12.9716, 77.5946];

    return (
        <Card className="overflow-hidden border-0 shadow-none h-full">
            <CardContent className="p-0 h-full">
                <div className="h-full w-full relative z-0 min-h-[300px]">
                    <MapContainer
                        center={center}
                        zoom={13}
                        style={{ height: '100%', width: '100%' }}
                        zoomControl={false}
                    >
                        <TileLayer
                            attribution={TOMTOM_ATTRIBUTION}
                            url={tomTomTileUrl()}
                        />

                        <MapController techLoc={techLocation} jobLoc={jobLocation} destLoc={destinationLocation} />

                        {techLocation && (
                            <Marker position={[techLocation.lat, techLocation.lng]} icon={techIcon}>
                                <Popup>You (Technician)</Popup>
                            </Marker>
                        )}

                        {jobLocation && (
                            <Marker position={[jobLocation.lat, jobLocation.lng]} icon={customerIcon}>
                                <Popup>Customer Location</Popup>
                            </Marker>
                        )}

                        {destinationLocation && (
                            <Marker position={[destinationLocation.lat, destinationLocation.lng]} icon={customerIcon}>
                                <Popup>Drop Location</Popup>
                            </Marker>
                        )}

                        {routePath.length > 0 && (
                            <Polyline positions={routePath} color="#2563eb" weight={4} opacity={0.7} />
                        )}
                    </MapContainer>
                </div>
            </CardContent>
        </Card>
    );
};

export default TechnicianJobMap;
