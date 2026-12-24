import { CHAPTER_STARTS as CHAPS, FILM_SECONDS as FILM, SHOTS, TAPS } from "../data/film";
import { rideAt } from "./ride";

/** The product film: the real app, from request to payment. */
export function reel(stage, box) {
  const SH = SHOTS,
    TP = TAPS,
    CH = CHAPS,
    D = FILM;
  const ly = [...box.querySelectorAll('[data-ly]')],
    tap = box.querySelector('[data-tap]'),
    kn = box.querySelector('[data-kn]'),
    sf = box.querySelector('[data-sf]'),
    stx = box.querySelector('[data-st]'),
    rg = [...box.querySelectorAll('[data-rg]')];
  const host = box.closest('[data-host]') || box,
    ch = [...host.querySelectorAll('[data-rc]')],
    bars = ch.map(c => c.querySelector('u')),
    sw = [...host.querySelectorAll('[data-sw]')],
    pp = host.querySelector('[data-pp]');
  const {
    cl,
    out,
    io
  } = stage;
  let cur = -1;
  const seek = t => {
    stage.rt = t;
    let i = SH.length - 1;
    while (i > 0 && t < SH[i][0]) i--;
    const mode = SH[i][1],
      len = mode === 'cut' ? .16 : mode === 'fade' ? .5 : .62,
      u = out(cl((t - SH[i][0]) / len));
    ly.forEach((l, k) => {
      const on = k === i || k === (i || SH.length) - 1 && u < 1;
      if (l.on !== on) {
        l.on = on;
        l.style.visibility = on ? 'visible' : 'hidden';
      }
      if (!on) return;
      if (k === i) {
        l.style.zIndex = 2;
        l.style.opacity = mode === 'push' ? 1 : mode === 'lift' ? cl(u * 2.4) : u;
        l.style.transform = mode === 'push' ? 'translateX(' + 390 * (1 - u) + 'px)' : mode === 'lift' ? 'translateY(' + 46 * (1 - u) + 'px)' : 'none';
      } else {
        l.style.zIndex = 1;
        l.style.opacity = 1;
        l.style.transform = mode === 'push' ? 'translateX(' + -110 * u + 'px)' : 'none';
      }
    });
    let o = 0;
    for (const [a, q] of TP) {
      const d = t - a;
      if (d > -.45 && d < .4) {
        const g = d < 0 ? out(cl((d + .45) / .3)) : 1 - out(cl(d / .4));
        o = g;
        tap.style.transform = 'translate(' + q[0] + 'px,' + q[1] + 'px) scale(' + (d < -.12 ? 1.25 - .25 * out(cl((d + .45) / .33)) : d < 0 ? .8 : .8 + .7 * cl(d / .4)) + ')';
      }
    }
    const sl = io(cl((t - 9.4) / 1.1));
    kn.style.transform = 'translateX(' + 306 * sl + 'px)';
    sf.style.transform = 'scaleX(' + (sl ? .08 + .92 * sl : 0) + ')';
    stx.style.opacity = 1 - cl(sl * 1.8);
    if (t > 8.9 && t < 10.9) {
      o = cl((t - 8.9) / .3) * (1 - cl((t - 10.6) / .3));
      tap.style.transform = 'translate(' + (42 + 306 * sl) + 'px,808px) scale(.9)';
    }
    tap.style.opacity = o;
    if (t > 10.8 && t < 14.8) rg.forEach((c, k) => {
      const v = (t + k * 1.1) / 2.2 % 1;
      c.setAttribute('r', 24 + 126 * v);
      c.style.opacity = .9 * (1 - v);
    });
    if (t > 13.9 && t < 21) rideAt(stage, box, cl((t - 14.4) / 5.8));
    let c = CH.length - 1;
    while (c > 0 && t < CH[c]) c--;
    bars.forEach((b, k) => {
      b.style.transform = 'scaleX(' + (k < c ? 1 : k > c ? 0 : cl((t - CH[c]) / ((CH[c + 1] || D) - CH[c]))) + ')';
    });
    if (c !== cur) {
      cur = c;
      ch.forEach((b, k) => {
        b.classList.toggle('on', k === c);
        b.setAttribute('aria-pressed', k === c);
      });
      sw.forEach(s => [...s.children].forEach((e, k) => e.classList.toggle('on', k === c)));
    }
  };
  let seen = false,
    off = null,
    last = 0,
    hold = stage.still();
  stage.rt = 0;
  const go = () => {
    if (pp) pp.setAttribute('data-on', hold ? '0' : '1');
    const g = seen && !hold;
    if (g && !off) {
      last = performance.now();
      off = stage.loop(n => {
        const dt = Math.min(.1, (n - last) / 1000);
        last = n;
        let t = stage.rt + dt;
        if (t >= D) t = 0;
        seek(t);
      });
    }
    if (!g && off) {
      off();
      off = null;
    }
  };
  ch.forEach((b, k) => stage.listen(b, 'click', () => {
    seek(CH[k] + (hold ? 5.2 : .01));
  }));
  if (pp) stage.listen(pp, 'click', () => {
    hold = !hold;
    go();
  });
  stage.reelSeek = seek;
  stage.reelHold = h => {
    hold = h;
    go();
  };
  seek(hold ? 5.2 : 0);
  stage.see(box, v => {
    seen = v;
    go();
  }, .15);
}
