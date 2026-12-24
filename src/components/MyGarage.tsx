import { useState } from "react";

import MaterialSymbol from "@/components/home/MaterialSymbol";
import AddVehicleFlow from "@/components/garage/AddVehicleFlow";
import { EmptyGarage, RemoveDialog, VehicleBay, VehicleChips, VehicleSheet } from "@/components/garage/GarageParts";
import { useMyGarage } from "@/hooks/use-my-garage";
import { garageCountLine, helpHistory } from "@/lib/garageShow";
import type { Vehicle } from "@/lib/garage";
import { cn } from "@/lib/utils";

export type { Vehicle } from "@/lib/garage";

type Props = {
  /** Open the add-vehicle steps straight away (the /my-garage/add link). */
  startAdding?: boolean;
  /** Called when the add steps close, so the page can drop /add from the address. */
  onAddClosed?: () => void;
  /** Shows a back button in the header. */
  onBack?: () => void;
  /** Inside Settings on larger screens: no full-page background or bottom-menu spacing. */
  embedded?: boolean;
};

export default function MyGarage({ startAdding = false, onAddClosed, onBack, embedded = false }: Props) {
  const { vehiclesQuery, vehicles, requestsQuery, adding, startAdd, closeAdd, add, remove, status, toast, setSheetId, sheetVehicle, removeTarget, setRemoveTarget, getHelp } = useMyGarage({
    startAdding,
    onAddClosed,
    // The new vehicle is the newest, so it is the one on show.
    onAdded: () => setShown({ id: null, previousId: null }),
  });

  // The vehicle on show in the bay, and the one that was there before it (seen driving off).
  const [shown, setShown] = useState<{ id: number | null; previousId: number | null }>({ id: null, previousId: null });
  const onShow = vehicles.find((v) => v.id === shown.id) ?? vehicles[0] ?? null;
  const leaving = vehicles.find((v) => v.id === shown.previousId) ?? null;
  const show = (vehicle: Vehicle) => {
    if (onShow && vehicle.id !== onShow.id) setShown({ id: vehicle.id, previousId: onShow.id });
  };
  const step = (by: 1 | -1) => {
    const next = onShow ? vehicles[vehicles.findIndex((v) => v.id === onShow.id) + by] : undefined;
    if (next) show(next);
  };

  let body;
  if (adding) {
    body = <AddVehicleFlow onCancel={closeAdd} onSave={(input) => add.mutate(input)} saving={add.isPending} error={add.isError ? "The vehicle wasn’t saved." : null} />;
  } else if (vehiclesQuery.isPending) {
    body = (
      <div className="rqg-loading" role="status" aria-label="Loading your vehicles">
        <span className="rqg-skel" style={{ height: 32, width: "55%" }} />
        <span className="rqg-skel" style={{ height: 318, borderRadius: 24 }} />
        <span className="rqg-skel" style={{ height: 80, borderRadius: 20 }} />
      </div>
    );
  } else if (vehiclesQuery.isError) {
    body = (
      <div className="rqg-message" role="alert">
        <span className="rqg-message-ic"><MaterialSymbol name="error" /></span>
        <h2>Your vehicles didn’t load</h2>
        <p>Check your connection and try again.</p>
        <button type="button" className="rqg-btn rq-press" onClick={() => void vehiclesQuery.refetch()}><MaterialSymbol name="refresh" />Try again</button>
      </div>
    );
  } else if (!vehicles.length) {
    body = <EmptyGarage onAdd={startAdd} />;
  } else if (onShow) {
    body = (
      <>
        <div className="rqg-head">
          <h1 className="rqg-h1">My garage</h1>
          <p className="rqg-sub">{garageCountLine(vehicles)}</p>
        </div>
        <VehicleBay
          vehicle={onShow}
          previous={leaving}
          position={vehicles.findIndex((v) => v.id === onShow.id) + 1}
          total={vehicles.length}
          history={requestsQuery.data ? helpHistory(onShow, requestsQuery.data) : null}
          onHelp={() => getHelp(onShow)}
          onMore={() => setSheetId(onShow.id)}
          onSwipe={step}
        />
        {vehicles.length > 1 ? <VehicleChips vehicles={vehicles} shownId={onShow.id} onShow={show} /> : null}
      </>
    );
  }

  return (
    <div className={cn("rqg", embedded && "rqg--embedded")}>
      {adding ? null : (
        <div className="rqg-top">
          {onBack ? (
            <button type="button" className="rqg-icon-btn rq-press" aria-label="Go back" onClick={onBack}><MaterialSymbol name="arrow_back" /></button>
          ) : <span />}
          {vehiclesQuery.data?.length ? (
            <button type="button" className="rqg-add-btn rq-press" onClick={startAdd}><MaterialSymbol name="add" />Add vehicle</button>
          ) : null}
        </div>
      )}
      {body}
      {toast ? <p className="rqg-toast" role="status"><MaterialSymbol name="check_circle" />{toast}</p> : null}
      <VehicleSheet
        vehicle={sheetVehicle}
        onClose={() => setSheetId(null)}
        onHelp={getHelp}
        onStatus={(vehicle, value) => status.mutate({ vehicle, value })}
        onRemove={(vehicle) => { setSheetId(null); setRemoveTarget(vehicle); }}
      />
      <RemoveDialog
        vehicle={removeTarget}
        busy={remove.isPending}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={(vehicle) => remove.mutate(vehicle)}
      />
    </div>
  );
}
