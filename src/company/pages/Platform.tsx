import { Fragment, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";

import "../styles/platform.css";
import { Drawing, Engine } from "../Engine";
import { useOpenApp } from "../useOpenApp";
import { fx, go, ic, phone, picture, ride, rise, scr } from "../kit";
import { platform } from "../motion/platform";
import { useStage } from "../motion/stage";
import { GetTheApp, Page } from "../Page";
import { to } from "../paths";

const QUALITIES = [
  ["precise", "Precise", "It looks for the right person, not only the nearest one."],
  ["live", "Live", "It works with the road as it is now, not as it was this morning."],
  ["always", "Always on", "Day or night, a scooter or a truck, petrol or electric."],
  ["ours", "Our own", "Designed, built and improved by ResQNow, in Coimbatore."],
] as const;
const STEPS = [
  [
    "Ask",
    "Say it or tap it. Three short screens, and your saved vehicle fills itself in.",
    scr("form1d", "Request form: tubeless tyre, back left, fit the spare"),
  ],
  ["Follow", "Their name, their rating and where they are, until they reach you.", ride()],
  [
    "Pay",
    "After the work is done, online or in cash, with every line of the bill shown.",
    scr("bill", "The bill: technician charge 123 rupees, platform fee 15, to pay 138"),
  ],
];
const TABS = [
  [
    "Ask by voice",
    "Tell Thozhan what happened in Tamil, English or both. Your request is filled in while you talk.",
    "talk2",
    "Thozhan, listening and filling in the request",
    "Meet Thozhan",
    to.thozhan,
  ],
  [
    "Live radar",
    "Technicians who are free near you, charging stations and fuel, all on one map.",
    "radar",
    "The live radar near Peelamedu, Coimbatore",
    "All services",
    to.services,
  ],
  [
    "EV chargers",
    "Charging stations around you, with their speed and their hours.",
    "evnear",
    "Chargers near Peelamedu, Coimbatore",
    "All services",
    to.services,
  ],
  [
    "My garage",
    "Save each vehicle once. Its details and its history are ready when you need help.",
    "garage",
    "My garage, with a Hyundai Creta",
    "What comes next",
    to.next,
  ],
  [
    "Driver links",
    "A truck owner sends one link, and the driver is on the job. Nothing to install.",
    "driver",
    "The driver’s job page",
    "Built for fleets",
    to.solutions,
  ],
];
const RADAR = 1;

/* Battery along the way from Coimbatore to Salem: the numbers on the trip check screen next to it. */
const BATTERY = [[0, 55], [80, 21], [80, 70], [162, 36]];
const X = (km: number) => 70 + km / 162 * 700;
const Y = (level: number) => 372 - level * 3.4;
const chart = (
  <div className="ch2" data-ch2>
    <svg viewBox="0 0 840 440" role="img" aria-label="Battery along the way from Coimbatore to Salem: leave with 55 percent, reach the charging stop at Perundurai with 21, leave with 70, arrive with 36">
      {[0, 25, 50, 75, 100].map((b, i) => (
        <Fragment key={i}>
          <line className="gr" x1="70" x2="770" y1={Y(b)} y2={Y(b)} />
          <text className="ax" x="54" y={Y(b) + 5} textAnchor="end">{b}%</text>
        </Fragment>
      ))}
      <line className="lo" x1="70" x2="770" y1={Y(15)} y2={Y(15)} />
      <text className="ax" x="770" y={Y(15) + 22} textAnchor="end">Keep at least 15%</text>
      <path className="b1" data-b1 pathLength="1" d={`M${X(0)} ${Y(55)}L${X(80)} ${Y(21)}`} />
      <path className="b2" data-b2 pathLength="1" d={`M${X(80)} ${Y(21)}L${X(80)} ${Y(70)}`} />
      <path className="b1" data-b3 pathLength="1" d={`M${X(80)} ${Y(70)}L${X(162)} ${Y(36)}`} />
      {BATTERY.map(([km, level], i) => (
        <g key={i} className={`pt${i === 1 || i === 2 ? " r" : ""}`} data-pt>
          <circle cx={X(km)} cy={Y(level)} r="7" />
          <text x={X(km) + [0, -16, 16, 0][i]} y={Y(level) + [-20, 30, -14, -20][i]} textAnchor={i % 2 ? "end" : "start"}>{level}%</text>
        </g>
      ))}
      <text className="cy" x={X(0)} y="420">Coimbatore</text>
      <text className="cy" x={X(80)} y="420" textAnchor="middle">Perundurai, 30 min</text>
      <text className="cy" x={X(162)} y="420" textAnchor="end">Salem, 162 km</text>
    </svg>
  </div>
);

export default function Platform() {
  const ui = useStage(platform);
  const openApp = useOpenApp();
  const { hash } = useLocation();
  const { set } = ui;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (hash === "#radar") set("a", RADAR)(); }, [hash]);
  return (
    <Page name="platform" ui={ui} title="ResQNow Intelligent Dispatch Engine">
      <section className="idh full">
        <div className="pn gd">
          <div className="hh">
            <h1 className="h1 wide" data-line>{rise("Intelligent<br>Dispatch Engine")}</h1>
            <div data-in="2">
              <p className="lead">The technology behind every ResQNow rescue. It brings together the person who needs help and the person who can give it.</p>
              <div className="acts">
                <button type="button" className="btn" onClick={openApp}>Get ResQNow</button>
                <Link className="btn o" to={to.contact}>Talk to us</Link>
              </div>
            </div>
          </div>
          <Engine />
        </div>
      </section>
      <section className="sec">
        <div className="w">
          <div className="top">
            <h2 className="h2" data-line>{rise("Built for the moment everything stops")}</h2>
            <p className="lead" data-in="1">One engine for every vehicle and every kind of help, working quietly behind one simple app.</p>
          </div>
          <ul className="qu">
            {QUALITIES.map((q, i) => (
              <li key={i} data-in={i}>
                <Drawing of={q[0]} />
                <b className="h3">{q[1]}</b>
                <p className="p">{q[2]}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="see full">
        <div className="pn" data-rides>
          <div className="top">
            <h2 className="h2" data-line>{rise("All you see is the simple part")}</h2>
            <p className="lead" data-in="1">No calling around, no explaining twice, and no guessing what it will cost.</p>
          </div>
          <ol>
            {STEPS.map((s, i) => (
              <li key={i} data-in={i}>
                <div className="tx">
                  <b className="h3">{s[0]}</b>
                  <p className="p">{s[1]}</p>
                </div>
                {phone(300, s[2])}
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="sec">
        <div className="w one" id="radar">
          <div>
            <h2 className="h2" data-line>{rise("One app for the whole road")}</h2>
            <ul className="tbs">
              {TABS.map((t, i) => (
                <li key={i} className={ui.on("a", i)}>
                  <button type="button" aria-expanded={ui.is("a", i)} onClick={ui.set("a", i)}>{t[0]}</button>
                  <div className="bd">
                    <div>
                      <p className="p">{t[1]}</p>
                      {go(t[4], t[5])}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="pn gd" data-tabs>
            {fx("top")}{phone(338, (
              <div className="sw2">{TABS.map((t, i) => <img key={i} className={`si ${ui.on("a", i)}`} src={picture(`s-${t[2]}.webp`)} alt={t[3]} />)}</div>))}</div>
        </div>
      </section>
      <section className="full" id="ev">
        <div className="pn evx">
          <div className="g">
            <div>
              <h2 className="h2" data-line>{rise("Will the battery make it?")}</h2>
              <p className="lead" data-in="1">Ask before a long drive. ResQNow tells you if the charge will last, and finds the stop if you need one.</p>
              {chart}
            </div>
            {phone(330, scr("evtrip", "EV trip check: you will make it to Salem with one charging stop"))}
          </div>
        </div>
      </section>
      <section className="full" style={{ marginTop: 20 }}>
        <Link className="pn inn" to={to.connect}>
          <img src={picture("eng.webp")} alt="" />
          <div>
            <h2 className="h2">It works behind your brand too</h2>
            <p className="lead" style={{ marginTop: 14 }}>Insurers and vehicle makers can offer roadside assistance under their own name, run by the same network and the same engine.</p>
          </div>
          <span className="go">See how it connects{ic("go")}</span>
        </Link>
      </section>
      <div style={{ height: 136 }} />
      <GetTheApp title="See it work on your own phone" />

    </Page>
  );
}
