import { picture as A } from "../kit";
import { SOUND, XRAY } from "../engines/xray";

export function comingSoon(stage, st) {
  const bx = stage.one('[data-vhx]'),
    xc = bx.querySelector('[data-xr]'),
    lc = bx.querySelector('[data-land]'),
    ph = bx.querySelector('[data-vh]'),
    bs = [...bx.querySelectorAll('[data-brs] i')],
    pins = [...bx.querySelectorAll('[data-pin]')],
    hb = bx.querySelector('[data-hbt]'),
    X = XRAY(xc, A("x-car.webp"), [-40, -120, 1760, 800]);
  let k = -1,
    t0 = 0,
    off = null,
    fd = false,
    shown = null;
  pins.forEach((p, i) => {
    const q = X.at(i);
    p.style.left = q[0] * 100 + '%';
    p.style.top = q[1] * 100 + '%';
  });
  const fin = d => {
    fd = d;
    ph.classList.toggle('done', d);
    pins.forEach(p => p.classList.toggle('fd', d));
  };
  const quiet = () => {
    SOUND.stop();
    hb.setAttribute('aria-pressed', 'false');
    hb.lastElementChild.textContent = 'Hear it';
  };
  const still = () => {
    k = stage.state.d;
    fin(true);
    X.draw(k, 1.2, 1, .8);
    SOUND.land(lc, k, 2.4, 1);
  };
  stage.listen(hb, 'click', () => {
    if (hb.getAttribute('aria-pressed') === 'true') {
      quiet();
      return;
    }
    stage.held.d = 1;
    if (SOUND.play(stage.state.d, quiet)) {
      hb.setAttribute('aria-pressed', 'true');
      hb.lastElementChild.textContent = 'Stop';
      t0 = performance.now();
      fin(false);
    }
  });
  const tick = n => {
    if (stage.state.d !== k) {
      const was = hb.getAttribute('aria-pressed') === 'true';
      k = stage.state.d;
      t0 = n;
      fin(false);
      if (was) {
        SOUND.play(k, quiet);
        hb.setAttribute('aria-pressed', 'true');
      }
    }
    const t = (n - t0) / 1000,
      f = stage.io(stage.cl((t - 4.4) / .6)),
      on = stage.cl(t * 2.5);
    X.draw(k, n / 1000, f, on);
    SOUND.land(lc, k, n / 1000, f);
    if (t < 4.6) {
      const B = SOUND.bars(k, n / 1000, 33);
      bs.forEach((b, i) => {
        const v = b.v = (b.v || 0) + (B[i] - (b.v || 0)) * .32;
        b.style.transform = 'scaleY(' + (.05 + .95 * Math.min(1, v * 1.15)).toFixed(3) + ')';
      });
      if (fd) fin(false);
    } else if (!fd) fin(true);
    if (t > 10.5) {
      if (stage.held.d) t0 = n - 5200;else stage.setState({
        d: (k + 1) % 5
      });
    }
  };
  if (st) {
    stage.redo = still;
    xc.onready = still;
    still();
  }
  const rs = () => {
    X.fit();
    if (st) still();
  };
  stage.listen(window, 'resize', rs);
  stage.offs.push(() => {
    SOUND.stop();
  });
  stage.see(bx, v => {
    if (st) {
      if (v) still();
      return;
    }
    if (v && !off) {
      t0 += performance.now() - (stage.pz || performance.now());
      off = stage.loop(tick);
    }
    if (!v && off) {
      stage.pz = performance.now();
      off();
      off = null;
      quiet();
    }
  }, .05);
  stage.every(stage.one('[data-fn]'), 3600, () => {
    if (!stage.held.e) stage.setState(s => ({
      e: (s.e + 1) % 7
    }));
  });
  const h = stage.one('[data-hs]'),
    op = h.querySelector('[data-op]'),
    tp = h.querySelector('[data-tp]');
  if (st) return;
  let o2 = null,
    z = 0;
  stage.see(h, v => {
    if (v && !o2) {
      z = performance.now();
      o2 = stage.loop(n => {
        const t = (n - z) / 1000 % 7.5;
        const a = stage.out(stage.cl((t - 1.9) / .6)) * (1 - stage.io(stage.cl((t - 6.4) / .5)));
        op.style.visibility = a > .002 ? 'visible' : 'hidden';
        op.style.clipPath = 'inset(' + 560 * (1 - a) + 'px ' + 143 * (1 - a) + 'px ' + 184 * (1 - a) + 'px ' + 143 * (1 - a) + 'px round ' + 28 * (1 - a) + 'px)';
        op.style.opacity = stage.cl(a * 4);
        const d = t - 1.8;
        tp.style.opacity = d > -.5 && d < .35 ? d < 0 ? stage.cl((d + .5) / .3) : 1 - d / .35 : 0;
        tp.style.transform = 'translate(195px,612px) scale(' + (d < 0 ? 1.15 - .3 * stage.cl((d + .3) / .3) : .85 + d) + ')';
      });
    }
    if (!v && o2) {
      o2();
      o2 = null;
    }
  }, .2);
}
