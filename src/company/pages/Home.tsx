import { Link } from "react-router-dom";

import "../styles/home.css";
import { SERVICE_CARDS } from "../content";
import { Engine } from "../Engine";
import { useOpenApp } from "../useOpenApp";
import { appIcon, CHAPTERS, go, ic, phone, picture, reel, ride, rise, way } from "../kit";
import { home } from "../motion/home";
import { useStage } from "../motion/stage";
import { GetTheApp, Page } from "../Page";
import { to } from "../paths";
import { usePrices, useSite, VEHICLES } from "../site";

const COMPARE = [
  ["Calling around for someone’s number", "One request reaches verified technicians near you"],
  ["Waiting, with no idea where they are", "Their name, their rating and their live location"],
  ["A price decided at the roadside", "The price before the work, and a bill with every line"],
  ["Explaining it all again to each person", "Say it once, in Tamil, English or both"],
];
const SAYINGS = [
  { says: "Ennoda bike puncture aayiduchu", means: "Flat tyre · two-wheeler" },
  { says: "கார் ஸ்டார்ட் ஆகல", means: "Mechanic · car", lang: "ta" },
  { says: "My battery is dead near Fun Mall", means: "Battery · Fun Republic Mall" },
  { says: "Petrol theendhu pochu", means: "Fuel · where you are" },
];
const PEOPLE = [
  ["Drivers", "One request, whatever you ride or drive", to.solutions],
  ["Fleets", "Every truck working, nobody phoning around", `${to.solutions}#fleets`],
  ["Vehicle brands", "Care that continues after the sale", `${to.connect}#brands`],
  ["Insurance", "Every job with its own clear record", `${to.connect}#insurance`],
  ["Technicians", "Jobs near you, and what you earn before you accept", to.technicians],
];
const CAR = 1;

export default function Home() {
  const ui = useStage(home, { a: CAR });
  const openApp = useOpenApp();
  const prices = usePrices(VEHICLES[ui.state.a].id);
  const { playStoreUrl } = useSite();
  return (
    <Page name="home" ui={ui} title="ResQNow · Roadside help you can talk to">
      <section className="hero full">
        <div className="pn gd" data-host>
          <div className="rdw" aria-hidden="true"><canvas data-road /><span className="rl" data-rl><i /><u /></span><span className="rl k" data-rl><i /><u /></span></div>
          <div className="l">
            <h1 className="h1" data-line>{rise("Say it once.<br>Help is on its way.")}</h1>
            <p className="lead" data-in="2">Roadside help you can talk to, for two-wheelers, cars, commercial vehicles and EVs.</p>
            <div className="acts" data-in="3"><button type="button" className="btn" onClick={openApp}>Get ResQNow</button><Link className="btn o" to={to.thozhan}>Meet Thozhan</Link></div>
            <div className="fl" data-in="4">
              <div className="fh">
                <div className="stk" data-sw>{CHAPTERS.map((chapter) => <p key={chapter.name} className="h3">{chapter.line}</p>)}</div>
                <button type="button" className="pp" data-pp data-on="1" aria-label="Play or pause the film"><span data-a>{ic("pause")}</span><span data-b>{ic("play")}</span></button>
              </div>
              <div className="stp">{CHAPTERS.map((chapter, i) => <button key={chapter.name} type="button" data-rc={i}><i><u /></i>{chapter.name}</button>)}</div>
            </div>
          </div>
          <div className="r">
            <div className="ho">
              {reel(352)}
              <div className="hc"><div className="stk" data-sw>{CHAPTERS.map((chapter) => <div key={chapter.name} className="fcd">{chapter.card}<small>{chapter.note}</small></div>)}</div></div>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="w">
          <h2 className="h2" style={{ maxWidth: 860 }} data-line>{rise("A breakdown is stressful enough. Finding help shouldn’t be")}</h2>
          <div className="cmp">
            <div className="ch"><span>The usual way</span><span>With ResQNow</span></div>
            {COMPARE.map(([before, now], i) => <div key={before} className="cr" data-in={i % 2}><span>{before}</span><b>{now}</b></div>)}
          </div>
        </div>
      </section>

      <section className="sec t0">
        <div className="w">
          <div className="top">
            <h2 className="h2" data-line>{rise("Whatever stopped you, we start there")}</h2>
            <div className="seg" role="group" aria-label="Your vehicle">
              {VEHICLES.map((vehicle, i) => <button key={vehicle.id} type="button" className={ui.on("a", i)} aria-pressed={ui.is("a", i)} onClick={ui.set("a", i)}>{vehicle.name}</button>)}
            </div>
          </div>
          <div className="svs">
            {SERVICE_CARDS.map((service, i) => (
              <Link key={service.id} to={to.services} className={prices.missing(service.id) ? "na" : undefined} data-in={i % 4} data-testid={`price-${service.id}`}>
                <img src={picture(`i-${service.id}.webp`)} alt="" /><b className="h3">{service.name}</b><span className="p">{service.text}</span><span className="pr">{prices.line(service.id)}</span>
              </Link>
            ))}
          </div>
          <p className="sm" style={{ marginTop: 24 }}>The lowest prices our technicians offer today, fees included. Your own price appears before the work starts, and you pay after it is done.</p>
        </div>
      </section>

      <section className="full">
        <div className="pn gd idt">
          <div className="tx">
            <h2 className="h2 wide" data-line>{rise("Intelligent<br>Dispatch<br>Engine")}</h2>
            <p className="p" data-in="1">The technology behind every ResQNow rescue, designed and built by us.</p>
            {go("See the platform", to.platform)}
          </div>
          <Engine small />
        </div>
      </section>

      <section className="full" style={{ marginTop: 20 }}>
        <div className="pn gd lv" data-rides>
          <div className="tx">
            <h2 className="h2" data-line>{rise("Watch help come closer")}</h2>
            <p className="lead" data-in="1">The moment someone accepts, you see their name, their rating and how far they are. The minutes follow the traffic.</p>
          </div>
          <div className="mp">{way()}</div>
          <div className="phw">{phone(318, ride())}</div>
        </div>
      </section>

      <section className="sec">
        <div className="w tzg">
          <div className="pn rb"><canvas data-tz width="560" height="560" role="img" aria-label="Thozhan, the ResQNow voice" /><img src={picture("tz-listen.webp")} alt="" /></div>
          <div>
            <h2 className="h2" data-line>{rise("Meet Thozhan, the friend who understands")}</h2>
            <ul className="say">
              {SAYINGS.map((each, i) => (
                <li key={each.says}><button type="button" className={ui.on("b", i)} aria-pressed={ui.is("b", i)} onClick={ui.set("b", i)}><b lang={each.lang}>{each.says}</b><span>{each.means}</span></button></li>
              ))}
            </ul>
            {go("See how Thozhan works", to.thozhan)}
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="w">
          <div className="top">
            <h2 className="h2" data-line>{rise("What we are building next")}</h2>
            <div style={{ justifySelf: "end" }}>{go("See what is coming", to.next)}</div>
          </div>
          <div className="nx">
            <div className="pn vh">
              <span className="soon">Coming soon</span><h3 className="h3">AI Vehicle Health</h3>
              <p className="p" style={{ maxWidth: 220 }}>It listens to your vehicle, and tells you what is wrong from the sound alone.</p>
              <div className="sp"><canvas data-xr role="img" aria-label="The front of a see-through car, with a slipping fan belt marked in red" /><span className="tg" data-tg>Sounds like a slipping fan belt</span></div>
            </div>
            <div className="pn sm2"><span className="soon">Coming soon</span><h3 className="h3">SuperGarage</h3><p className="p">Servicing, papers, insurance and history, looked after in one place.</p><img src={picture("v-car.webp")} alt="" /></div>
            <div className="pn sm2 gp">
              <span className="soon">{playStoreUrl ? "Out now" : "Launching soon"}</span>
              <h3 className="h3">{playStoreUrl ? <a href={playStoreUrl} target="_blank" rel="noopener noreferrer">On Google Play</a> : "On Google Play"}</h3>
              <p className="p">The same app, one tap from your home screen.</p>{appIcon("ai")}
            </div>
          </div>
        </div>
      </section>

      <section className="sec t0">
        <div className="w">
          <h2 className="h2" data-line>{rise("Built for everyone who keeps the road moving")}</h2>
          <div className="who">{PEOPLE.map(([name, text, path]) => <Link key={name} to={path}><b className="h3">{name}</b><span className="p">{text}</span>{ic("go")}</Link>)}</div>
        </div>
      </section>

      <GetTheApp />
    </Page>
  );
}
