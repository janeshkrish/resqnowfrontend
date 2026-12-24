import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import "../styles/connect.css";
import { BrandAsk, BrandDone, BrandTrack, JobRecord } from "../BrandScreens";
import { phone, picture, rise } from "../kit";
import { insuranceAndBrands } from "../motion/insuranceAndBrands";
import { BRAND_COLOURS } from "../data/brands";
import { useStage, type Ui } from "../motion/stage";
import { Page } from "../Page";
import { to } from "../paths";
import { listOf, useExampleBill, useSite } from "../site";

const OWNER = [
  ["They ask for help in your app", "Your name and your colours. There is nothing new to download, and no number to search for."],
  ["ResQNow sends the technician", "We find a verified technician close by. The owner watches them arrive on the map."],
  ["The next visit comes to you", "When the work is done, your own service centre is one tap away."],
];

const PROOF = [
  ["When did it happen?", "Every step is timed as it happens. Nobody fills it in later."],
  ["Where was the vehicle?", "The exact spot comes from the map, with the road the technician took."],
  ["Who went to help?", "A verified technician with a name and a rating, on every job."],
  ["What was done?", "The problem and the work, in plain words."],
  ["What did it cost?", "Every line of the bill, and how it was paid."],
];

/* Where each part of the opening picture sits: what comes in, and what goes back. */
const place = (x: number, y: number) => ({ left: `${(x / 13.92).toFixed(3)}%`, top: `${(y / 6.4).toFixed(3)}%` });
const IN_AT = [82, 238, 394, 550];
const OUT_AT = [122, 316, 510];

/* cover rules: change one, and the policyholder’s phone follows */
const COVERED = [["towing", "Towing"], ["flat-tire", "Flat tyre"], ["battery", "Battery"], ["fuel", "Fuel"], ["lockout", "Lost keys"]];
const DISTANCES = [25, 50, 100];
const VISITS = [2, 4, 6];
const REASONS = [["Flat tyre", 41], ["Battery", 27], ["Out of charge", 14], ["Locked keys", 10], ["Other", 8]];

const WHO: Array<[who: string, what: string[]]> = [["You keep", [
  "Your name and your colours",
  "Your customers and their details",
  "Your rules on what is covered",
  "Your service centres",
  "Your helpline, if you have one",
]], ["We bring", [
  "Verified technicians and tow trucks",
  "The Intelligent Dispatch Engine",
  "Live tracking on every job",
  "Voice help in Tamil and English",
  "A job record and a bill, every time",
]]];

const questions = (cities: string[], next: string[]) => [
  ["Do our customers need a new app?", "No. Help opens inside your app, from a link, or through your helpline."],
  ["Whose name do they see?", "Yours. A small line says the help is by ResQNow."],
  ["Who pays for the job?", "If your cover includes it, the bill comes to you. If not, the customer sees the price before work starts."],
  ["Where does it work today?", `${cities.length ? `ResQNow is live in ${listOf(cities)}.` : "We tell you for the places you need."}${next.length ? ` ${listOf(next)} ${next.length > 1 ? "come" : "comes"} next.` : ""}`],
  ["What comes back to us?", "The status while it happens, then one job record: when, where, who, what and how much."],
  ["Can we see it working first?", "Yes. We show you the app, then follow one test request together from start to finish."],
];

const colourOf = (ui: Ui) => BRAND_COLOURS[ui.state.a][0];
const tint = (ui: Ui) => ({ backgroundColor: colourOf(ui) });
const DOORS = [["Your app", "A help button inside it"], ["Your website", "A link your customers tap"], ["Your helpline", "Your team passes us the case"], ["The car itself", "The help button on the dashboard"]];
type Tint = { backgroundColor: string };
const DOOR_PICTURES: Array<(tint: Tint) => ReactNode> = [
  (tint) => <span className="mp"><i style={tint} /><u /><u /><b style={tint} /></span>,
  (tint) => <span className="mw"><i /><i /><i /><u /><u /><b style={tint}>Get help</b></span>,
  () => <span className="mh">{[.3, .55, .9, .6, 1, .45, .75, .35].map((h, i) => <i key={i} style={{ height: `${h * 100}%` }} />)}</span>,
  () => <span className="mc"><b>SOS</b></span>,
];

const results = (total: string) => [
  (
    <>
      <small>Live status</small>
      <b>Arun is 9 min away</b>
      <span className="ps">
        <u />
        <u />
        <u />
        <u />
      </span>
    </>
  ),
  (
    <>
      <small>Job record</small>
      <b>Flat tyre, fixed</b>
      <span className="tr">
        <i>6:04<em>Asked</em></i>
        <i>6:13<em>Arrived</em></i>
        <i>6:31<em>Done</em></i>
      </span>
    </>
  ),
  (
    <>
      <small>The bill</small>
      <b>{total || "Shown in full"}</b>
      <span>Every line of it, sent to you</span>
    </>
  ),
];

const connection = (ui: Ui, total: string) => (
  <div className="cn" data-cn>
    <canvas className="cl" data-cl aria-hidden="true" />
    <span className="cg" style={{ ...place(706, 296), width: `${(560 / 13.92).toFixed(3)}%` }}>
      <img src={picture("eng.webp")} alt="The Intelligent Dispatch Engine" />
      <canvas data-cgl aria-hidden="true" />
    </span>
    <p className="cgt" style={place(706, 596)}>
      <b>The ResQNow network</b>
      <span>Technicians, tow trucks and live tracking</span>
    </p>
    {DOORS.map((d, i) => (
      <button key={i} type="button" className="cd" data-cd={i} style={place(160, IN_AT[i])}>
        {DOOR_PICTURES[i](tint(ui))}
        <span className="tx2">
          <b>{d[0]}</b>
          <small>{d[1]}</small>
        </span>
      </button>
    ))}
    {results(total).map((o, i) => <div key={i} className="cr" data-cr style={place(1236, OUT_AT[i])}>{o}</div>)}
  </div>
);

const coverScreen = (ui: Ui) => (
  <div className="cb rl2">
    <div className="cbt2">
      <span className="brandlogo dk" style={{ color: "#0B1228" }}>Your logo</span>
      <b>Your cover is active</b>
      <span className="vis">{VISITS[ui.state.vs] - 1} of {VISITS[ui.state.vs]} visits left this year</span>
    </div>
    <div className="rls">
      {COVERED.map((s, i) => (
        <div key={i} className={`rlw ${ui.on(`s${i}`, 1)}`}>
          <img src={picture(`i-${s[0]}.webp`)} alt="" />
          <span>
            <b>{s[1]}</b>
            <small>{ui.is(`s${i}`, 0) ? "Price shown first" : i ? "No charge to you" : `Free up to ${DISTANCES[ui.state.tw]} km`}</small>
          </span>
          <em>
            <i className="y">Covered</i>
            <i className="n">You pay</i>
          </em>
        </div>
      ))}
    </div>
    <span className="cbb" style={{ background: "#162249" }}>Get help now</span>
    <small>Help by ResQNow</small>
  </div>
);

const rules = (ui: Ui) => (
  <div className="rul" data-rul>
    <div className="rc">
      <b className="h3">Your cover</b>
      <fieldset>
        <legend>What it includes</legend>
        <div className="pills">{COVERED.map((s, i) => <button key={i} type="button" className={ui.on(`s${i}`, 1)} aria-pressed={ui.is(`s${i}`, 1)} onClick={ui.set(`s${i}`, ui.is(`s${i}`, 1) ? 0 : 1)}>{s[1]}</button>)}</div>
      </fieldset>
      <fieldset>
        <legend>Free towing distance</legend>
        <div className="sgx">
          {DISTANCES.map((k, i) => <button key={i} type="button" className={ui.on("tw", i)} aria-pressed={ui.is("tw", i)} onClick={ui.set("tw", i)}>{k} km</button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend>Visits in a year</legend>
        <div className="sgx">{VISITS.map((k, i) => <button key={i} type="button" className={ui.on("vs", i)} aria-pressed={ui.is("vs", i)} onClick={ui.set("vs", i)}>{k}</button>)}</div>
      </fieldset>
    </div>
    <div className="rp">{phone(330, coverScreen(ui), { c: "#0B1228" })}</div>
  </div>
);

/* A brand’s car stops: fixed there, or taken home */
const workshop = (
  <svg className="shd" viewBox="0 0 300 250" aria-hidden="true">
    <path className="fl2" d="M14 248V92L150 40l136 52v156z" />
    <path d="M14 248V92L150 40l136 52v156M2 97L150 40l148 57" />
    {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} className="th" d={`M58 ${132 + i * 19}H242`} />)}
    <path d="M58 248V114H242V248" />
    <rect className="sg" x="82" y="68" width="136" height="32" rx="8" />
    <text x="150" y="90" textAnchor="middle" fill="#fff" fontSize="17" fontWeight="600" fontFamily="Archivo">Your brand</text>
  </svg>
);

const twoWays = (ui: Ui) => (
  <>
    <div className="fk" data-fk>
      <div className={`fka ${ui.on("d", 0)}`}>
        <img className="k1" src={picture("v-ev.webp")} alt="An electric car at the roadside" />
        <img className="k2" src={picture("v-bike.webp")} alt="The technician’s bike beside it" />
      </div>
      <div className={`fka ${ui.on("d", 1)}`}>
        {workshop}
        <div className="ktw">
          <img src={picture("v-ev.webp")} alt="" />
          <img src={picture("v-tow.webp")} alt="The same car on a recovery truck, at your service centre" />
        </div>
      </div>
    </div>
    <div className="sgx big">
      {["Fixed where it stopped", "Taken to your workshop"].map((t, i) => (
        <button key={i} type="button" className={ui.on("d", i)} aria-pressed={ui.is("d", i)} onClick={ui.set("d", i)}>{t}</button>
      ))}
    </div>
    <div className="stk ftx">
      <p className={`p ${ui.on("d", 0)}`}>A flat tyre, an empty battery, no charge left. A technician sorts it out on the spot, and the owner drives on.</p>
      <p className={`p ${ui.on("d", 1)}`}>When it needs a workshop, a recovery truck takes it to your nearest service centre. The record travels with it.</p>
    </div>
  </>
);

const reasons = (
  <div className="wb" data-wb>
    {REASONS.map((w, i) => (
      <div key={i}>
        <span>{w[0]}</span>
        <i><u className={i ? "" : "r"} style={{ width: `${(w[1] as number) / 41 * 100}%` }} /></i>
        <b>{w[1]}</b>
      </div>
    ))}
  </div>
);

const ways = (color: string) => [
  [
    "A link or a phone line",
    "Put our link in your messages, or have your helpline pass the case to us. Good for a first step.",
    (
      <>
        <div className="msg3">
          <p>Need help on the road? Your cover includes it.<br /><b>Tap here for help</b></p>
          <small>From your brand, 6:02 pm</small>
        </div>
        <div className="msg4">
          <span className="mh2">{[.3, .6, .95, .5, .8, .4, 1, .55, .7, .35].map((h, i) => <i key={i} style={{ height: `${h * 100}%` }} />)}</span>
          <div>
            <b>Passed on by your helpline</b>
            <small>Car won’t start, Avinashi Road</small>
          </div>
        </div>
      </>
    ),
  ],
  [
    "Inside your app",
    "The help button, the live map and the rating, in your colours. Your customers never leave you.",
    (
      <div className="wph">{phone(248, <BrandTrack color={color} />, { c: "#fff" })}</div>
    ),
  ],
  [
    "Your system to ours",
    "Your call centre software sends the case, and every update comes back to the same screen.",
    (
      <div className="sq">
        <div className="sqh">
          <b>Your system</b>
          <b>ResQNow</b>
        </div>
        {[["r", "Help needed, Avinashi Road"], ["l", "Technician on the way, 9 min"], ["l", "Arrived"], ["l", "Fixed. Job record attached"]].map((m, i) => (
          <div key={i} className={m[0]}>
            <span>{m[1]}</span>
            <i />
          </div>
        ))}
      </div>
    ),
  ],
];

export default function InsuranceAndBrands() {
  const ui = useStage(insuranceAndBrands, { a: 1, tw: 1, vs: 1, s0: 1, s1: 1, s2: 1, s3: 1, s4: 0 });
  const { cityNames, nextCities } = useSite();
  const { total } = useExampleBill();
  const color = colourOf(ui);
  return (
    <Page name="connect" ui={ui} title="ResQNow for insurers and vehicle brands">
      <section className="co1 full">
        <div className="pn gd">
          <div className="hdx">
            <h1 className="h1" data-line>{rise("Your roadside assistance, powered by ResQNow")}</h1>
            <div data-in="2">
              <p className="lead">You promise help on the road. Our network and our Intelligent Dispatch Engine deliver it, under your name.</p>
              <div className="acts">
                <Link className="btn" to={to.contact}>Talk to us</Link>
                <Link className="btn o" to="#ways">See how it connects</Link>
              </div>
            </div>
          </div>
          {connection(ui, total)}
        </div>
      </section>
      <div style={{ height: 20 }} />
      <section className="full" id="insurance">
        <div className="pn ins">
          <div className="top">
            <h2 className="h2" data-line>{rise("Insurance: your cover decides, our help follows it")}</h2>
            <p className="lead" data-in="1">You set what the policy includes. The policyholder sees it on their phone before they ask. Try changing it.</p>
          </div>
          {rules(ui)}
          <p className="sm" style={{ textAlign: "center", marginTop: 20 }}>A concept with example cover</p>
        </div>
      </section>
      <section className="sec" style={{ paddingBottom: 120 }}>
        <div className="w inq" data-inq>
          <div>
            <h2 className="h2" data-line>{rise("Every job arrives with its own proof")}</h2>
            <ul className="acc">
              {PROOF.map((q, i) => (
                <li key={i}>
                  <button type="button" className={ui.on("c", i)} aria-pressed={ui.is("c", i)} onClick={ui.set("c", i)}>
                    <b className="h3">{q[0]}</b>
                    <small><span>{q[1]}</span></small>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <JobRecord open={ui.state.c} />
        </div>
      </section>
      <section className="oem" id="brands">
        <div className="w">
          <div className="g">
            <div className="pn">
              {phone(344, (
                <div className="cbs" data-cbs>{[<BrandAsk color={color} />, <BrandTrack color={color} />, <BrandDone color={color} />].map((screen, i) => <div key={i} className={`ly2 ${ui.on("b", i)}`}>{screen}</div>)}</div>
              ), { c: "#fff" })}
              <p className="sm cap">A concept, in any brand’s colours</p>
            </div>
            <div data-oem>
              <h2 className="h2" data-line>{rise("Vehicle brands: roadside help in your own name")}</h2>
              <p className="lead" style={{ marginTop: 22 }} data-in="1">When a vehicle stops, its owner thinks of the brand first. Your own roadside assistance makes that moment go well.</p>
              <ol className="acc">
                {OWNER.map((o, i) => (
                  <li key={i}>
                    <button type="button" className={ui.on("b", i)} aria-pressed={ui.is("b", i)} onClick={ui.set("b", i)}>
                      <i>{i + 1}</i>
                      <span>
                        <b className="h3">{o[0]}</b>
                        <small>{o[1]}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              <div className="sw" role="group" aria-label="Brand colour">
                {BRAND_COLOURS.map((c, i) => <button key={i} type="button" className={ui.on("a", i)} aria-pressed={ui.is("a", i)} aria-label={c[1]} onClick={ui.set("a", i)} style={{ backgroundColor: c[0] }} />)}
                <span className="sm">Try a colour</span>
              </div>
            </div>
          </div>
        </div>
      </section>
      <div style={{ height: 72 }} />
      <section className="full">
        <div className="two5" style={{ marginTop: 0 }}>
          <div className="pn">
            <b className="h3">Every owner ends up in the right place</b>
            {twoWays(ui)}
          </div>
          <div className="pn">
            <b className="h3">You learn what stops your vehicles</b>
            <p className="p" style={{ marginTop: 12 }}>Each job adds to one clear picture, by model and by month.</p>
            {reasons}
            <p className="sm" style={{ marginTop: 28 }}>Out of 100 breakdowns. Example figures</p>
          </div>
        </div>
      </section>
      <section className="sec" id="ways">
        <div className="w">
          <div className="top">
            <h2 className="h2" data-line>{rise("Three ways to connect")}</h2>
            <p className="lead" data-in="1">Start small and go deeper when you are ready. We set it up with you.</p>
          </div>
          <ol className="w3">
            {ways(color).map((s, i) => (
              <li key={i} data-in={i}>
                <b className="h3">{s[0]}</b>
                <p className="p">{s[1]}</p>
                <div className="vz">{s[2]}</div>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="full">
        <div className="wdo">
          {WHO.map((w, i) => (
            <div key={i} className={i ? "us" : ""} data-in={i}>
              <b className="h3">{w[0]}</b>
              <ul>{w[1].map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>
      <section className="sec">
        <div className="w">
          <div className="top">
            <h2 className="h2" data-line>{rise("Good questions to ask us")}</h2>
            <div className="acts" style={{ justifySelf: "end" }}><Link className="btn" to={to.contact}>Ask us anything</Link></div>
          </div>
          <div className="fq">
            {questions(cityNames, nextCities).map((f, i) => (
              <div key={i} data-in={i % 3}>
                <b>{f[0]}</b>
                <p className="p">{f[1]}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </Page>
  );
}
