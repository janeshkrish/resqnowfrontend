import { useEffect, useState } from "react";

/** Between a phone and a laptop the whole website is drawn a little smaller, so nothing is cut off. */
const NARROWEST = 1024;
export const useFit = () => {
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const fit = () => setZoom(Math.min(1, window.innerWidth / NARROWEST));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return zoom;
};
