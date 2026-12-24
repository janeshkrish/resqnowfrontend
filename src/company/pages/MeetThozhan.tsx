import { Fragment, type ReactNode } from "react";

import "../styles/thozhan.css";
import { fx, ic, mark, phone, picture, ride, rise, scr, way } from "../kit";
import { meetThozhan } from "../motion/meetThozhan";
import { useStage } from "../motion/stage";
import { GetTheApp, Page } from "../Page";
import { usePrices } from "../site";

/* The film is drawn 1312 by 738 and scaled to the page. */
const CHAPTERS = [["Meet Thozhan", 0], ["Hears you", 4.8], ["Understands", 11], ["Fills the request", 17], ["You send it", 23.4], ["Help sets off", 28.4]];
const SPELLINGS = ["puncture", "பஞ்சர்", "puncher", "punjar", "pancher", "panchar"];
const SENTENCES = ["En car tyre puncture aagiduchu", "என் கார் டயர் பஞ்சர் ஆயிடுச்சு", "My car has a flat tyre"];
/** Today's price, as everywhere on the website. */
function StartingPrice() {
  const amount = usePrices("car").amount("flat-tire");
  return <>{amount ? `Starts from ${amount}` : "Shown before you send"}</>;
}
const ROWS: Array<[name: string, value: ReactNode, top: number, height: number]> = [
  ["Problem and vehicle", "Puncture, Hyundai Creta", 190, 60],
  ["Details", "Tubeless, back left tyre", 250, 70],
  ["Place", "Avinashi Road, Peelamedu", 321, 51],
  ["Price", <StartingPrice key="price" />, 373, 45],
];
const yOf = (y: number, h: number) => 19 + 9.1 + (y + h / 2) * .8026;
const split = (sentence: string) => sentence.split(" ").map((word, i) => <Fragment key={i}><span className="cw2"><i>{word}</i></span>{" "}</Fragment>);
const film = (
  <div className="film" data-film>
    <div className="stage" data-f="stage">
      <div className="in" data-f="in">
        <div className="fl" data-f="floor" />
        <div className="s1" data-f="s1">
          <b lang="ta" data-f="ta">தோழன்</b>
          <span data-f="t1">Thozhan. Tamil for friend.</span>
        </div>
        <div className="s2" data-f="s2">
          {SENTENCES.map((s, i) => <p key={i} className="ln2" data-f={`l${i}`} lang={i === 1 ? "ta" : undefined}>{split(s)}</p>)}
          <svg viewBox="0 0 700 150" width="700" height="150">
            <path data-f="wv" d="" />
            <path data-f="wv2" d="" />
          </svg>
          <span className="cap" data-f="c2">Tamil, English, or both in one breath</span>
        </div>
        <div className="orb back" data-f="obk">{SPELLINGS.map((r, i) => <b key={i} data-o={i}>{r}</b>)}</div>
        <div className="tzh" data-f="tz">
          <i data-f="sh" />
          <canvas data-f="cv" />
          <img data-f="fb" src={picture("tz-idle.webp")} alt="" />
        </div>
        <div className="orb" data-f="ofr">{SPELLINGS.map((r, i) => <b key={i} data-o={i}>{r}</b>)}</div>
        <h3 className="tt" data-f="t3">However you say it,<br />it understands</h3>
        <div className="fc" data-f="fc">
          <img src={picture("i-flat-tire.webp")} alt="" />
          <span><small>Understood as</small>Flat tyre</span>
        </div>
        <div className="rw" data-f="rw">
          {ROWS.map((r, i) => (
            <p key={i} data-r={i} style={{ top: 300 + i * 98 }}>
              <small>{r[0]}</small>
              {r[1]}
            </p>
          ))}
          <svg viewBox="0 0 1312 738">
            {ROWS.map((r, i) => <path key={i} data-l={i} pathLength="1" d={`M470 ${338 + i * 98}C640 ${338 + i * 98} 690 ${yOf(r[2], r[3])} 872 ${yOf(r[2], r[3])}`} />)}
          </svg>
        </div>
        <h3 className="tt" data-f="t4">It fills the form<br />and asks only<br />what is missing</h3>
        <div className="fp" data-f="fp">
          {phone(331, (
            <>
              {scr("talkend")}
              {ROWS.map((r, i) => <u key={i} data-c={i} style={{ top: r[2], height: r[3] }} />)}
              <div className="sld">
                <s data-f="sf" />
                <span data-f="stx">Slide to find technician</span>
                <b data-f="kn"><svg viewBox="0 0 24 24"><path d="M6 6l6 6-6 6M12.5 6l6 6-6 6" /></svg></b>
                <em data-f="ok">Sent</em>
              </div>
              <div className="ovl" data-f="ov">{ride()}</div>
            </>
          ))}
        </div>
        <h3 className="tt" data-f="t5">Nothing is sent<br />until you slide</h3>
        <div className="cty" data-f="cty">
          <div className="cm">{way()}</div>
          <h3 className="tt" data-f="t6">And help<br />is on its way</h3>
        </div>
        <div className="ec" data-f="ec">
          <h3 data-f="t7">Say it once.<br />Thozhan does<br />the rest.</h3>
          <span data-f="wm">{mark()}</span>
        </div>
      </div>
      <button type="button" className="bigp" data-f="big" aria-label="Play or pause the film">{ic("play")}</button>
    </div>
    <div className="chs">
      <button type="button" className="pp" data-f="pp" data-on="1" aria-label="Play or pause">
        <span data-a>{ic("pause")}</span>
        <span data-b>{ic("play")}</span>
      </button>
      <ol>
        {CHAPTERS.map((c, i) => (
          <li key={i}>
            <button type="button" data-ch={i}>
              <i><u data-b={i} /></i>
              {c[0]}
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="pp" data-f="ag" aria-label="Start again">{ic("again")}</button>
    </div>
  </div>
);

/* What people really say. */
const WORDS = [
  "puncture",
  "puncher",
  "punjar",
  "pancher",
  "panchar",
  "pancharu",
  "punchar",
  "panjar",
  "பஞ்சர்",
  "பஞ்ச்சர்",
  "tyre la kaathu illa",
  "back tyre flat",
];
const H = 620, y = (i: number) => 26 + i * (H - 52) / (WORDS.length - 1);
const conv = (
  <div className="cvr" data-cv>
    <ul>{WORDS.map((s, i) => <li key={i} style={{ top: +y(i).toFixed(1) }}>{s}</li>)}</ul>
    <svg viewBox={`0 0 700 ${H}`} preserveAspectRatio="none">
      {WORDS.map((_, i) => <path key={i} pathLength="1" d={`M0 ${y(i).toFixed(1)}C300 ${y(i).toFixed(1)} 340 ${H / 2} 700 ${H / 2}`} />)}
    </svg>
    <div className="res">
      <img src={picture("i-flat-tire.webp")} alt="" />
      <span>
        <small className="sm">One request</small>
        <b>Flat tyre</b>
      </span>
    </div>
  </div>
);

/* A noisy road, and the two words that stand out of it. */
const noise = (a: number, b: number, amp: number, seed: number) => { let d = "", s = seed; for (let x = a; x <= b; x += 3) { s = (s * 16807) % 2147483647; const r = s / 2147483647 - .5; d += (x === a ? "M" : "L") + x + " " + (160 + r * amp * (0.35 + .65 * Math.abs(Math.sin(x / 37)))).toFixed(1); } return d; };
const wakeWords = (() => { let d = ""; for (let x = 812; x <= 1092; x += 2) { const u = (x - 812) / 280; const e = Math.max(0, Math.sin(Math.PI * Math.min(1, u * 3.1))) * (u < .32 ? .8 : 0) + (u >= .32 ? Math.abs(Math.sin(Math.PI * (u - .32) / .68 * 2)) : 0); d += (x === 812 ? "M" : "L") + x + " " + (160 + Math.sin(x * 1.15) * 128 * e).toFixed(1); } return d; })();

export default function MeetThozhan() {
  const ui = useStage(meetThozhan);
  return (
    <Page name="thozhan" ui={ui} title="ResQNow-Thozhan, the voice of ResQNow">
      <section className="thx">
        <div className="full"><div className="pn thp gd">{fx("top")}{film}</div></div>
        <div className="w">
          <div className="hh">
            <h1 className="h1" style={{ maxWidth: 900 }} data-line>{rise("Technology that speaks your language")}</h1>
            <p className="lead" style={{ maxWidth: 340 }} data-in="2">Meet ResQNow-Thozhan, the voice that turns one sentence into help on the road.</p>
          </div>
        </div>
      </section>
      <section className="sec">
        <div className="w">
          <h2 className="h2" style={{ maxWidth: 800 }} data-line>{rise("However you say it, it understands")}</h2>
          <p className="lead" style={{ marginTop: 22 }} data-in="1">Nobody says puncture the way a form spells it. We taught Thozhan the words people really use on Tamil Nadu’s roads.</p>
          {conv}
        </div>
      </section>
      <section className="full">
        <div className="pn ask">
          <div className="g">
            <div>
              <h2 className="h2" data-line>{rise("It asks only what you missed")}</h2>
              <ul className="tk">
                <li>
                  <span>You</span>
                  <b className="t">En car back left tyre puncture aagiduchu</b>
                </li>
                <li><span>Thozhan</span>Aiyo, puncture-aa! Unga Creta thaana?</li>
                <li>
                  <span>You</span>
                  <b className="t">Aamaa</b>
                </li>
                <li><span>Thozhan</span>Sari. Tube tyre-aa, tubeless-aa?</li>
                <li>
                  <span>You</span>
                  <b className="t">Tubeless</b>
                </li>
              </ul>
              <p className="p" style={{ marginTop: 26, maxWidth: 420 }}>Say it all in one go and there is nothing left to ask. Your garage and your location fill themselves in.</p>
            </div>
            <div className="rt">
              {phone(326, scr("talk1", "Thozhan has understood car and puncture, and asks which tyre"), { st: { left: 0, top: 0 } })}{phone(326, scr("talkend", "Every answer filled in, ready to check"), { st: { right: 0, top: 56 } })}
            </div>
          </div>
        </div>
      </section>
      <section className="wake sec">
        <div className="w">
          <div className="hh">
            <h2 className="h2" data-line>{rise("Hey ResQNow.<br>Hands on the wheel.")}</h2>
            <p className="lead" data-in="1">Say it and start talking, even with the radio on. There is nothing to press.</p>
          </div>
          <div className="wk" data-wk style={{ marginTop: 104 }}>
            <svg viewBox="0 0 1312 320" preserveAspectRatio="none">
              <path pathLength="1" d={noise(0, 760, 120, 77)} />
              <path className="hot" pathLength="1" d={wakeWords} />
              <path pathLength="1" d={noise(1110, 1312, 70, 991)} />
            </svg>
            <span className="tg" style={{ left: "61.5%", width: "22.2%" }}><b>“Hey ResQNow”</b></span>
            <span className="no" style={{ left: 0 }}>Traffic, radio, other people talking</span>
            <span className="no" style={{ left: "61.5%", color: "var(--red)", fontWeight: 600 }}>Thozhan wakes</span>
          </div>
        </div>
      </section>
      <section className="sec" style={{ paddingTop: 40 }}>
        <div className="w">
          <h2 className="h2" style={{ maxWidth: 760 }} data-line>{rise("You stay in charge, from first word to last")}</h2>
          <ul className="rul">
            <li data-in="0">
              <b className="h3">Read back to you</b>
              <p className="p">Every detail is shown and spoken before anything happens.</p>
            </li>
            <li data-in="1">
              <b className="h3">Change it with a tap</b>
              <p className="p">Wrong tyre, wrong place? Touch the line and put it right.</p>
            </li>
            <li data-in="2">
              <b className="h3">Sent only when you slide</b>
              <p className="p">No request leaves your phone by accident, or by a misheard word.</p>
            </li>
          </ul>
        </div>
      </section>
      <GetTheApp title="Say it once, next time you need it" />
    </Page>
  );
}
