import type { CSSProperties, ReactNode } from "react";

import "../styles/next.css";
import { useOpenApp } from "../useOpenApp";
import { appIcon, ic, phone, picture, rise, scr } from "../kit";
import { comingSoon } from "../motion/comingSoon";
import { useStage } from "../motion/stage";
import { GetTheApp, Page } from "../Page";
import { useSite } from "../site";

/** Name on the tab, when you hear it, what the app says, what to do, how urgent (0 calm, 1 soon, 2 now), button */
const SOUNDS = [
  [
    "Fan belt",
    "A high squeal on a cold start",
    "A slipping fan belt",
    "Have the belt checked this week, before it breaks.",
    "Safe to drive gently",
    0,
    "Book a mechanic",
  ],
  [
    "Brake pads",
    "A scrape each time you slow down",
    "Worn brake pads",
    "Change the pads before your next long drive.",
    "Get it done soon",
    1,
    "Book a mechanic",
  ],
  [
    "Engine knock",
    "A steady knock while it runs",
    "A knocking engine",
    "Switch off and check the oil. Driving on can damage the engine.",
    "Stop for now",
    2,
    "Get help here",
  ],
  [
    "Wheel bearing",
    "A hum that grows with speed",
    "A tired wheel bearing",
    "Drive slowly, straight to a garage.",
    "Get it done soon",
    1,
    "Find a garage",
  ],
  [
    "Exhaust leak",
    "Puffing while standing still",
    "A small exhaust leak",
    "Keep a window open and have the pipe sealed.",
    "Safe to drive gently",
    0,
    "Book a mechanic",
  ],
];
const FEATURES = [
  ["Every vehicle in one place", "Two-wheelers, cars, trucks and EVs, with number plate and brand", 1],
  ["Vehicle history", "Every rescue and every service, with who did it", 1],
  ["Scheduled servicing", "Reminders when it is due, and the booking with them", 0],
  ["VAHAN alerts", "Documents and dues for your number plate, before they are late", 0],
  ["Insurance renewal", "Never miss the date", 0],
  ["Verified garages", "Trusted places near you, for the work that can wait", 0],
  ["Parts that fit", "OEM and aftermarket parts, matched to your vehicle", 0],
];
/* The examples stay near today, so they never look out of date. */
const later = (days: number) => new Date(Date.now() + days * 86_400_000);
const show = (date: Date, options: Intl.DateTimeFormatOptions) => date.toLocaleDateString("en-IN", options);
const on = (days: number) => show(later(days), { day: "numeric", month: "short" });
const dateTile = (days: number, tone = "") => <i className={`dateTile ${tone}`}>{show(later(days), { day: "2-digit" })}<small>{show(later(days), { month: "short" })}</small></i>;
const gauge = (t, s, p, c = "") => (
  <div className="br">
    <b>{t}</b>
    <span>{s}</span>
    <i><u className={c} style={{ width: `${p}%` }} /></i>
  </div>
);
const row = (a, b, c) => (
  <div className="rr">
    {a}
    <span>
      <b>{b}</b>
      <small>{c}</small>
    </span>
  </div>
);
const image = (name: string) => <img src={picture(`${name}.webp`)} alt="" />;
const CARDS = [
  <>
    <b className="ct">2 vehicles</b>
    {row(image("m-car"), "Hyundai Creta", "TN 37 CK 4521")}{row(image("m-bike"), "Honda Activa 125", "TN 38 HX 7781")}
  </>,
  <>
    <b className="ct">Creta, so far</b>
    {row(image("i-battery"), "Battery", `${on(-32)}, Arun Kumar`)}{row(image("i-flat-tire"), "Flat tyre", `${on(-43)}, Selvam R`)}
  </>,
  <>
    <b className="ct">Coming up</b>
    {gauge("Engine oil", "600 km left", 24, "r")}{gauge("Tyre rotation", "2,100 km left", 58)}{gauge("Brake pads", "Fine for now", 82)}
  </>,
  <>
    <b className="ct">Papers for TN 37 CK 4521</b>
    {row(dateTile(19, "r"), "Pollution certificate", "Due in 19 days")}{row(dateTile(163), "Road tax", "Nothing to pay now")}
  </>,
  <>
    <b className="ct">Insurance</b>
    {row(dateTile(83), "Your cover ends", `We remind you on ${on(70)}`)}
  </>,
  <>
    <b className="ct">Near Peelamedu</b>
    {row(image("i-mechanical"), "Full service", "1.2 km, open till 8 pm")}{row(image("i-flat-tire"), "Tyres and alignment", "2.4 km, open till 9 pm")}
  </>,
  <>
    <b className="ct">Fits your Creta</b>
    {row(image("i-flat-tire"), "Tyres", "OEM and aftermarket")}{row(image("i-battery"), "Batteries", "OEM and aftermarket")}
  </>,
];

export default function ComingSoon() {
  const ui = useStage(comingSoon);
  const openApp = useOpenApp();
  const { playStoreUrl } = useSite();
  const screen = (
    <div className="vhp" data-vh>
      <div className="hd2">
        <i>{ic("go")}</i>
        <b>Vehicle health</b>
      </div>
      <div className="cr2">
        <img src={picture("v-car.webp")} alt="" />
        <b>Creta</b>
        <small>TN 37 CK 4521</small>
      </div>
      <div className="ls">
        <div className="brs" data-brs>{Array.from({ length: 33 }, (_, i) => <i key={i} />)}</div>
        <b>Listening to your Creta</b>
        <p>Hold the phone near the engine and keep it still</p>
      </div>
      {SOUNDS.map((s, i) => (
        <div key={i} className={`rs ${ui.on("d", i)}`}>
          <small>It sounds like</small>
          <b>{s[2]}</b>
          <p>{s[3]}</p>
          <span className={`lv l${s[5]}`}>{s[4]}</span>
          <span className="bt3">{s[6]}</span>
          <em>Listen again</em>
        </div>
      ))}
    </div>
  );

  return (
    <Page name="next" ui={ui} title="Coming soon to ResQNow" sky>
      <section className="nh">
        <div className="w">
          <span className="soon">Coming soon</span>
          <div className="top">
            <h1 className="h1" data-line>{rise("AI Vehicle Health")}</h1>
            <p className="lead" data-in="2">Your vehicle makes a sound before it fails. Hold your phone close, and ResQNow tells you what the sound means.</p>
          </div>
        </div>
      </section>
      <section className="full">
        <div className="pn vhx" data-vhx>
          <div className="g">
            <div>
              <div className="sd" role="group" aria-label="Example sounds">
                {SOUNDS.map((s, i) => <button key={i} type="button" className={ui.on("d", i)} aria-pressed={ui.is("d", i)} onClick={ui.set("d", i)}>{s[0]}</button>)}
              </div>
              <div className="hrw">
                <div className="stk hear">{SOUNDS.map((s, i) => <p key={i} className={ui.on("d", i)}>{s[1]}</p>)}</div>
                <button type="button" className="hbt" data-hbt aria-pressed="false">
                  <i>{ic("play")}{ic("pause")}</i>
                  <span>Hear it</span>
                </button>
              </div>
              <div className="xr">
                <canvas data-xr role="img" aria-label="A see-through car. The part that makes the sound turns red" />
                {SOUNDS.map((s, i) => <span key={i} className={`pin ${ui.on("d", i)}`} data-pin={i} style={{ "--h": `${[92, 168, 104, 150, 96][i]}px` } as CSSProperties}><b>{s[0]}</b></span>)}
              </div>
              <div className="lnd">
                <canvas data-land role="img" aria-label="The sound itself, measured. The part that belongs to the fault is red" />
                <div className="xx sm">
                  <span>Low sounds</span>
                  <span>What the phone hears, moment by moment</span>
                  <span>High sounds</span>
                </div>
              </div>
            </div>
            {phone(340, screen)}
          </div>
        </div>
        <p className="sm" style={{ textAlign: "center", marginTop: 18 }}>Examples of how it will work. The five sounds are made for this page.</p>
      </section>
      <section className="sec">
        <div className="w">
          <h2 className="h2" style={{ maxWidth: 820 }} data-line>{rise("A trained ear in every driver’s pocket")}</h2>
          <ol className="how">
            {[
              ["Listen", "Start the engine and hold the phone near the sound."],
              ["Understand", "ResQNow works out what the sound means."],
              ["Explain", "You read it in plain words, with no codes to look up."],
              ["Act", "Drive on, book a mechanic, or call for help where you are."],
            ].map((h, i) => (
              <li key={i} data-in={i}>
                <b className="h3">{h[0]}</b>
                <p className="p">{h[1]}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="sgx" style={{ paddingBottom: 136 }}>
        <div className="w">
          <span className="soon" style={{ marginBottom: 18 }}>Coming soon</span>
          <div className="top">
            <h2 className="h2" data-line>{rise("SuperGarage, one place for everything you drive")}</h2>
            <p className="lead" data-in="1">My Garage already saves your vehicles and fills in every request. SuperGarage looks after them between breakdowns.</p>
          </div>
          <div className="g">
            <div className="fn" data-fn>
              {FEATURES.map((f, i) => (
                <button key={i} type="button" className={ui.on("e", i)} aria-pressed={ui.is("e", i)} onClick={ui.set("e", i)}>
                  <span className="h3">{f[0]}</span>
                  <em className={f[2] ? "t" : ""}>{f[2] ? "In the app today" : "Coming soon"}</em>
                  <span className="dd"><span>{f[1]}</span></span>
                </button>
              ))}
            </div>
            <div className="pn gst">{phone(330, scr("garage", "My Garage in the app today"))}{CARDS.map((c, i) => <div key={i} className={`cd ${ui.on("e", i)}`}>{c}</div>)}</div>
          </div>
        </div>
      </section>
      <section className="gpl full">
        <div className="pn">
          <div>
            <span className="soon" style={{ marginBottom: 18 }}>{playStoreUrl ? "Out now" : "Launching soon"}</span>
            <h2 className="h2" data-line>{rise("ResQNow on<br>Google Play")}</h2>
            <p className="lead" style={{ margin: "22px 0 34px", maxWidth: 440 }} data-in="1">{playStoreUrl ? "The same app, one tap from your home screen. It opens in any phone’s browser too, with nothing to install." : "The same app, one tap from your home screen. Until then it opens in any phone’s browser, with nothing to install."}</p>
            {playStoreUrl ? <a className="btn" href={playStoreUrl} target="_blank" rel="noopener noreferrer">Get it on Google Play</a> : <button type="button" className="btn" onClick={openApp}>Open it in the browser</button>}
          </div>
          <div className="rt">
            {phone(350, (
              <div className="hs" data-hs>
                <img className="wp" src={picture("fx-home.webp")} alt="" />
                <span className="ck">6:10<small>{show(new Date(), { weekday: "long", day: "numeric", month: "long" })}</small></span>
                <span className="apx">{appIcon()}ResQNow</span>
                <div className="op" data-op>{scr("home", "The ResQNow home screen")}</div>
                    <i className="tap" data-tp />
                  </div>
                ))}
              </div>
        </div>
      </section>
      <div style={{ height: 136 }} />
      <GetTheApp />
    </Page>
  );
}
