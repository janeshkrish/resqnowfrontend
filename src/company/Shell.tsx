import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";

import "./styles/company.css";
import { LoadingLine } from "@/components/loading/LoadingLine";
import PageLoading from "@/components/loading/PageLoading";
import { useAuth } from "@/contexts/AuthContext";
import { usePlansOnSale } from "@/hooks/usePricingConfig";
import { isThozhanPath } from "@/hooks/useThozhanVisit";
import { isLiveMapPath } from "@/lib/appShellRoutes";
import { Footer } from "./Footer";
import { useFit } from "./fit";
import { loadCompanyFonts } from "./fonts";
import { ic, mark, phone, picture, scr } from "./kit";
import { glass } from "./motion/header";
import { flow } from "./motion/lines";
import { Stage } from "./motion/stage";
import { to } from "./paths";
import { listOf, useSite } from "./site";

/** Pages of the app itself, which start at the top of the screen and leave room for the bar here. */
const APP_PAGE = /^\/(request-service-tracking|service-tracking|payment|service-summary|marketplace|map|job)(\/|$)/;

type Menu = "" | "platform" | "solutions" | "company" | "account";
const item = (path: string, title: string, text: string) => <Link to={path}>{title}<span>{text}</span></Link>;
const middle = { left: "50%", marginLeft: -94, top: 6 };

/** Only while the office sells a plan (T-06). */
function PlansLink() {
  return usePlansOnSale().plans.length ? <Link to={to.plans}>Subscription</Link> : null;
}

function AccountMenu({ open, toggle }: { open: boolean; toggle: () => void }) {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  if (!isAuthenticated) return <><Link to={to.login}>Log in</Link><Link className="btn" to={to.register}>Sign up</Link></>;
  const name = user?.name?.trim() || "Your account";
  const initials = name.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  return (
    <>
      <button type="button" className="av" aria-expanded={open} aria-label="Your account" onClick={toggle}>{initials}</button>
      {open ? (
        <div className="mnu rt">
          <div className="me"><b>{name}</b>{user?.email || user?.phone}</div>
          <Link to={to.requests}>My requests</Link>
          <Link to="/profile">Profile</Link>
          <Link to="/my-garage">My garage</Link>
          <PlansLink />
          <Link to="/settings">Settings</Link>
          <button type="button" onClick={async () => { await logout(); navigate(to.home); }}>Log out</button>
        </div>
      ) : null}
    </>
  );
}

/** The page before stays up until the next one is here. True when that takes longer than a blink. */
function usePageOnItsWay(pathname: string) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    let timer = 0;
    const look = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setLate(window.location.pathname !== pathname), 250);
    };
    setLate(false);
    window.addEventListener("click", look);
    window.addEventListener("popstate", look);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("click", look);
      window.removeEventListener("popstate", look);
    };
  }, [pathname]);
  return late;
}

function Header({ menu, setMenu }: { menu: Menu; setMenu: (menu: Menu) => void }) {
  const { pathname } = useLocation();
  const { cityNames } = useSite();
  const at = (...paths: string[]) => paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  const on = (...paths: string[]) => (at(...paths) ? "on" : "");
  const toggle = (name: Menu) => () => setMenu(menu === name ? "" : name);
  const group = (name: Menu, text: string, ...paths: string[]) => (
    <button type="button" className={`${menu === name ? "open" : ""} ${on(...paths)}`} aria-expanded={menu === name} onClick={toggle(name)}>{text}{ic("down")}</button>
  );
  return (
    <header className="hd" data-hd>
      <div className="bar" data-bar>
        <i className="gls" /><i className="rim" />
        <Link to={to.home} aria-label="ResQNow home">{mark()}</Link>
        <nav className="nav" aria-label="Main">
          <i className="blob" data-blob />
          <span className="dd">{group("platform", "Platform", to.platform, "/why-resqnow")}</span>
          <Link to={to.thozhan} className={on(to.thozhan)}>Thozhan</Link>
          <Link to={to.services} className={on(to.services)}>Services</Link>
          <span className="dd">
            {group("solutions", "Solutions", to.solutions, to.connect)}
            {menu === "solutions" ? (
              <div className="mnu">
                {item(to.solutions, "Drivers and fleets", "One scooter, or a yard full of trucks")}
                {item(`${to.connect}#insurance`, "Insurance", "Roadside help that comes with the policy")}
                {item(`${to.connect}#brands`, "Vehicle brands", "Roadside help in your own name")}
              </div>
            ) : null}
          </span>
          <Link to={to.technicians} className={on(to.technicians)}>Technicians</Link>
          <span className="dd">
            {group("company", "Company", to.story, to.next, to.cities, to.contact)}
            {menu === "company" ? (
              <div className="mnu">
                {item(to.story, "Our story", "Why ResQNow began, and who began it")}
                {item(to.next, "Coming soon", "AI Vehicle Health, SuperGarage, Google Play")}
                {item(to.cities, "Cities", cityNames.length ? `Live in ${listOf(cityNames)}` : "Where ResQNow works")}
                {item(to.contact, "Contact", "Write to us, or come and see us")}
              </div>
            ) : null}
          </span>
        </nav>
        <div className="rgt">
          {isLiveMapPath(pathname) ? null : <Link className="sos" to={to.sos}>SOS</Link>}
          <AccountMenu open={menu === "account"} toggle={toggle("account")} />
        </div>
        <i className="prg"><u data-prg /></i>
      </div>
      {menu === "platform" ? (
        <div className="drop">
          <div className="gr">
            <Link to={to.platform}><b>Dispatch engine</b><span className="sm">The technology behind every rescue</span><span className="im"><img src={picture("eng.webp")} alt="" style={{ width: 226, maxWidth: "none", left: "50%", top: 6, marginLeft: -113 }} /></span></Link>
            <Link to={to.thozhan}><b>Ask by voice</b><span className="sm">Speak the way you always do</span><span className="im"><img src={picture("tz-listen.webp")} alt="" style={{ width: 178, left: "50%", top: 8, marginLeft: -89 }} /></span></Link>
            <Link to={`${to.platform}#ev`}><b>EV trip check</b><span className="sm">Know if the charge will last</span><span className="im">{phone(188, scr("evtrip"), { st: middle })}</span></Link>
            <Link to={`${to.platform}#radar`}><b>Live radar</b><span className="sm">Technicians and chargers near you</span><span className="im">{phone(188, scr("radar"), { st: middle })}</span></Link>
            <Link to={`${to.solutions}#driver-links`}><b>Driver links</b><span className="sm">A truck on the job in one tap</span><span className="im">{phone(188, scr("driver"), { st: middle })}</span></Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}

/** The desktop website: the glass bar on top, a page, and the footer. The app's own pages open inside it too. */
export default function Shell() {
  const { pathname, hash } = useLocation();
  const [menu, setMenu] = useState<Menu>("");
  const root = useRef<HTMLDivElement>(null);
  const [stage] = useState(() => new Stage((update: { menu?: unknown }) => { if ("menu" in update) setMenu(""); }));
  stage.state = { menu };
  const zoom = useFit();
  const onItsWay = usePageOnItsWay(pathname);

  useEffect(loadCompanyFonts, []);
  useEffect(() => {
    stage.root = root.current;
    glass(stage);
    stage.all(".ft canvas[data-fx]").forEach((canvas) => flow(stage, canvas));
    return () => stage.unmount();
  }, [stage]);
  useEffect(() => setMenu(""), [pathname, hash]);
  // A new page opens at its top, before it is seen; without this it would open further down and glide up.
  useLayoutEffect(() => {
    if (!window.location.hash && !isThozhanPath(pathname)) window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);
  useEffect(() => { stage.rest?.(); }, [stage, pathname, menu]);

  return (
    <div ref={root} className="cz-site" style={{ "--cz-fit": zoom } as React.CSSProperties}>
      <div className="cz cz-top"><Header menu={menu} setMenu={setMenu} /></div>
      {onItsWay ? <div className="cz-going" role="status" aria-label="Opening the page"><LoadingLine /></div> : null}
      <main className={APP_PAGE.test(pathname) ? "cz-app" : undefined}>
        {/* On the first visit the header and the footer are there before the page is. */}
        <Suspense fallback={<div className="cz-wait"><PageLoading /></div>}><Outlet /></Suspense>
      </main>
      <div className="cz cz-end"><Footer /></div>
    </div>
  );
}
