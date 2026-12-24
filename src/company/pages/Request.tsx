import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import "../styles/request.css";
import RequestForm, { type RequestFormView } from "@/components/request-form/RequestForm";
import { serviceSpecFor } from "@/config/requestQuestions";
import { getUserToken } from "@/lib/api";
import { SERVICES, serviceOf, type ServiceId } from "@/lib/services";
import { picture, rise } from "../kit";
import { useStage } from "../motion/stage";
import { Page } from "../Page";
import { requestPath, to } from "../paths";
import { usePrices, VEHICLES, type VehicleId } from "../site";

const HEADINGS = ["What happened?", "Where are you?", "Check and send"];

/**
 * Asking for help on a computer. The problem and the vehicle are picked here, side by side with a summary; the questions,
 * the place and the sending are the app's own request form, laid out for a wide screen.
 */
export default function Request({ family }: { family?: VehicleId }) {
  const { serviceId = "" } = useParams();
  // Another problem or another vehicle is another form.
  return family ? <RequestForm key={`${serviceId}/${family}`} family={family} view={(form) => <Layout service={serviceId} vehicle={family} form={form} />} /> : <Start service={serviceId} />;
}

/** Before both are picked there are no questions to ask yet. */
function Start({ service }: { service: string }) {
  const [vehicle, setVehicle] = useState<VehicleId>();
  return <Layout service={service} vehicle={vehicle} pickVehicle={setVehicle} />;
}

function Layout({ service, vehicle, form, pickVehicle }: { service: string; vehicle?: VehicleId; form?: RequestFormView; pickVehicle?: (vehicle: VehicleId) => void }) {
  const ui = useStage();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const known = serviceOf(service);
  const isEmergency = serviceSpecFor(service).key === "sos";
  const step = form?.step ?? 1;
  const signedIn = !!getUserToken();
  const name = service ? known?.name ?? serviceSpecFor(service).title : "";

  const address = (nextService: string, nextVehicle: VehicleId) => {
    const technician = params.get("techId");
    return `${requestPath(nextService)}/${nextVehicle}${technician ? `?techId=${encodeURIComponent(technician)}` : ""}`;
  };
  /** Both picked: a signed-in customer gets the questions at once, anyone else logs in first and comes back to them. */
  const pick = (nextService: string, nextVehicle?: VehicleId) => {
    if (nextService && nextVehicle && signedIn) navigate(address(nextService, nextVehicle), { state: { reset: true }, replace: true });
    else {
      if (nextVehicle) pickVehicle?.(nextVehicle);
      if (nextService !== service) navigate(`${requestPath(nextService)}${window.location.search}`, { replace: true });
    }
  };
  const logIn = () => {
    if (!service || !vehicle) return;
    sessionStorage.setItem("returnUrl", address(service, vehicle));
    navigate(to.login);
  };

  return (
    <Page name="request" ui={ui} title="Ask for help, ResQNow" sky>
      <section className="rq" data-testid="request-page">
        <div className="w">
          <div className="hh2">
            <h1 className="h1" data-line>{rise(isEmergency && step === 1 ? "Get help now" : HEADINGS[step - 1])}</h1>
            <p className="lead">{isEmergency ? "If anyone is hurt, call 112 or 108 first. Then send for us." : "If anyone is hurt, call 112 first. For everything else, tap your answers."}</p>
          </div>
          <div className="g">
            <div className="bk">
              {form ? (
                <ol className="stp3" aria-label={`Step ${step} of 3`}>
                  {form.stepNames.map((text, i) => <li key={text} className={i + 1 < step ? "f" : i + 1 === step ? "h" : ""} aria-current={i + 1 === step ? "step" : undefined}>{text}</li>)}
                </ol>
              ) : null}
              {step === 1 ? (
                <>
                  {isEmergency ? null : (
                    <fieldset>
                      <legend className="h3">The problem</legend>
                      <div className="s8">
                        {SERVICES.map((each) => (
                          <button key={each.id} type="button" className={known?.id === each.id ? "on" : undefined} aria-pressed={known?.id === each.id} onClick={() => pick(each.id, vehicle)}>
                            <img src={picture(`i-${each.id}.webp`)} alt="" />{each.name}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  )}
                  <fieldset>
                    <legend className="h3">Your vehicle</legend>
                    <div className="v5">
                      {VEHICLES.map((each) => (
                        <button key={each.id} type="button" className={vehicle === each.id ? "on" : undefined} aria-pressed={vehicle === each.id} onClick={() => pick(service, each.id)}>
                          <img src={picture(each.picture)} alt="" />{each.name}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </>
              ) : null}
              {form ? <div className="rqf frm9">{form.body}</div> : null}
              {isEmergency && step === 1 ? <p className="p">Not an emergency? <Link className="lnk" to={to.ask}>Pick what happened</Link></p> : null}
            </div>
            <aside className="smy" aria-label="Your request">
              <Summary service={known?.id} name={name} vehicle={vehicle} isEmergency={isEmergency} form={form} />
              {form ? (
                <>
                  {step < 3 ? (
                    <button type="button" className="btn" data-testid="request-next" aria-disabled={form.nextOff} disabled={form.busy} onClick={form.next}>{form.nextLabel}</button>
                  ) : (
                    <button type="button" className="btn" data-testid="request-send" disabled={form.busy} onClick={form.send}>{form.busy ? "Sending…" : isEmergency || form.urgent ? "Send for help now" : "Send request"}</button>
                  )}
                  {step > 1 ? <button type="button" className="lnk bck" onClick={form.back}>Back</button> : null}
                  <p className="sm" data-testid="request-note">{form.note}</p>
                </>
              ) : (
                <>
                  <button type="button" className="btn" data-testid="request-next" disabled={!service || !vehicle} onClick={logIn}>{!service ? "Pick the problem" : !vehicle ? "Pick your vehicle" : "Log in to continue"}</button>
                  <p className="sm">Your own price appears before the work starts. You pay after it is done.</p>
                </>
              )}
            </aside>
          </div>
        </div>
      </section>
    </Page>
  );
}

type Line = { label: string; value: string; change?: () => void };
function Summary({ service, name, vehicle, isEmergency, form }: { service?: ServiceId; name: string; vehicle?: VehicleId; isEmergency: boolean; form?: RequestFormView }) {
  const prices = usePrices(vehicle ?? "car");
  const kind = VEHICLES.find((each) => each.id === vehicle)?.name;
  const from = service && vehicle ? prices.amount(service) : "";
  const at = (step: number) => (form && form.step > step ? () => form.goToStep(step) : undefined);
  const lines: Line[] = form ? [
    { label: "Vehicle", value: form.vehicle, change: at(isEmergency ? 3 : 1) },
    ...form.answers.map((each) => ({ label: each.question, value: each.answer, change: undefined })),
    ...(form.pickup ? [{ label: form.drop === null ? "Place" : "Pick up", value: form.pickup, change: at(2) }] : []),
    ...(form.drop ? [{ label: "Take it to", value: form.drop, change: at(2) }] : []),
  ] : [];
  const price: ReactNode = form ? <div><span className="sm">{form.priceLabel}</span><p className="frm">{form.priceValue}</p></div>
    : from ? <div><span className="sm">Starts from</span><p className="frm">{from}</p></div> : null;
  return (
    <>
      <div className="pc2">
        {service ? <img src={picture(`i-${service}.webp`)} alt="" /> : null}
        <div>
          <h2>{name || "Your request"}</h2>
          <span className="p">{form ? `${kind} · Step ${form.step} of 3` : kind ?? (name ? "Now pick your vehicle" : "Pick what happened")}</span>
          {form?.urgent ? <b className="urg">Urgent</b> : null}
        </div>
      </div>
      {lines.length ? (
        <dl>{lines.map(({ label, value, change }) => <div key={label}><dt>{label}</dt><dd>{value}{change ? <button type="button" className="lnk" aria-label={`Change ${label.toLowerCase()}`} onClick={change}>Change</button> : null}</dd></div>)}</dl>
      ) : null}
      {price}
    </>
  );
}
