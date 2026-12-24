import { Link } from "react-router-dom";

import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";
import msme from "../../assets/msme-logo.png";
import { fx, mark } from "./kit";
import { to } from "./paths";
import { useSite, type SocialName } from "./site";
import { useOpenApp } from "./useOpenApp";

const SOCIAL: Record<SocialName, string> = { instagram: "Instagram", linkedin: "LinkedIn", youtube: "YouTube", facebook: "Facebook", x: "X" };

export function Footer() {
  const openApp = useOpenApp();
  const { email, address, social } = useSite();
  const { isAuthenticated: technician } = useTechnicianAuth();
  const accounts = (Object.keys(SOCIAL) as SocialName[]).filter((name) => social[name]);
  return (
    <footer className="ft">
      {fx("foot")}
      <div className="w">
        <div className="fcall">
          <h2 className="h2">Wherever the road takes you, help can follow</h2>
          <div className="acts"><button type="button" className="btn" onClick={openApp}>Get ResQNow</button><Link className="btn o" to={to.contact}>Talk to us</Link></div>
        </div>
        <div className="gbox cols">
          <div>
            <p className="say2">Roadside help you can talk to</p>
            <div className="ml">{email ? <a href={`mailto:${email}`}>{email}</a> : null}<span>{address}</span></div>
            <div className="ms"><span><img src={msme} alt="MSME, Government of India" /></span><span>Udyam registered with the Government of India</span></div>
          </div>
          <div><b>Platform</b><Link to={to.platform}>Dispatch engine</Link><Link to={to.thozhan}>Thozhan</Link><Link to={`${to.platform}#ev`}>EV trip check</Link><Link to={`${to.platform}#radar`}>Live radar</Link><Link to={to.next}>Coming soon</Link></div>
          <div><b>Solutions</b><Link to={to.solutions}>Drivers</Link><Link to={`${to.solutions}#fleets`}>Fleets</Link><Link to={`${to.connect}#brands`}>Vehicle brands</Link><Link to={`${to.connect}#insurance`}>Insurance</Link><Link to={to.technicians}>Technicians</Link></div>
          <div><b>Company</b><Link to={to.story}>Our story</Link><Link to={to.services}>Services</Link><Link to={to.cities}>Cities</Link><Link to={to.contact}>Contact</Link>{accounts.map((name) => <a key={name} href={social[name]} target="_blank" rel="noopener noreferrer">{SOCIAL[name]}</a>)}</div>
          <div><b>Account</b><Link to={to.login}>Log in</Link><Link to={to.register}>Sign up</Link><Link to={to.requests}>My requests</Link><Link to={technician ? to.technicianHome : to.technicianLogin}>Partner login</Link></div>
        </div>
      </div>
      <div className="wmk" data-wm>{mark("", true)}</div>
      <div className="legal"><div className="w"><div className="gbox"><span>© {new Date().getFullYear()} ResQNow. If anyone is hurt, call 112 first</span><nav aria-label="Legal"><Link to={to.privacy}>Privacy policy</Link><Link to={to.terms}>Terms of service</Link></nav></div></div></div>
    </footer>
  );
}
