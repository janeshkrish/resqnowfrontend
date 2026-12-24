import { useEffect, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";

import "./styles/company.css";
import "./styles/login.css";
import { useFit } from "./fit";
import { loadCompanyFonts } from "./fonts";
import { fx, go, mark, phone, scr } from "./kit";
import { useStage } from "./motion/stage";
import { Page } from "./Page";
import { to } from "./paths";

/** Everything about getting in is drawn in this frame: what an account is for on the left, the form on the right. */
export function SignInFrame({ title, testId, children }: { title: string; testId: string; children: ReactNode }) {
  const ui = useStage();
  const zoom = useFit();
  useEffect(loadCompanyFonts, []);
  return (
    <div className="cz-site" style={{ "--cz-fit": zoom } as CSSProperties}>
      <Page name="login" ui={ui} title={title}>
        <div className="lgn" data-testid={testId}>
          <div className="sd1 gd">
            {fx("top")}
            <Link to={to.home} aria-label="ResQNow home">{mark()}</Link>
            <h2 className="h2">Everything you drive, in one place</h2>
            <p className="lead">Save a vehicle once, follow every request, and keep every bill.</p>
            {phone(320, scr("home", "The ResQNow home screen"))}
          </div>
          <main className="lgf">
            <div className="tpb">{go("Back to the website", to.home)}</div>
            <div className="mid">{children}</div>
            <div className="ends"><Link className="lnk" to={to.technicianLogin}>Technician login</Link><Link className="lnk" to={to.contact}>Need a hand?</Link></div>
          </main>
        </div>
      </Page>
    </div>
  );
}
/** The words under every way in. */
export const Agreement = () => <p className="sm">By continuing you agree to the <Link to={to.terms}>Terms of service</Link> and the <Link to={to.privacy}>Privacy policy</Link>.</p>;
