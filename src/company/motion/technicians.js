import { picture as A } from "../kit";
import { ROAD } from "../engines/road";

export function technicians(stage, st) {
  const rd = stage.one('[data-road]'),
    R = ROAD(rd, {
      car: A("v-car.webp"),
      tow: A("v-tow.webp"),
      bike: A("v-bike.webp")
    }, null, true);
  let ro = null;
  const rz = () => {
    R.fit();
    if (st) {
      R.draw(6, 1);
      R.draw(6, 9001);
    }
  };
  stage.listen(window, 'resize', rz);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(rz);
  // Without motion it is drawn once, and again as each vehicle's picture arrives, however late.
  rd.onready = () => { if (st) rz(); };
  if (st) setTimeout(rz, 900);else stage.see(rd, v => {
    if (v && !ro) ro = stage.loop(n => R.draw(6, n));
    if (!v && ro) {
      ro();
      ro = null;
    }
  }, 0);
  stage.every(stage.one('[data-nw]'), 3000, () => stage.setState(s => ({
    j: ((s.j || 0) + 1) % 4
  })));
  const dy = stage.one('[data-day]'),
    dc = dy.querySelector('[data-dc]'),
    dt = dy.querySelector('[data-dt]'),
    dh = dy.querySelector('[data-dh]'),
    dj = [...dy.querySelectorAll('[data-dj]')],
    df = [...dy.querySelectorAll('[data-df]')];
  const put = h => {
    dh.style.left = (h - 6) / 16 * 100 + '%';
    const q = Math.floor(h * 12) / 12,
      hh = Math.floor(q),
      mm = Math.round((q - hh) * 60),
      tx = (hh % 12 || 12) + ':' + (mm < 10 ? '0' : '') + mm + (hh < 12 ? ' am' : ' pm');
    if (dc.textContent !== tx) dc.textContent = tx;
    let on = false;
    df.forEach(s => {
      const [a, b] = s.getAttribute('data-df').split(',').map(Number);
      s.style.transform = 'scaleX(' + stage.cl((h - a) / (b - a)) + ')';
      if (h >= a && h < b) on = true;
    });
    if (dt.on !== on) {
      dt.on = on;
      dt.classList.toggle('on', on);
      dt.lastElementChild.textContent = on ? 'On duty' : 'Off duty';
    }
    dj.forEach(e => e.classList.toggle('on', h >= Number(e.getAttribute('data-dj'))));
  };
  put(st ? 19.8 : 7.4);
  if (st) return;
  let o3 = null,
    z0 = 0;
  stage.see(dy, v => {
    if (v && !o3) {
      z0 = performance.now();
      o3 = stage.loop(n => {
        const t = (n - z0) / 1000 % 17;
        put(7.4 + 14.2 * stage.cl(t / 14.5));
      });
    }
    if (!v && o3) {
      o3();
      o3 = null;
    }
  }, .2);
  const fr = stage.one('[data-flr]');
  stage.see(fr, () => [...fr.children].forEach((c, i) => {
    stage.run(c, [{
      transform: 'translateX(-60vw)'
    }, {
      transform: 'none'
    }], {
      duration: 1900,
      delay: (2 - i) * 260
    });
    stage.run(c.querySelector('b'), [{
      opacity: 0
    }, {
      opacity: 1
    }], {
      duration: 400,
      delay: 1700 + (2 - i) * 260
    });
  }), .3, true);
  const s = stage.one('[data-sl]'),
    k = s.querySelector('[data-slk]'),
    f = s.querySelector('[data-slf]'),
    t = s.querySelector('[data-slt]');
  let o2 = null,
    t0 = 0;
  const A0 = 'Slide to take the job',
    A1 = 'Yours. They see you coming';
  stage.see(s, v => {
    if (v && !o2) {
      t0 = performance.now();
      o2 = stage.loop(n => {
        const u = (n - t0) / 1000 % 7,
          e = stage.cl((u - 1.6) / 1.1),
          q = e * e * (3 - 2 * e),
          b = u > 6.5 ? stage.cl((u - 6.5) / .4) : 0,
          p = q * (1 - b),
          W = s.clientWidth;
        k.style.transform = 'translateX(' + (W - 72) * p + 'px)';
        f.style.transform = 'scaleX(' + (p > .97 ? 1 : p > .001 ? (40 + (W - 72) * p) / W : 0) + ')';
        const x = p > .97 ? A1 : A0;
        if (t.textContent !== x) t.textContent = x;
        t.style.opacity = p > .97 ? 1 : 1 - Math.min(1, p * 2);
        t.style.transform = p > .97 ? 'translateX(-22px)' : 'none';
      });
    }
    if (!v && o2) {
      o2();
      o2 = null;
    }
  }, .2);
}
