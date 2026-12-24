import type { ReactNode } from "react";

import "../styles/story.css";
import msme from "../../../assets/msme-logo.png";
import { street } from "../data/shapes";
import { fx, go, phone, picture, rings, rise, scr } from "../kit";
import { story } from "../motion/story";
import { useStage } from "../motion/stage";
import { GetTheApp, Page } from "../Page";
import { to } from "../paths";
import { onTheMap, useSite, useStats } from "../site";

const [FW, FH] = street.size.fleet;
const CAR = [700, 398];
/* the first picture: one stopped car, and skilled people all around it */
const HELP: Array<[service: string, x: number, y: number]> = [
  ["flat-tire", 170, 330],
  ["battery", 440, 268],
  ["towing", 330, 560],
  ["fuel", 596, 596],
  ["mechanical", 930, 262],
  ["ev-charging", 1160, 372],
  ["lockout", 1000, 566],
];
const bend = (p: number[], k = .16) => `M${p[0]} ${p[1]}Q${((p[0] + CAR[0]) / 2 + (CAR[1] - p[1]) * k).toFixed(1)} ${((p[1] + CAR[1]) / 2 - (CAR[0] - p[0]) * k).toFixed(1)} ${CAR[0]} ${CAR[1]}`;
const at = (x: number, y: number) => ({ left: `${(x / FW * 100).toFixed(2)}%`, top: `${(y / FH * 100).toFixed(2)}%` });

/* the same place, three times */
const NEARBY = [[548, 318], [860, 330], [590, 494], [836, 500]];
const PARTS = [
  ["The breakdown", "A car stops on a quiet road. Nobody close by to ask, and no number worth trusting."],
  ["The gap", "Skilled mechanics were around all along. Nothing connected them to the person who needed one."],
  ["The connection", "ResQNow joins the two, while you watch. It began here, in Coimbatore."],
];
const COUNTS = [["completedServices", "requests resolved"], ["users", "people on ResQNow"], ["technicians", "technicians and partners"]] as const;

const firstPicture = (
  <div className="cn" data-cn style={{ aspectRatio: `${FW}/${FH}` }}>
    <svg viewBox={`0 0 ${FW} ${FH}`} role="img" aria-label="One stopped car, and lines reaching it from the help around it">
      {rings(CAR[0], CAR[1], 26, 92, 27, .72)}{HELP.map((p, i) => <path key={i} data-c1 pathLength="1" d={bend([p[1], p[2]])} />)}
      <circle className="hl" data-c3 cx={CAR[0]} cy={CAR[1]} r="60" />
    </svg>
    {HELP.map((p, i) => <span key={i} className="nd" data-c2 style={{ ...at(p[1], p[2]) }}><i><img src={picture(`i-${p[0]}.webp`)} alt="" /></i></span>)}
    <span className="nd me" style={{ ...at(CAR[0], CAR[1]) }}><i><img src={picture("v-car.webp")} alt="" /></i></span>
  </div>
);

const part = (k: number) => (
  <div className={`tr3 k${k}`}>
    <svg viewBox="480 258 440 300" role="img" aria-label={["A car alone", "Technicians close by, with nothing joining them to the car", "Every technician joined to the car"][k]}>
      {rings(CAR[0], CAR[1], 12, 62, 21, .8)}{k === 2 ? NEARBY.map((p, i) => (
        <path key={i} data-t3 pathLength="1" d={bend(p, .14)} />
      )) : null}
    </svg>
    {k ? NEARBY.map((p, i) => (
      <span key={i} className="nd sm3" data-t2 style={{ left: `${((p[0] - 480) / 4.4).toFixed(1)}%`, top: `${((p[1] - 258) / 3).toFixed(1)}%` }}>
        <i><img src={picture(`i-${["flat-tire", "battery", "towing", "mechanical"][i]}.webp`)} alt="" /></i>
      </span>
    )) : null}
    <span className="nd me sm3" style={{ left: "50%", top: "46.7%" }}><i><img src={picture("v-car.webp")} alt="" /></i></span>
  </div>
);

/** Tamil Nadu, with a bigger dot for each city where help is live today. */
const state = (live: string[]) => (
  <svg className="tnm" viewBox="-6 -6 544 732">
    <path d={street.tn.d} />
    {Object.entries(street.tn.c).map(([n, p], i) => <circle key={i} className={live.includes(n) ? "on" : ""} cx={p[0]} cy={p[1]} r={live.includes(n) ? 17 : 10} />)}
  </svg>
);

const roadSoFar = (live: string[]): Array<[when: string, what: string, text: string, picture: ReactNode]> => [
  ["2025", "A breakdown", "One stop on a lonely road, and an idea that would not leave.", <img className="rc" src={picture("v-car.webp")} alt="" />],
  [
    "2026",
    "Website and Android app",
    "Eight services, live tracking and clear bills.",
    <div className="rp">{phone(196, scr("gethelp", "The ResQNow app"))}</div>,
  ],
  ["2026", "Thozhan and the EV trip check", "Ask by voice, and know if the battery will last.", <img className="rt3" src={picture("tz-happy.webp")} alt="" />],
  ["Next", "More of Tamil Nadu", "AI Vehicle Health, SuperGarage and Google Play on the way.", state(live)],
];

export default function Story() {
  const ui = useStage(story);
  const stats = useStats();
  const { cityNames } = useSite();
  const road = roadSoFar(cityNames.map(onTheMap));
  return (
    <Page name="story" ui={ui} title="The ResQNow story">
      <div className="sg">
        <section className="sth full">
          <div className="pn gd">
            <div className="tx">
              <h1 className="h1" data-line>{rise("It started with one breakdown")}</h1>
              <p className="lead" data-in="2">The help was out there all along. Nothing connected it to the car.</p>
            </div>
            <div className="mp">{firstPicture}</div>
          </div>
        </section>
        <section className="fdr full" data-dark>
          <div className="pn">
            {fx("top")}
            <div className="g">
              <div>
                <p className="rl"><b>Founder</b>, ResQNow</p>
                <h2 data-line>{rise("Arokiya<br>Aswanth\u00a0A")}</h2>
              </div>
              <div data-in="1">
                <p className="st">In 2025, Arokiya Aswanth A was stranded on a lonely stretch of road. There was no help close by, and no way to know who to trust.</p>
                <p className="st">ResQNow is the answer to that day.</p>
              </div>
            </div>
          </div>
          <ol className="p3">
            {PARTS.map((p, i) => (
              <li key={i} data-in={i}>
                {part(i)}
                <div className="tx3">
                  <b className="h3">{p[0]}</b>
                  <p className="p">{p[1]}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section className="full">
          <div className="mvs">
            <div className="pn" data-in="0">
              <h2>Our mission</h2>
              <p>To connect every stranded traveller with a skilled, verified technician in real time, and make roadside help something people can trust.</p>
              <div className="vz" data-ms>
                <svg viewBox="0 0 640 210" preserveAspectRatio="none">
                  <path data-t3 pathLength="1" d="M110 120C230 20 400 210 530 104" fill="none" stroke="#C5021E" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </svg>
                <span className="nd" style={{ left: "17.2%", bottom: 90 }}><i><img src={picture("i-mechanical.webp")} alt="" /></i></span>
                <span className="nd" style={{ left: "82.8%", bottom: 106 }}><i><img src={picture("v-bike.webp")} alt="" /></i></span>
              </div>
            </div>
            <div className="pn" data-in="1">
              <h2>Our vision</h2>
              <p>To become the mobility network India counts on, where drivers, fleets and vehicle makers keep the country moving together.</p>
              <div className="vz">
                <div className="lane" data-lane>
                  <img src={picture("v-bike.webp")} alt="" style={{ left: "5%", width: "17%" }} />
                  <img src={picture("v-ev.webp")} alt="" style={{ left: "27%", width: "29%" }} />
                  <img src={picture("v-truck.webp")} alt="" style={{ left: "60%", width: "35%" }} />
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className="tlx full">
          <div className="pn">
            <h2 className="h2" data-line>{rise("The road so far")}</h2>
            <ol className="tlg" data-tl>
              {road.map((t, i) => (
                <li key={i}>
                  <b>{t[0]}</b>
                  <div className="dt" aria-hidden="true"><u data-tll /></div>
                  <div className="pc">{t[3]}</div>
                  <span className="h3">{t[1]}</span>
                  <p className="p">{t[2]}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
        <section className="nmx">
          <div className="w">
            <div className="ln4">
              <h2 className="h2" data-line>{rise("Where we are today")}</h2>
              {go("Where we work", to.cities)}
            </div>
            <div className="g4">
              {COUNTS.map(([key, text], i) => (
                <div key={key} data-in={i}>
                  <b data-testid={`count-${key}`}>{stats ? stats[key].toLocaleString("en-IN") : "\u00a0"}</b>
                  <span className="p">{text}</span>
                </div>
              ))}
              <div data-in="3">
                <img src={msme} alt="MSME, Ministry of Micro, Small and Medium Enterprises" />
                <span className="p">Udyam registered with the Government of India</span>
              </div>
            </div>
          </div>
        </section>
      </div>
      <GetTheApp title="Made in Coimbatore, for the roads we drive" text="Come and see us, or open ResQNow on your phone before you need it." />
    </Page>
  );
}
