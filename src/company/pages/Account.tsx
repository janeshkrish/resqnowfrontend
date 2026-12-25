import type { ComponentType } from "react";
import { Link } from "react-router-dom";

import "../styles/account.css";
import { useAuth } from "@/contexts/AuthContext";
import { usePlansOnSale } from "@/hooks/usePricingConfig";
import { Garage } from "../account/Garage";
import { Plans } from "../account/Plans";
import { Profile } from "../account/Profile";
import { Requests } from "../account/Requests";
import { Settings } from "../account/Settings";
import { useStage } from "../motion/stage";
import { Page } from "../Page";
import { to } from "../paths";

const PANES = {
  requests: { name: "My requests", path: to.requests, Pane: Requests },
  garage: { name: "My garage", path: to.garage, Pane: Garage },
  profile: { name: "Profile", path: to.profile, Pane: Profile },
  plans: { name: "Subscription", path: to.plans, Pane: Plans },
  settings: { name: "Settings", path: to.settings, Pane: Settings },
} satisfies Record<string, { name: string; path: string; Pane: ComponentType }>;
export type AccountPane = keyof typeof PANES;

/** The customer's account: a menu on the left, and one part of it at a time. Each part has its own address. */
export default function Account({ pane }: { pane: AccountPane }) {
  const ui = useStage();
  const { user } = useAuth();
  const selling = usePlansOnSale().plans.length > 0;
  const { name, Pane } = PANES[pane];
  return (
    <Page name="account" ui={ui} title={`${name}, ResQNow`} sky>
      <section className="ac">
        <div className="w">
          <div className="g">
            <nav className="sdn" aria-label="Your account">
              <p className="who2">{user?.name?.trim() || "Your account"}</p>
              {Object.entries(PANES).filter(([id]) => id !== "plans" || selling).map(([id, each]) => <Link key={id} to={each.path} className={id === pane ? "on" : undefined} aria-current={id === pane ? "page" : undefined}>{each.name}</Link>)}
              {user && !user.phone && <p className="ask">Add your mobile number so your technician can call you. <Link to={to.profile}>Add it</Link></p>}
            </nav>
            <div className="pg" data-testid={`account-${pane}`}><Pane /></div>
          </div>
        </div>
      </section>
    </Page>
  );
}
