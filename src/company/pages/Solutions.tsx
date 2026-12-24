import { Fragment } from "react";
import { Link } from "react-router-dom";

import "../styles/solutions.css";
import { BrandAsk, JobRecord } from "../BrandScreens";
import { line, street } from "../data/shapes";
import { ic, osm, phone, picture, rise, scr } from "../kit";
import { solutions } from "../motion/solutions";
import { BRAND_COLOURS } from "../data/brands";
import { useStage, type Ui } from "../motion/stage";
import { GetTheApp, Page } from "../Page";
import { to } from "../paths";

const [FW, FH] = [1320, 1120];
/* The five trucks' ways through the city. One starts later, so they are never in step. */
const WAYS = street.fleet.map((way, i) => (i === 2 ? way.slice(Math.round(way.length * .22)) : way).map(([x, y]) => [x, +(y + 210).toFixed(1)] as [number, number]));
const BLUE = BRAND_COLOURS[1][0];

/* The example fleet: driver, truck, what is happening, where it is heading, the job, how far along, minutes for the whole way. */
const FLEET: Array<[driver: string, truck: string, now: string, to: string, job: string, step: number, minutes: number]> = [
  ["Murugan", "TN 37 TR 1002", "Going to the customer", "the customer", "Maruti Swift that won’t start", 1, 14],
  ["Selvam", "TN 37 TR 1001", "Vehicle loaded", "Sri Ranga Motors", "Honda City after a small accident", 2, 16],
  ["Rafiq", "TN 37 TR 1003", "Going to the customer", "the customer", "Royal Enfield Classic with a locked wheel", 1, 9],
  ["Kumar", "TN 37 TR 1004", "Going to the customer", "the customer", "Tata Ace with a broken clutch", 1, 12],
  ["Joseph", "TN 37 TR 1005", "Vehicle loaded", "the garage", "Hyundai i20 with a flat battery", 2, 11],
];
const truck = (w: number) => <img src={picture("i-towing.webp")} alt="" width={w} />;
const progress = (n: number) => (
  <span className="sgm">{[0, 1, 2, 3].map((k, i) => <u key={i} className={k < n ? "f" : k === n ? "h" : ""}>{k === n ? <s data-fs /> : null}</u>)}</span>
);

const fleet = (ui: Ui) => (
  <div className="fvp">
    <div className="fm" data-fleet style={{ aspectRatio: `${FW}/${FH}` }}>
      <img src={picture("fleet-tall.webp")} alt="Streets of Coimbatore with five fleet trucks on their jobs" />
      <svg viewBox={`0 0 ${FW} ${FH}`} preserveAspectRatio="none">
        {WAYS.map((r, i) => (
          <Fragment key={i}>
            <path className="f0" data-fg={i} d={line(r)} />
            <path className="f1" data-fr={i} d={line(r)} />
          </Fragment>
        ))}
      </svg>
      {WAYS.map((r, i) => <span key={i} className="fyou kk" data-fg={i} style={{ left: `${(r[r.length - 1][0] / FW * 100).toFixed(2)}%`, top: `${(r[r.length - 1][1] / FH * 100).toFixed(2)}%` }} />)}
      {FLEET.map((d, i) => (
        <span key={i} className="fmv" data-fv={i}>
          <span className="kk">
            <b>{d[0]}</b>
            <i>{truck(44)}</i>
          </span>
        </span>
      ))}
    </div>
    <div className="fgl" data-fcard>
      <div className="stk">
        <div className={ui.on("d", 0)}>
            <b>Five trucks out</b>
            <span>Pick one to follow it</span>
        </div>
        {FLEET.map((d, i) => (
          <div key={i} className={ui.on("d", i + 1)}>
            <b>{d[0]}, <em data-ft={i}>{d[6]} min</em> from {d[3]}</b>
            <span>{d[4]}</span>
          </div>
        ))}
      </div>
      <button type="button" className={`btn o s ${ui.on("d", 0)}`} onClick={ui.set("d", 0)} aria-pressed={ui.is("d", 0)}>Show all</button>
    </div>
    {osm}
  </div>
);

const list = (ui: Ui) => (
  <div className="fls" role="group" aria-label="Your drivers">
    {FLEET.map((d, i) => (
      <button key={i} type="button" className={ui.on("d", i + 1)} aria-pressed={ui.is("d", i + 1)} onClick={ui.set("d", i + 1)}>
        <i>{truck(62)}</i>
        <span className="nm">
          <b>{d[0]}</b>
          <small>{d[2]}</small>
        </span>
        <em data-ft={i}>{d[6]} min</em>
        {progress(d[5])}
      </button>
    ))}
  </div>
);

const STEPS = [
  [
    "A job comes in",
    "The vehicle, the problem and the exact spot, on one card.",
    <div className="jc">
      <img src={picture("i-towing.webp")} alt="" />
      <b>Towing</b>
      <span>Maruti Swift, won’t start</span>
      <span>Avinashi Road, Peelamedu</span>
    </div>,
  ],
  [
    "Choose who goes",
    "Tap a driver, tap a truck. Nobody has to phone around.",
    <div className="ch3">
      <span>Murugan</span>
      <span className="on">Selvam</span>
      <span>Rafiq</span>
      <i />
      <span className="on">TN 37 TR 1001</span>
      <span>TN 37 TR 1005</span>
    </div>,
  ],
  [
    "Send one link",
    "It goes to the driver’s phone like any other message.",
    <div className="msg2">
      <p>Selvam, a towing job for you.<br /><b>www.resqnow.org/d/m7k2</b></p>
      <small>6:04 pm</small>
    </div>,
  ],
  [
    "The driver just drives",
    "No account and no password, in Tamil, Hindi or English.",
    <div className="dph">{phone(230, scr("driverta", "The driver’s job page in Tamil"))}</div>,
  ],
];

export default function Solutions() {
  const ui = useStage(solutions);
  return (
    <Page name="solutions" ui={ui} title="ResQNow solutions" sky>
      <section className="so1">
        <div className="w">
          <div className="top">
            <h1 className="h1" data-line>{rise("Help that fits every kind of road user")}</h1>
            <p className="lead" data-in="2">The same live platform, whether you ride one scooter or look after a yard full of trucks.</p>
          </div>
          <nav className="anc" aria-label="Who we help">
            {[["#drivers", "Drivers", "v-bike"], ["#fleets", "Fleets", "v-truck"], ["#brands", "Vehicle brands", "v-ev"], ["#insurance", "Insurance", "v-car"]].map((a, i) => (
              <Link key={i} to={a[0]} data-in={i}>
                <b className="h3">{a[1]}</b>
                <img src={picture(`${a[2]}.webp`)} alt="" />
              </Link>
            ))}
          </nav>
        </div>
      </section>
      <div style={{ height: 72 }} />
      <section className="full" id="drivers">
        <div className="pn dvx">
          <div>
            <h2 className="h2" data-line>{rise("Drivers get help in the words they already use")}</h2>
            <p className="lead" style={{ marginTop: 22 }} data-in="1">Save your vehicle once. When something goes wrong, say it or tap it, and watch help arrive.</p>
            <ul className="pts">
              <li>Tamil, English or Tanglish, spoken or tapped</li>
              <li>Technicians with real names and ratings</li>
              <li>Your price appears before the work starts</li>
            </ul>
          </div>
          <div className="rt" data-in="1">
            {phone(318, scr("talk2", "Asking Thozhan for help"), { st: { left: 0, top: 132 } })}{phone(318, scr("gethelp", "Choosing what is wrong"), { st: { right: 36, top: 56 } })}
          </div>
        </div>
      </section>
      <div style={{ height: 20 }} />
      <section className="full" id="fleets">
        <div className="pn flt" data-fbox>
          <div className="top">
            <h2 className="h2" data-line>{rise("Fleets see every truck, and every job, at once")}</h2>
            <p className="lead" data-in="1">Who is free, who is on the way and how many minutes are left. Tap a driver to follow them, just as the customer does.</p>
          </div>
          <div className="fb">{list(ui)}{fleet(ui)}</div>
        </div>
        <ol className="f4" id="driver-links">
          {STEPS.map((s, i) => (
            <li key={i} data-in={i}>
              <b className="h3">{s[0]}</b>
              <p className="p">{s[1]}</p>
              <div className="vz">{s[2]}</div>
            </li>
          ))}
        </ol>
      </section>
      <div style={{ height: 20 }} />
      <section className="full">
        <div className="pr2">
          <Link to={`${to.connect}#brands`} id="brands">
            <h2 className="h2">Vehicle brands</h2>
            <p className="p">Roadside help in your own name, inside your own app, from the first call to the service centre.</p>
            <span className="go">How it works for brands{ic("go")}</span>
            {phone(300, <BrandAsk color={BLUE} />, { c: "#fff" })}
          </Link>
          <Link to={`${to.connect}#insurance`} id="insurance">
            <h2 className="h2">Insurance</h2>
            <p className="p">Help that follows the cover you sold, with one clear record of every job it paid for.</p>
            <span className="go">How it works for insurers{ic("go")}</span>
            <JobRecord />
          </Link>
        </div>
      </section>
      <div style={{ height: 120 }} />
      <GetTheApp title="Let’s keep more vehicles moving" text="Tell us what you drive, run, build or cover, and see ResQNow at work on it." />
    </Page>
  );
}
