import { Link } from "react-router-dom";

import "../styles/technicians.css";
import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";
import { formatRupees } from "@/lib/homeApi";
import { JoinForm } from "../JoinForm";
import { fx, go, phone, picture, rise, scr } from "../kit";
import { technicians } from "../motion/technicians";
import { useStage } from "../motion/stage";
import { GetTheApp, Page } from "../Page";
import { to } from "../paths";
import { usePrices, useSite } from "../site";

/* jobs that reach a technician: picture, name, where, how far, minutes */
const JOBS = [
  ["flat-tire", "Flat tyre", "Car, near Fun Republic Mall", "1.6 km", "8 min"],
  ["battery", "Battery", "Scooter, Gandhipuram", "2.3 km", "11 min"],
  ["towing", "Towing", "Car, Avinashi Road", "3.8 km", "16 min"],
  ["fuel", "Fuel", "Motorcycle, Singanallur", "4.1 km", "17 min"],
];
const TRADES: Array<[service: string, trade: string, jobs: string[]]> = [
  ["flat-tire", "Tyre shops", ["Punctures, tube or tubeless", "Spare wheel fitting", "Air at the roadside"]],
  ["battery", "Battery shops", ["Jump starts", "New batteries fitted", "Two-wheelers and cars"]],
  ["mechanical", "Mechanics", ["Vehicles that won’t start", "Brakes, clutch and chain", "Engine and wiring"]],
  ["towing", "Tow truck owners", ["Breakdown towing", "Accident recovery", "Two-wheelers to trucks"]],
  ["lockout", "Key makers", ["Keys locked inside", "Lost keys", "Broken keys"]],
  ["ev-charging", "EV technicians", ["A charge where the car stands", "Electric two-wheelers", "Electric cars"]],
];

/* one day, from six in the morning to ten at night */
const [DAY_START, DAY_END] = [6, 22];
const px = (hour: number) => +((hour - DAY_START) / (DAY_END - DAY_START) * 100).toFixed(3);
const ON_DUTY = [[8, 13], [16, 21]];
const DAY_JOBS = [[8.75, "battery", "Battery"], [10.4, "flat-tire", "Flat tyre"], [12.1, "fuel", "Fuel"], [17.2, "towing", "Towing"], [19.6, "lockout", "Keys"]];
const clock = (hour: number) => (hour % 12 || 12) + (hour < 12 ? " am" : " pm");
const DRIVERS = [["Selvam", "Link sent"], ["Rafiq", "On the way"], ["Kumar", "Job done"]];

const news = (now: number) => (
  <div className="nw" data-nw aria-label="Jobs arriving near you, as an example">
    {JOBS.map((j, i) => (
      <div key={i} className={`nj ${(i === now ? "on" : i === (now + 3) % 4 ? "ns" : "")}`}>
        <img src={picture(`i-${j[0]}.webp`)} alt="" />
        <div>
          <small>New job near you</small>
          <b>{j[1]}</b>
          <span>{j[2]}</span>
        </div>
        <em>
          {j[3]}
          <i>{j[4]}</i>
        </em>
      </div>
    ))}
  </div>
);

const slide = (
  <div className="slx" data-sl>
    <s data-slf />
    <span data-slt>Slide to take the job</span>
    <b data-slk><svg viewBox="0 0 24 24"><path d="M6 6l6 6-6 6M12.5 6l6 6-6 6" /></svg></b>
  </div>
);

const card = (earn: string) => (
  <div className="jcd">
    <div className="jch">
      <img src={picture("i-flat-tire.webp")} alt="" />
      <div>
        <b>Flat tyre</b>
        <span>Car, near Fun Republic Mall, Peelamedu</span>
      </div>
    </div>
    <div className="jcn">
      <div className="e">
        <small>You earn</small>
        <b data-testid="example-earning">{earn}</b>
      </div>
      <div>
        <small>Distance</small>
        <b>1.6 km</b>
      </div>
      <div>
        <small>Reach in</small>
        <b>8 min</b>
      </div>
    </div>
    {slide}
  </div>
);

const day = (
  <div className="dyx" data-day>
    <div className="dys">
      <b className="h3" data-dc>8:00 am</b>
      <span className="tgl" data-dt>
        <i />
        <u>On duty</u>
      </span>
    </div>
    <div className="dyt">
      <div className="dj">
        {DAY_JOBS.map((j, i) => (
          <span key={i} style={{ left: `${px(j[0] as number)}%` }} data-dj={j[0]}>
            <i><img src={picture(`i-${j[1]}.webp`)} alt="" /></i>
            <b>{j[2]}</b>
          </span>
        ))}
      </div>
      <div className="dl">
        {ON_DUTY.map((o, i) => <i key={i} style={{ left: `${px(o[0])}%`, width: `${px(o[1]) - px(o[0])}%` }}><s data-df={o.join(",")} /></i>)}
        <em style={{ left: `${px(14.5)}%` }}>Lunch, and time at home</em>
        <u data-dh />
      </div>
      <div className="dh2">{[6, 8, 10, 12, 14, 16, 18, 20, 22].map((h, i) => <span key={i} style={{ left: `${px(h)}%` }}>{clock(h)}</span>)}</div>
    </div>
  </div>
);

export default function Technicians() {
  const ui = useStage(technicians, { j: 0 });
  const { isAuthenticated } = useTechnicianAuth();
  const { whereToGetIt } = useSite();
  // The example job pays what a flat tyre really pays today, on average.
  const average = usePrices("car").row("flat-tire")?.average;
  const earn = average ? formatRupees(average) : "Shown first";
  return (
    <Page name="technicians" ui={ui} title="ResQNow for technicians">
      <section className="tkh full">
        <div className="pn gd">
          <div className="rdw" aria-hidden="true"><canvas data-road /></div>
          <div className="l">
            <h1 className="h1" data-line>{rise("Turn your skills into predictable income")}</h1>
            <p className="lead" data-in="2">ResQNow brings you the jobs around you, with the distance and what you earn shown first.</p>
            <div className="acts" data-in="3">
              <Link className="btn" to="#join">Become a partner</Link>
              <Link className="btn o" to={isAuthenticated ? to.technicianHome : to.technicianLogin}>{isAuthenticated ? "Open my jobs" : "Partner login"}</Link>
            </div>
          </div>
          {news(ui.state.j)}
        </div>
      </section>
      <section className="sec">
        <div className="w">
          <div className="top">
            <h2 className="h2" data-line>{rise("Whatever you are good at, somebody nearby needs it")}</h2>
            <p className="lead" data-in="1">You tell us what you do. Only those jobs come to you.</p>
          </div>
          <ul className="trd">
            {TRADES.map((t, i) => (
              <li key={i} data-in={i % 3}>
                <img src={picture(`i-${t[0]}.webp`)} alt="" />
                <b className="h3">{t[1]}</b>
                {t[2].map((x, i) => <span key={i}>{x}</span>)}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="sec job" style={{ paddingTop: 0 }}>
        <div className="w g">
          <div className="pn jv">
            {card(earn)}
            <p className="sm" style={{ position: "absolute", left: 0, right: 0, bottom: 22, textAlign: "center" }}>An example job</p>
          </div>
          <div>
            <h2 className="h2" data-line>{rise("What you earn, before you accept")}</h2>
            <p className="lead" style={{ marginTop: 20 }} data-in="1">Your phone rings with everything you need to decide. Slide to take it, or let it pass.</p>
            <ul className="ben">
              {[
                ["No haggling at the roadside", "The customer has already seen the price."],
                ["You see how far it is first", "The distance and the time to reach are always shown."],
                ["In your language", "Tamil, Hindi and English, with big buttons and few words."],
              ].map((b, i) => (
                <li key={i}>
                  <b className="h3">{b[0]}</b>
                  <span className="p">{b[1]}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <section className="dyp full">
        <div className="pn">
          <div className="top">
            <h2 className="h2" data-line>{rise("Your day stays yours")}</h2>
            <p className="lead" data-in="1">Go on duty when you are ready, and off duty when you are not. No shifts, and nobody to ask.</p>
          </div>
          {day}
          <p className="sm" style={{ marginTop: 30 }}>An example day</p>
        </div>
      </section>
      <section className="nmc full" style={{ marginTop: 20 }}>
        <div className="pn">
          <div className="l">
            <h2 className="h2" data-line>{rise("Your name, in front of every customer")}</h2>
            <p className="lead" style={{ marginTop: 20 }} data-in="1">This is what they see on their phone while you travel to them.</p>
            <ul>
              <li>Your name and your verified badge</li>
              <li>Your rating, and the jobs behind it</li>
              <li>Five stars from the people you helped</li>
            </ul>
          </div>
          <div className="rt" data-in="1">
            {phone(330, scr("way45", "The customer sees Arun Kumar, verified, 4.8, on the way"), { st: { left: 0, top: 60 } })}{phone(330, scr("done5", "The customer gives Arun five stars"), { st: { right: 48, top: 150 } })}
          </div>
        </div>
      </section>
      <section className="joi full" id="join">
        <div className="pn gd">
          {fx("top")}
          <div className="l">
            <h2 className="h2" data-line>{rise("Joining takes four details")}</h2>
            <ol className="jn">
              {[
                ["Send your details", "Your name, your number, what you do and where."],
                ["We call you back", "We check your work and help you set up."],
                ["Go on duty", "Your phone rings when someone near you needs help."],
              ].map((b, i) => (
                <li key={i} data-in={i}>
                  <i>{i + 1}</i>
                  <div>
                    <b className="h3">{b[0]}</b>
                    <p className="p">{b[1]}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="im">
            <JoinForm />
          </div>
        </div>
      </section>
      <section className="flk full" style={{ marginTop: 20 }}>
        <div className="pn">
          <div className="top">
            <h2 className="h2" data-line>{rise("Own more than one truck? Send each driver a link")}</h2>
            <div>
              <p className="lead">Take the job yourself, then pass it to a driver and a truck. They open it in one tap, with no account.</p>
              {go("Built for fleets", to.solutions)}
            </div>
          </div>
          <div className="flr" data-flr>
            {DRIVERS.map((f, i) => (
              <span key={i} style={{ left: `${[5, 36.5, 68][i]}%` }}>
                <img src={picture("v-tow.webp")} alt="" />
                <b>
                  {f[0]}
                  <i>{f[1]}</i>
                </b>
              </span>
            ))}
          </div>
        </div>
      </section>
      <div style={{ height: 120 }} />
      <GetTheApp title="The next job could be around the corner" text={whereToGetIt} />
    </Page>
  );
}
