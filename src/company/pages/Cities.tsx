import { Fragment } from "react";
import { Link } from "react-router-dom";

import "../styles/cities.css";
import { street } from "../data/shapes";
import { picture, rings, rise } from "../kit";
import { cities } from "../motion/cities";
import { useStage } from "../motion/stage";
import { GetTheApp, Page } from "../Page";
import { to } from "../paths";
import { listOf, onTheMap, shortName, useSite, VEHICLES, type City } from "../site";

const TN = street.tn;
const HOME = TN.c.Coimbatore;
const SERVICES = [
  ["towing", "Towing"],
  ["flat-tire", "Tyre"],
  ["battery", "Battery"],
  ["mechanical", "Mechanic"],
  ["fuel", "Fuel"],
  ["lockout", "Lockout"],
  ["winching", "Winching"],
  ["ev-charging", "Charge"],
];
const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
const VEHICLE_WORDS = { bike: "two-wheelers", car: "cars", commercial: "commercial vehicles", ev: "EVs" };
const VEHICLE_WIDTH = { bike: "16%", car: "25%", ev: "26%", commercial: "30%" };
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const vehiclesOf = (city: City) => sentence(listOf(VEHICLES.filter((vehicle) => city.vehicles.includes(vehicle.id)).map((vehicle) => VEHICLE_WORDS[vehicle.id])));

/** Tamil Nadu, with the cities where help is live today, and the ones that come next. */
const map = (live: string[], next: string[]) => {
  const on = (names: string[]) => names.map(onTheMap).filter((name) => TN.c[name]);
  const from = TN.c[on(live)[0]] ?? HOME;
  return (
    <div className="tnm" data-tn>
      <svg viewBox={`-4 0 ${TN.w + 8} ${TN.h}`} role="img" aria-label={`Tamil Nadu.${live.length ? ` Live in ${listOf(live)}.` : ""}${next.length ? ` Next: ${listOf(next)}.` : ""}`}>
        {rings(from[0], from[1], 30, 46, 34, .9)}
        <path className="o" d={TN.d} />
        {on(next).map((name) => {
          const [x, y] = TN.c[name];
          const left = x > TN.w * .8;
          return (
            <Fragment key={name}>
              <path className="rt1" data-tr d={`M${from[0]} ${from[1]}Q${(from[0] + x) / 2} ${(from[1] + y) / 2 - 46} ${x} ${y}`} />
              <circle className="dt2" cx={x} cy={y} r="6" />
              <text className="n" textAnchor={left ? "end" : "start"} x={x + (left ? -14 : 14)} y={y + (left ? -6 : 5)}>{shortName(name)}</text>
            </Fragment>
          );
        })}
        <circle className="hl" data-th cx={from[0]} cy={from[1]} r="26" />
        {on(live).map((name) => {
          const [x, y] = TN.c[name];
          return (
            <Fragment key={name}>
              <circle className="cb1" cx={x} cy={y} r="9" />
              <text x={x - 6} y={y - 22} style={{ fontSize: 22 }}>{shortName(name)}</text>
            </Fragment>
          );
        })}
      </svg>
    </div>
  );
};

/** A day, as one line: dark, light, dark. */
const DAY = Array.from({ length: 9 }, (_, i) => Array.from({ length: 61 }, (_, k) => `${k ? "L" : "M"}${k * 10} ${(84 - (i * 9 + 4) * Math.pow(Math.sin(Math.PI * k / 60), 2)).toFixed(1)}`).join(""));
const day = <div className="dn" aria-hidden="true"><svg viewBox="0 0 600 92" preserveAspectRatio="none">{DAY.map((path, i) => <path key={i} className={i === 8 ? "r" : ""} d={path} />)}</svg></div>;

export default function Cities() {
  const ui = useStage(cities);
  const { cities: live, cityNames, nextCities } = useSite();
  // What dispatch can really send today, in any of the live cities.
  const services = SERVICES.filter(([service]) => live.some((city) => city.services.includes(service)));
  const vehicles = VEHICLES.filter((vehicle) => live.some((city) => city.vehicles.includes(vehicle.id)));
  const wishes = [...new Set([...nextCities, ...Object.keys(TN.c).map(shortName).filter((city) => !cityNames.includes(city))])].slice(0, 6);
  const wish = wishes[ui.state.a] ?? "my city";
  return (
    <Page name="cities" ui={ui} title="Cities where ResQNow works">
      <section className="cih full">
        <div className="pn gd">
          <div className="l">
            <h1 className="h1" data-line>{rise("Starting from the heart of Kovai")}</h1>
            <p className="lead" data-in="2">Coimbatore is our proving ground. The Manchester of South India asks for speed and trust, so we built ResQNow to match it.</p>
            <div className="acts" data-in="3">
              <Link className="btn" to={to.ask}>Get help now</Link>
              <Link className="btn o" to={to.services}>See the services</Link>
            </div>
          </div>
          {map(cityNames, nextCities)}
        </div>
      </section>
      <section className="sec">
        <div className="w">
          <h2 className="h2" data-line>{rise(cityNames.length ? `What you get in ${listOf(cityNames)} today` : "What you get today")}</h2>
          <div className="lvc">
            <div className="pn a" data-in="0">
              <b className="h3">{services.length ? `${COUNT[services.length]} ${services.length === 1 ? "kind" : "kinds"} of help` : "Every kind of help"}</b>
              <p className="p">From a flat tyre to a tow truck, asked for in the same way.</p>
              <div className="i8">
                {services.map((s, i) => (
                  <span key={i}>
                    <img src={picture(`i-${s[0]}.webp`)} alt="" />
                    {s[1]}
                  </span>
                ))}
              </div>
            </div>
            <div className="pn b" data-in="1">
              <b className="h3">Day and night</b>
              <p className="p">Ask at noon or at three in the morning.</p>
              {day}
            </div>
            <div className="pn b" data-in="0">
              <b className="h3">In your language</b>
              <p className="p">Speak or tap, whichever is easier.</p>
              <div className="lng">
                <span lang="ta">தமிழ்</span>
                <span>English</span>
                <span>Tanglish</span>
              </div>
            </div>
            <div className="pn a" data-in="1">
              <b className="h3">Every kind of vehicle</b>
              <p className="p">{vehicles.length ? `${sentence(listOf(vehicles.map((vehicle) => VEHICLE_WORDS[vehicle.id])))}.` : "\u00a0"}</p>
              <div className="v4">{vehicles.map((vehicle) => <img key={vehicle.id} src={picture(vehicle.picture)} alt="" style={{ width: VEHICLE_WIDTH[vehicle.id] }} />)}</div>
            </div>
          </div>
        </div>
      </section>
      <section className="sec t0">
        <div className="w">
          <h2 className="h2" style={{ marginBottom: 48 }} data-line>{rise("Across Tamil Nadu next")}</h2>
          <ul className="cl">
            {live.map((city, i) => (
              <li key={city.name} data-in={i}>
                <b>{city.name}</b>
                <span className="p">{vehiclesOf(city)}</span>
                <span className="st lv2">Live today</span>
              </li>
            ))}
            {nextCities.map((city, i) => (
              <li key={city} className="nx2" data-in={i + live.length}>
                <b>{city}</b>
                <span className="p" />
                <span className="st sm">Coming soon</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="rqc full">
        <div className="pn">
          <div>
            <h2 className="h2" data-line>{rise("Want ResQNow in your city?")}</h2>
            <p className="lead" style={{ marginTop: 20 }} data-in="1">Tell us where you drive or where you repair. It helps us choose the next town.</p>
          </div>
          <div className="bx">
            <fieldset>
              <legend className="lg2">Your city</legend>
              <div className="pills">
                {wishes.map((city, i) => <button key={city} type="button" className={ui.on("a", i)} aria-pressed={ui.is("a", i)} onClick={ui.set("a", i)}>{city}</button>)}
              </div>
            </fieldset>
            <Link className="btn" to={to.contact} state={{ message: `I would like ResQNow in ${wish}.` }}>{`Ask for ${wish}`}</Link>
          </div>
        </div>
      </section>
      <div style={{ height: 136 }} />
      <GetTheApp />
    </Page>
  );
}
