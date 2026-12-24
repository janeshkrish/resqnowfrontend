import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";

import { useTheme } from "@/components/item-providers/ThemeProvider";
import { fx, openOnPhone, phone, rise, scr } from "./kit";
import type { Ui } from "./motion/stage";
import { to } from "./paths";
import { useSite } from "./site";

type PageProps = { name: string; ui: Ui; title: string; /** Fine lines behind the top of the page, for pages without their own opening picture. */ sky?: boolean; children: ReactNode };

/** One page of the website. A link that ends in #something goes to that part of the page. */
export function Page({ name, ui, title, sky = false, children }: PageProps) {
  const { hash } = useLocation();
  const { holdLight } = useTheme();
  useEffect(() => { holdLight(true); return () => holdLight(false); }, [holdLight]);
  useEffect(() => {
    const before = document.title;
    document.title = title;
    return () => { document.title = before; };
  }, [title]);
  useEffect(() => {
    if (!hash) return;
    // The page has just been fetched, so its parts are there only now.
    const frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: hash === "#app" ? "center" : "start" }));
    return () => cancelAnimationFrame(frame);
  }, [hash]);
  return (
    <div className={`cz cz-page pg-${name}`} ref={ui.root} data-testid={`company-${name}`}>
      {sky ? <div className="skyp"><div>{fx("top")}</div></div> : null}
      {children}
    </div>
  );
}

/** The panel every page ends with: the app on a phone, and the code that opens it. */
export function GetTheApp({ title = "Keep ResQNow with you", text, screen = "home" }: { title?: string; text?: string; screen?: string }) {
  const { playStoreUrl } = useSite();
  const store = playStoreUrl ? "Open it on your phone before you need it. It is on Google Play, and it runs in the browser too." : "Open it on your phone before you need it. It runs in the browser today, and it is launching soon on Google Play.";
  return (
    <section className="end full" id="app">
      <div className="pn">
        <div className="tx">
          <h2 className="h2" data-line>{rise(title)}</h2>
          <p className="lead" data-in="1">{text ?? store}</p>
          <div className="acts" data-in="2">
            {playStoreUrl ? <a className="btn" href={playStoreUrl} target="_blank" rel="noopener noreferrer">Get it on Google Play</a> : <Link className="btn" to={to.contact}>Talk to us</Link>}
            <Link className="btn o" to={to.platform}>See how it works</Link>
          </div>
        </div>
        <div className="rt" data-in="1">{phone(330, scr(screen, "The ResQNow app"))}{openOnPhone}</div>
      </div>
    </section>
  );
}
