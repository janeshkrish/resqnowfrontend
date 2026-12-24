import { Link } from "react-router-dom";

import "../styles/services.css";
import type { ServiceId } from "@/lib/services";
import { SERVICE_CARDS } from "../content";
import { ic, phone, picture, ride, rise, scr } from "../kit";
import { useStage } from "../motion/stage";
import { GetTheApp, Page } from "../Page";
import { requestPath, to } from "../paths";
import { usePrices, VEHICLES } from "../site";

/** What the request form really asks for each problem, in short. */
const QUESTIONS: Record<ServiceId, string[]> = {
  towing: ["Is anyone hurt?", "A breakdown, an accident, or it won’t start?", "Does it still roll?"],
  "flat-tire": ["Tube or tubeless?", "Which tyre is flat?", "Do you have a stepney?"],
  battery: ["What happens when you start it?", "A jump start, or a new battery?"],
  mechanical: ["What do you notice?", "Can you still drive it slowly?", "Fix it here, or take it to a garage?"],
  fuel: ["Petrol, diesel or CNG?", "How much should we bring?"],
  lockout: ["Is anyone stuck inside?", "Where is your key?"],
  winching: ["A ditch, mud, water or a slope?", "Is it standing on its wheels?", "How far is it from the road?"],
  "ev-charging": ["How much charge is left?", "Which socket does it have?", "Charge it here, or tow it to a charger?"],
};
const WIDTH = { bike: 210, car: 330, commercial: 350, ev: 330 };
const CAR = 1;
export default function Services() {
  const ui = useStage(undefined, { a: CAR });
  const prices = usePrices(VEHICLES[ui.state.a].id);
  return (
    <Page name="services" ui={ui} title="ResQNow services">
      <section className="shp full">
        <div className="pn">
          <img src={picture("banner.webp")} alt="A ResQNow tow truck carrying a car, with a tyre, battery, fuel can and winch hook in front" />
          <div className="tx">
            <h1 className="h1" data-line>{rise("Whatever stopped you, we start there")}</h1>
            <p className="lead" data-in="2">Eight kinds of help, for two-wheelers, cars, commercial vehicles and EVs.</p>
            <Link className="btn" to={to.ask} data-in="3">Get help now</Link>
          </div>
        </div>
      </section>
      <section className="sec">
        <div className="w">
          <div className="top">
            <h2 className="h2" data-line>{rise("Only the questions that matter")}</h2>
            <p className="lead" data-in="1">Every problem has its own short list, so the right person comes with the right tools.</p>
          </div>
          <div className="vs" role="group" aria-label="Your vehicle">
            {VEHICLES.map((vehicle, i) => (
              <button key={vehicle.id} type="button" className={ui.on("a", i)} aria-pressed={ui.is("a", i)} onClick={ui.set("a", i)}>
                <b className="h3">{vehicle.name}</b>
                <img src={picture(vehicle.picture)} alt="" width={WIDTH[vehicle.id]} />
              </button>
            ))}
          </div>
          <ul className="tb2">
            {SERVICE_CARDS.map((service) => (
              <li key={service.id} className={prices.missing(service.id) ? "na" : undefined} data-testid={`price-${service.id}`}>
                <img src={picture(`i-${service.id}.webp`)} alt="" />
                <div>
                  <b className="n">{service.name}</b>
                  <span className="p">{service.text}</span>
                </div>
                <div className="as">{QUESTIONS[service.id].map((question) => <span key={question}>{question}</span>)}</div>
                <div className="pr"><small>{prices.amount(service.id) ? "From" : ""}</small>{prices.amount(service.id) || prices.line(service.id)}<Link to={requestPath(service.id)} aria-label={`Request ${service.name.toLowerCase()}`}>Request{ic("go")}</Link></div>
              </li>
            ))}
          </ul>
          <p className="sm" style={{ marginTop: 22 }}>The lowest prices our technicians offer today, fees included. Your own price appears before the work starts.</p>
        </div>
      </section>
      <section className="full aft">
        <div className="pn" data-rides>
          <h2 className="h2" data-line>{rise("What happens after you ask")}</h2>
          <ol>
            {[
              ["Check", "Read it once, slide to send", scr("form3a", "Your request, read back")],
              ["Follow", "See who is coming and when", ride()],
              ["Pay", "Every line of the bill first", scr("bill", "The bill")],
              ["Rate", "Your word helps the next driver", scr("done5", "Rate your technician")],
            ].map((a, i) => (
              <li key={i} data-in={i}>
                <b className="h3">{a[0]}</b>
                <p className="p">{a[1]}</p>
                {phone(262, a[2])}
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="sec">
        <div className="w emg">
          <div>
            <h2 className="h2" style={{ marginBottom: 16 }}>If anyone is hurt, call 112 first</h2>
            <p className="lead">For everything else on the road, ask here. It takes about a minute.</p>
          </div>
          <Link className="btn" to={to.ask}>Get help now</Link>
        </div>
      </section>
      <GetTheApp />

    </Page>
  );
}
