import { Link } from "react-router-dom";

import "../styles/contact.css";
import { ContactForm } from "../ContactForm";
import { ic, rise } from "../kit";
import { useStage } from "../motion/stage";
import { GetTheApp, Page } from "../Page";
import { to } from "../paths";
import { listOf, useSite } from "../site";

const common = (cities: string[], next: string[], onGooglePlay: boolean): Array<[question: string, answer: string]> => [
  ["How do I ask for help?", "Open www.resqnow.org on your phone, then say what happened or tap your answers. It takes about a minute."],
  ["What will it cost?", "You see where the price starts before you send the request, and every line of the bill before you pay. Online or cash, after the work is done."],
  ["Which vehicles do you help?", "Two-wheelers, cars, commercial vehicles and electric vehicles."],
  ["Where do you work?", [cities.length ? `In ${listOf(cities)} today.` : "Open ResQNow and it tells you for the place you are in.", next.length ? `${listOf(next)} ${next.length > 1 ? "are" : "is"} next.` : ""].join(" ").trim()],
  ["Is there an app to install?", onGooglePlay ? "Yes, on Google Play. It also works in any phone’s browser, with nothing to install." : "It works in any phone’s browser now, with nothing to install. It is launching soon on Google Play."],
  ["I repair vehicles. How do I join?", "Send us four details on the Technicians page, and we call you back."],
];

export default function Contact() {
  const ui = useStage(undefined, { q: 0 });
  const { email, address, cityNames, nextCities, playStoreUrl } = useSite();
  const questions = common(cityNames, nextCities, !!playStoreUrl);
  return (
    <Page name="contact" ui={ui} title="Contact ResQNow" sky>
      <section className="ct1">
        <div className="w"><h1 className="h1" data-line>{rise("Talk to the people who build it")}</h1></div>
        <div className="w g">
          <div className="ways">
            {email ? (
              <a href={`mailto:${email}`}>
                <span className="sm">Write</span>
                <b>{email}</b>
              </a>
            ) : null}
            {address ? <div><span className="sm">Visit</span><b>{address}</b></div> : null}
            <div>
              <span className="sm">Help on the road</span>
              <b>Day and night</b>
            </div>
            <Link to={to.ask}>
              <span className="sm">Stranded right now?</span>
              <b>Ask for help here</b>
            </Link>
          </div>
          <ContactForm />
        </div>
      </section>
      <section className="sec">
        <div className="w fqs">
          <h2 className="h2" data-line>{rise("Common questions")}</h2>
          <ul className="faq">
            {questions.map((q, i) => (
              <li key={i} className={ui.on("q", i)}>
                <button type="button" aria-expanded={ui.is("q", i)} onClick={ui.set("q", i)}>{q[0]}{ic("down")}</button>
                <div className="bd"><div><p className="p">{q[1]}</p></div></div>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <GetTheApp />
    </Page>
  );
}
