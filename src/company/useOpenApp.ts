import { useLocation, useNavigate } from "react-router-dom";

import { toApp } from "./kit";
import { to } from "./paths";

/** Opens the "keep ResQNow with you" panel: on this page when it has one, otherwise on the home page. */
export function useOpenApp() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return () => { if (document.getElementById("app")) toApp(); else if (pathname !== to.home) navigate(`${to.home}#app`); };
}
