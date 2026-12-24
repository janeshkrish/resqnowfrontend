import { Fragment } from "react";

import { line, street } from "./data/shapes";
import { mark, picture, ride } from "./kit";
import { useExampleBill } from "./site";

/* How roadside help looks inside a vehicle brand’s own app, and the record every job leaves behind. */
const tint = (color: string) => ({ backgroundColor: color });
const star = (
  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.6 9.4l6.5-.8z" /></svg>
);

export const BrandAsk = ({ color }: { color: string }) => (
  <div className="cb">
    <div className="chd" style={tint(color)}>
      <span className="brandlogo">Your logo</span>
      <b>Your car has stopped? Help is close.</b>
    </div>
    <img className="cbv" src={picture("v-ev.webp")} alt="" />
    <div className="cbg">
      {[["ev-charging", "Charge"], ["flat-tire", "Flat tyre"], ["towing", "Towing"], ["battery", "Battery"]].map(([k, t], i) => (
        <span key={i}>
          {t}
          <img src={picture(`i-${k}.webp`)} alt="" />
        </span>
      ))}
    </div>
    <span className="cbb" style={tint(color)}>Get help now</span>
    <small>Help by ResQNow</small>
  </div>
);

export const BrandTrack = ({ color }: { color: string }) => (
  <div className="cb" data-rides>
    {ride()}
    <div className="cbt" style={tint(color)}>
      <span className="brandlogo">Your logo</span>
      <b>Help is on the way</b>
    </div>
  </div>
);

export const BrandDone = ({ color }: { color: string }) => (
  <div className="cb c3">
    <div className="cbt" style={tint(color)}>
      <span className="brandlogo">Your logo</span>
      <b>All done</b>
    </div>
    <img className="c3v" src={picture("v-ev.webp")} alt="" />
    <h4>Your car is moving again</h4>
    <p>How was the help?</p>
    <div className="c3s" style={{ color }}>{[1, 2, 3, 4, 5].map((n) => <Fragment key={n}>{star}</Fragment>)}</div>
    <div className="c3c">
      <b>Next, a quick check-up</b>
      <span>Your service centre is 3 km away</span>
      <span className="cbb" style={tint(color)}>Book a visit</span>
    </div>
    <small>Help by ResQNow</small>
  </div>
);

export const JobRecord = ({ open = 0 }: { open?: number }) => {
  const bill = useExampleBill();
  const on = (row: number) => (row === open ? "on" : "");
  return (
  <div className="doc" data-doc>
    <div className="dh">
      <div>
        <b className="h3">Job record</b>
        <p className="sm">Hyundai Creta, TN 37 CK 4521. An example</p>
      </div>
      {mark()}
    </div>
    <div className={`dr ${on(0)}`}>
      <small>When</small>
      <ol className="tm">
        {[["6:04 pm", "Asked"], ["6:13 pm", "Arrived"], ["6:31 pm", "Finished"]].map((t, i) => (
          <li key={i}>
            <b>{t[0]}</b>
            <span>{t[1]}</span>
          </li>
        ))}
      </ol>
    </div>
    <div className={`dr ${on(1)}`}>
      <small>Where</small>
      <div>
        <b>Avinashi Road, Peelamedu, Coimbatore</b>
        <div className="dm">
          <div>
            <img src={picture("fine-track.webp")} alt="" />
            <svg viewBox={`0 0 ${street.size.track.join(" ")}`}><path data-dr pathLength="1" d={line(street.track)} /></svg>
          </div>
        </div>
      </div>
    </div>
    <div className={`dr ${on(2)}`}>
      <small>Who</small>
      <div>
        <b>Arun Kumar</b>
        <span>Verified technician, 4.8 rating, 38 jobs</span>
      </div>
    </div>
    <div className={`dr ${on(3)}`}>
      <small>What</small>
      <div className="wt">
        <img src={picture("i-flat-tire.webp")} alt="" />
        <div>
          <b>Back left tyre was flat</b>
          <span>Spare wheel fitted at the roadside</span>
        </div>
      </div>
    </div>
    <div className={`dr ${on(4)}`}>
      <small>Cost</small>
      <dl>
        <div>
          <dt>Technician charge</dt>
          <dd>{bill.charge}</dd>
        </div>
        <div>
          <dt>Platform fee</dt>
          <dd>{bill.fee}</dd>
        </div>
        <div className="tt2">
          <dt>Paid online</dt>
          <dd>{bill.total}</dd>
        </div>
      </dl>
    </div>
  </div>
);
};
