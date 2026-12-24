import { useLocation, useNavigate } from "react-router-dom";

import AddVehicleFlow from "@/components/garage/AddVehicleFlow";
import { useMyGarage } from "@/hooks/use-my-garage";
import { STATUS_LABELS, formatPlate, normalizeStatus, shortMake, vehicleTypeOf, type Vehicle, type VehicleStatus } from "@/lib/garage";
import { helpHistory, kindOf } from "@/lib/garageShow";
import type { MyRequest } from "@/lib/myRequests";
import { Dialog } from "./Dialog";
import { ic, picture } from "../kit";
import { to } from "../paths";

const nameOf = (vehicle: Vehicle) => `${shortMake(vehicle.make)} ${vehicle.model}`;
const pictureOf = (vehicle: Vehicle) => <img src={picture(vehicleTypeOf(vehicle.type) === "bike" ? "v-bike.webp" : "v-car.webp")} alt="" />;

/** "Small SUV, helped 3 times, last for Battery on 19 Sep". */
function about(vehicle: Vehicle, requests: MyRequest[] | undefined) {
  const { label, noLongerSold } = kindOf(vehicle);
  const status = normalizeStatus(vehicle.status);
  const history = requests ? helpHistory(vehicle, requests) : null;
  const first = [label, noLongerSold ? "no longer sold" : "", status === "ready" ? "" : STATUS_LABELS[status].toLowerCase()].filter(Boolean).join(", ");
  const second = !history?.times ? "" : `Helped ${history.times === 1 ? "once" : `${history.times} times`}. Last: ${history.last?.replace(" · ", ", ")}`;
  return { first, second };
}

/** The customer's vehicles, so that a request fills itself in. */
export function Garage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const startAdding = /\/add\/?$/.test(pathname);
  const { vehiclesQuery, vehicles, requestsQuery, adding, startAdd, closeAdd, add, remove, status, toast, setSheetId, sheetVehicle, removeTarget, setRemoveTarget, getHelp } = useMyGarage({
    startAdding,
    onAddClosed: () => { if (startAdding) navigate(to.garage, { replace: true }); },
  });

  if (adding) {
    return (
      <div className="bx2 adv rqg">
        <AddVehicleFlow onCancel={closeAdd} onSave={(input) => add.mutate(input)} saving={add.isPending} error={add.isError ? "The vehicle wasn’t saved." : null} />
      </div>
    );
  }
  return (
    <>
      <h1 className="h2">My garage</h1>
      {vehiclesQuery.isPending ? <div className="bx2 wt3" role="status" aria-label="Loading your vehicles" /> : null}
      {vehiclesQuery.isError ? (
        <div className="bx2 emp" role="alert"><h2 className="h3">Your vehicles did not load</h2><p className="p">Check your connection and try again.</p><button type="button" className="btn" onClick={() => void vehiclesQuery.refetch()}>Try again</button></div>
      ) : null}
      {vehiclesQuery.data ? (
        <div className="gr3">
          {vehicles.map((vehicle) => {
            const { first, second } = about(vehicle, requestsQuery.data);
            return (
              <article key={vehicle.id} className="bx2 vcd" aria-label={nameOf(vehicle)}>
                {pictureOf(vehicle)}
                <h2 className="h3">{nameOf(vehicle)}</h2>
                <span className="p">{vehicle.license_plate ? formatPlate(vehicle.license_plate) : "No number plate added"}</span>
                <span className="p">{first}</span>
                {second ? <span className="p">{second}</span> : null}
                <div className="rw3">
                  <button type="button" className="lnk" aria-label={`Change ${nameOf(vehicle)}`} onClick={() => setSheetId(vehicle.id)}>Change</button>
                  <button type="button" className="go" aria-label={`Get help for ${nameOf(vehicle)}`} onClick={() => getHelp(vehicle)}>Get help{ic("go")}</button>
                </div>
              </article>
            );
          })}
          <div className="bx2 vcd add">
            <h2 className="h3">{vehicles.length ? "Another vehicle?" : "Save your first vehicle"}</h2>
            <p className="p">Save it once, and every request fills itself in.</p>
            <button type="button" className="btn o" onClick={startAdd}>Add a vehicle</button>
          </div>
        </div>
      ) : null}
      {toast ? <p className="sm sv" role="status">{toast}</p> : null}

      <Dialog open={Boolean(sheetVehicle)} onClose={() => setSheetId(null)} title={sheetVehicle ? nameOf(sheetVehicle) : ""} text={sheetVehicle?.license_plate ? formatPlate(sheetVehicle.license_plate) : undefined}>
        {sheetVehicle ? (
          <>
            <fieldset>
              <legend className="lg2">How is it now?</legend>
              <div className="pills">
                {(Object.keys(STATUS_LABELS) as VehicleStatus[]).map((value) => {
                  const on = normalizeStatus(sheetVehicle.status) === value;
                  return <button key={value} type="button" className={on ? "on" : undefined} aria-pressed={on} onClick={() => { if (!on) status.mutate({ vehicle: sheetVehicle, value }); }}>{STATUS_LABELS[value]}</button>;
                })}
              </div>
            </fieldset>
            <div className="acts">
              <button type="button" className="btn" onClick={() => getHelp(sheetVehicle)}>Get help for it</button>
              <button type="button" className="btn o" onClick={() => { setRemoveTarget(sheetVehicle); setSheetId(null); }}>Remove from garage</button>
            </div>
          </>
        ) : null}
      </Dialog>
      <Dialog open={Boolean(removeTarget)} onClose={() => setRemoveTarget(null)} title={removeTarget ? `Remove ${nameOf(removeTarget)}?` : ""} text="It will not show up when you ask for help. You can add it again any time.">
        <div className="acts">
          <button type="button" className="btn" disabled={remove.isPending} onClick={() => { if (removeTarget) remove.mutate(removeTarget); }}>{remove.isPending ? "Removing…" : "Remove"}</button>
          <button type="button" className="btn o" onClick={() => setRemoveTarget(null)}>Keep it</button>
        </div>
      </Dialog>
    </>
  );
}
