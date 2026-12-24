import { Link } from "react-router-dom";

import "../styles/legal.css";
import { ANALYTICS_NOTE, PRIVACY, PRIVACY_UPDATED, TERMS, TERMS_UPDATED, type LegalSection } from "@/lib/legalText";
import { rise } from "../kit";
import { useStage } from "../motion/stage";
import { Page } from "../Page";
import { to } from "../paths";
import { useSite } from "../site";

const KEPT = /^(ResQNow|Thozhan|Android)/;
/** Headings are written like sentences here: "Information we collect". */
const sentence = (title: string) => title.replace(/ & /g, " and ").replace(/(\s|-)([A-Z][a-z]\w*)/g, (all, gap, word) => (KEPT.test(word) ? all : gap + word.toLowerCase()));

function Legal({ title, note, sections }: { title: string; note: string; sections: LegalSection[] }) {
  const ui = useStage();
  const { email, address } = useSite();
  const id = (section: LegalSection, i: number) => section.id ?? `part-${i + 1}`;
  return (
    <Page name="legal" ui={ui} title={`${title}, ResQNow`} sky>
      <section className="le">
        <div className="w">
          <h1 className="h1" data-line>{rise(title)}</h1>
          <p className="lead" style={{ marginTop: 18 }}>{note}</p>
          <div className="g">
            <nav className="toc" aria-label="On this page">{sections.map((section, i) => <Link key={i} to={`#${id(section, i)}`}>{sentence(section.title)}</Link>)}</nav>
            <div className="tx9">
              {sections.map((section, i) => (
                <article key={i} id={id(section, i)}>
                  <h2>{sentence(section.title)}</h2>
                  {section.text ? <p>{section.text}</p> : null}
                  {section.link ? <p>{section.link.before} <Link to={section.link.to}>{section.link.name}</Link>{section.link.after}</p> : null}
                  {section.points ? <ul>{section.points.map((point) => <li key={point.text}>{point.name ? <b>{point.name}: </b> : null}{point.text}</li>)}</ul> : null}
                  {i === sections.length - 1 ? (
                    <p>
                      {address ? <><b>ResQNow, {address}</b><br /></> : null}
                      {email ? <a href={`mailto:${email}`}>{email}</a> : <Link to={to.contact}>Write to us</Link>}
                    </p>
                  ) : null}
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>
    </Page>
  );
}
export const PrivacyPolicy = () => <Legal title="Privacy policy" note={`Last updated: ${PRIVACY_UPDATED}`} sections={[ANALYTICS_NOTE, ...PRIVACY]} />;
export const TermsOfService = () => <Legal title="Terms of service" note={`Last updated: ${TERMS_UPDATED}`} sections={TERMS} />;
