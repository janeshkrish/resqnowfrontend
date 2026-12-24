import { picture as A } from "../kit";
import { ROAD } from "../engines/road";
import { XRAY } from "../engines/xray";
import { engines } from "./dispatchEngine";

export function home(stage, st) {
  engines(stage, st);
  const rd = stage.one('[data-road]'),
    R = stage.road = ROAD(rd, {
      car: A("v-car.webp"),
      tow: A("v-tow.webp")
    }, rd.parentNode);
  let ro = null;
  const rz = () => {
    R.fit();
    if (st) R.draw(5.2, 0);
  };
  stage.listen(window, 'resize', rz);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(rz);
  // Without motion it is drawn once, and again as each vehicle's picture arrives, however late.
  rd.onready = () => { if (st) rz(); };
  if (st) setTimeout(rz, 900);else stage.see(rd, v => {
    if (v && !ro) ro = stage.loop(n => R.draw(stage.rt || 0, n));
    if (!v && ro) {
      ro();
      ro = null;
    }
  }, 0);
  const cv = stage.one('[data-xr]'),
    tg = stage.one('[data-tg]');
  if (cv) {
    const X = XRAY(cv, A("x-car.webp"), [700, 20, 980, 640]);
    let off = null,
      t0 = 0;
    tg.style.opacity = st ? 1 : 0;
    cv.onready = () => {
      if (st) X.draw(0, 1.2, 1, .8);
    };
    const rs = () => {
      X.fit();
      if (st) X.draw(0, 1.2, 1, .8);
    };
    stage.listen(window, 'resize', rs);
    if (!st) stage.see(cv, v => {
      if (v && !off) {
        t0 = performance.now();
        off = stage.loop(n => {
          const u = (n - t0) / 1000 % 9,
            f = stage.io(stage.cl((u - 3.2) / .6)) * (1 - stage.cl((u - 8.5) / .5));
          X.draw(0, n / 1000, f, 1);
          tg.style.opacity = f;
        });
      }
      if (!v && off) {
        off();
        off = null;
      }
    }, .1);
  }
  stage.every(stage.one('.say'), 3600, () => stage.held.b || stage.setState(s => ({
    b: (s.b + 1) % 4
  })));
}
