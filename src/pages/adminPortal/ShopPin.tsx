import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { apiFetch } from "@/lib/api";
import { PlatformMapSurface as MapSurface } from "@/lib/mapProvider/PlatformMapSurface";
import { isBusiness, placeDetail, useShopSearch } from "@/lib/mapProvider/useShopSearch";
import type { RecordId } from "@/lib/recordId";
import { updateTechnicianProfile } from "./api/portalApi";
import { Btn, Dialog, Icon, Note } from "./ui";

export type ShopLocation = { latitude: number | null; longitude: number | null; address: string; locality: string; city: string; district: string; state: string; pincode: string };

/** Where the shop is: search it by its name or address, or tap the map. Used when a technician is added, edited or approved. */
export function ShopPinPicker({ loc, onChange, missing, onShop }: { loc: ShopLocation; onChange: (next: ShopLocation) => void; missing?: boolean; onShop?: (name: string) => void }) {
  const [query, setQuery] = useState("");
  // Shops by name ("MS Towing") or by address, nearest to the pin (or Coimbatore) first.
  const shopSearch = useShopSearch(query, loc.latitude != null && loc.longitude != null ? { lat: loc.latitude, lng: loc.longitude } : null);
  const results = shopSearch.results;
  const [mapDown, setMapDown] = useState(false);
  const pin = async (lat: number, lng: number, label?: string) => {
    const point = { latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) };
    onChange({ ...loc, ...point });
    setQuery("");
    try {
      const response = await apiFetch(`/api/public/reverse-geocode?lat=${point.latitude}&lng=${point.longitude}`);
      const data = await response.json();
      const addr = (data?.address || {}) as Record<string, string>;
      onChange({
        ...loc, ...point,
        locality: addr.suburb || addr.neighbourhood || addr.village || loc.locality,
        city: addr.city || addr.town || addr.municipality || loc.city,
        district: addr.county || addr.district || addr.state_district || loc.district,
        state: addr.state || loc.state,
        pincode: addr.postcode || loc.pincode,
        address: loc.address || label || data?.display_name || "",
      });
    } catch {
      onChange({ ...loc, ...point, address: loc.address || label || "" });
    }
  };
  const markers = useMemo(() => (loc.latitude != null && loc.longitude != null ? [{ id: "shop", position: { lat: loc.latitude, lng: loc.longitude }, html: '<span class="cm-pin is-hot"><span class="rq-symbol" aria-hidden="true">storefront</span></span>', visual: { kind: 'shop' as const, accessibleLabel: 'Shop location' }, width: 30, height: 30 }] : []), [loc.latitude, loc.longitude]);
  const camera = useMemo(() => ({ mode: "fit" as const, points: loc.latitude != null && loc.longitude != null ? [{ lat: loc.latitude, lng: loc.longitude }] : [{ lat: 11.0168, lng: 76.9558 }], padding: { top: 40, right: 40, bottom: 40, left: 40 }, maxZoom: 15, revision: (loc.latitude || 0) + (loc.longitude || 0) }), [loc.latitude, loc.longitude]);
  return (
    <>
      <div className="ad-field">
        <label htmlFor="t-where">Find the shop</label>
        <input id="t-where" className="ad-in" type="search" autoComplete="off" value={query} placeholder="Shop name or address, for example MS Towing" onChange={(event) => setQuery(event.target.value)} />
        {shopSearch.searching ? <small className="ap-faint">Searching…</small> : null}
        {results.length ? (
          <div className="ad-results" role="listbox" aria-label="Places found">
            {results.map((result) => (
              <button key={result.id} type="button" role="option" aria-selected={false} onClick={() => {
                setQuery("");
                if (isBusiness(result)) onShop?.(result.name);
                void pin(result.lat, result.lng, result.address);
              }}><Icon name={isBusiness(result) ? "storefront" : "location_on"} /><span><b>{result.name}</b><small>{placeDetail(result)}</small></span></button>
            ))}
          </div>
        ) : null}
        {results.length && shopSearch.source === "google" ? <small className="ap-faint" data-testid="google-credit">Powered by Google</small> : null}
        {!shopSearch.searching && shopSearch.done && !results.length ? (
          <small className="ap-faint">{shopSearch.failed ? "Search is not working just now. Tap the map to place the pin." : "Nothing found. Try the shop's area or town, or tap the map to place the pin."}</small>
        ) : null}
      </div>
      <div className="ad-map" style={{ height: 180 }}>
        {mapDown ? <div className="ap-state"><Icon name="map" /><span>The map could not load. Search for the place instead.</span></div> : (
          <MapSurface ariaLabel="The shop's location. Tap the map to move the pin." className="h-full w-full" markers={markers} polylines={[]} circles={[]} camera={camera}
            onMapClick={(position) => void pin(position.lat, position.lng)} onUnavailable={() => setMapDown(true)} fallbackDescription="The map could not load. Search for the shop's address instead." />
        )}
      </div>
      <div className="ad-found" data-testid="pin-found">
        <span><Icon name="pin_drop" />{loc.latitude != null && loc.longitude != null ? `${loc.latitude}, ${loc.longitude}` : "No pin yet"}</span>
        {loc.locality ? <><b>{loc.locality}</b><i>locality</i></> : null}
        {loc.district ? <><b>{loc.district}</b><i>district</i></> : null}
        {loc.pincode ? <><b>{loc.pincode}</b><i>pincode</i></> : null}
      </div>
      {missing ? <small className="ad-err" role="alert">Place the shop's pin: search for it, or tap the map.</small> : null}
    </>
  );
}

const NOWHERE: ShopLocation = { latitude: null, longitude: null, address: "", locality: "", city: "", district: "", state: "", pincode: "" };

/** Sets only the pin of someone who applied without one (T-55). Everything else in their application stays as it is. */
export function ShopPinDialog({ technician, onClose }: {
  technician: { id: RecordId; name: string; phone: string; address: string; locality: string; district: string; state: string };
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [loc, setLoc] = useState<ShopLocation>({ ...NOWHERE, address: technician.address, locality: technician.locality, district: technician.district, state: technician.state });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const placed = loc.latitude != null && loc.longitude != null;
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await updateTechnicianProfile(technician.id, {
        name: technician.name, phone: technician.phone, latitude: loc.latitude, longitude: loc.longitude,
        address: loc.address, locality: loc.locality, district: loc.district, state: loc.state,
      });
      toast.success(`${technician.name} is on the map now`);
      await queryClient.invalidateQueries({ queryKey: ["portal"] });
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the pin.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog label="Set the shop pin" title={`Where is ${technician.name}?`} sub={`Jobs go to the garages near the customer, so the shop needs a place on the map.${technician.address ? ` Their address: ${technician.address}` : ""}`} width={620} onClose={onClose} testId="shop-pin-dialog"
      footNote="Saved with your name" foot={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="dark" icon="check" disabled={!placed || busy} onClick={() => void save()}>{busy ? "Saving…" : "Save the pin"}</Btn></>}>
      <ShopPinPicker loc={loc} onChange={setLoc} />
      {error ? <Note tone="bad" icon="error">{error}</Note> : null}
    </Dialog>
  );
}
