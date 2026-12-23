import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowRight, MapPin, Phone } from "lucide-react";

import { LoadingLine } from "@/components/loading/LoadingLine";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { reverseGeocode } from "@/lib/geo";
import { SUPPORT_PHONE } from "@/lib/support";

// Someone on this page may be in danger, so it says only what is true: nothing has been sent yet.
// Calling comes first; it works without the form and without internet.
const Emergency = () => {
  const [isLoadingLocation, setIsLoadingLocation] = useState(true);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [currentLocation, setCurrentLocation] = useState<string | null>(null);
  const navigate = useNavigate();

  const detectLocation = useCallback(() => {
    setIsLoadingLocation(true);
    setLocationError(null);

    if (!navigator.geolocation) {
      setLocationError("This phone or browser can't share its location. You can enter it in the next step.");
      setIsLoadingLocation(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const { address } = await reverseGeocode(coords.latitude, coords.longitude);
          setCurrentLocation(address || `Lat: ${coords.latitude}, Long: ${coords.longitude}`);
        } catch {
          setCurrentLocation(`Lat: ${coords.latitude}, Long: ${coords.longitude}`);
        } finally {
          setIsLoadingLocation(false);
        }
      },
      (error) => {
        setLocationError(
          error.code === 1
            ? "Location is switched off for ResQNow. Allow it, or enter your location in the next step."
            : "We could not find your location. Try again, or enter it in the next step."
        );
        setIsLoadingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 }
    );
  }, []);

  useEffect(() => { detectLocation(); }, [detectLocation]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-red-50 to-white py-12 dark:from-slate-950 dark:to-slate-950">
      <div className="container mx-auto max-w-md px-4">
        <div className="overflow-hidden rounded-xl border border-red-100 bg-card shadow-lg dark:border-slate-800 dark:bg-slate-900">
          <div className="bg-gradient-to-r from-red-600 to-red-700 p-6 text-white">
            <h1 className="mb-2 text-2xl font-bold">Emergency help</h1>
            <p role="status" className="font-semibold">Your request is not sent yet.</p>
          </div>

          <div className="space-y-6 p-6">
            <div className="space-y-3">
              <Button asChild className="h-14 w-full bg-red-600 text-base hover:bg-red-700">
                <a href={`tel:${SUPPORT_PHONE}`}><Phone className="mr-2 h-5 w-5" aria-hidden="true" />Call ResQNow</a>
              </Button>
              <Button asChild variant="outline" className="h-14 w-full border-red-600 text-base text-red-700 dark:text-red-300">
                <a href="tel:112"><Phone className="mr-2 h-5 w-5" aria-hidden="true" />Someone is hurt: call 112</a>
              </Button>
            </div>

            <div className="rounded-lg border border-border p-4">
              <h2 className="mb-3 flex items-center gap-2 font-semibold">
                <MapPin className="h-5 w-5 text-red-600" aria-hidden="true" />
                Your location
              </h2>
              {isLoadingLocation ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <LoadingLine inline />
                  Finding your location…
                </div>
              ) : locationError ? (
                <>
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>{locationError}</AlertDescription>
                  </Alert>
                  <Button onClick={detectLocation} variant="outline" size="sm" className="mt-3">Try again</Button>
                </>
              ) : (
                <p className="text-sm">{currentLocation}</p>
              )}
            </div>

            <div>
              <p className="mb-3 text-sm text-muted-foreground">
                Or book a technician in the app. Answer a few questions and press Send; then we look for the nearest technician.
              </p>
              <Button
                onClick={() => navigate("/request-service/emergency", { state: { location: currentLocation, isEmergency: true } })}
                variant="secondary"
                className="w-full"
              >
                Book a technician
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Button>
              <p className="mt-2 text-center text-xs text-muted-foreground">Standard service charges apply (₹).</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Emergency;
