import { ENG3D } from "../engines/engine3d";

export function conn(stage, st) {
  const bx = stage.one('[data-cn]'),
    lc = bx.querySelector('[data-cl]'),
    gc = bx.querySelector('[data-cgl]'),
    cd = [...bx.querySelectorAll('[data-cd]')],
    cr = [...bx.querySelectorAll('[data-cr]')],
    x = lc.getContext('2d'),
    DY = [82, 238, 394, 550],
    RY = [122, 316, 510],
    cx = 706,
    cy = 296,
    sz = 560,
    LEN = 6,
    {
      cl,
      out,
      io
    } = stage,
    PI = Math.PI;
  let E = null,
    base = null,
    k = 0,
    t0 = 0,
    last = 0,
    off = null,
    mx = 0,
    my = 0,
    yaw = -.3,
    pit = .2;
  const bz = (a, b, c, e) => {
    const o = [];
    for (let i = 0; i <= 44; i++) {
      const t = i / 44,
        q = 1 - t;
      o.push([0, 1].map(z => q * q * q * a[z] + 3 * q * q * t * b[z] + 3 * q * t * t * c[z] + t * t * t * e[z]));
    }
    return o;
  };
  const IN = DY.map((y, g) => Array.from({
      length: 11
    }, (_, i) => {
      const v = i / 5 - 1,
        e = [cx - sz * .16, cy + (g - 1.5) * sz * .05 + v * sz * .02];
      return bz([300, y + v * 26], [cx - sz * .5, y + v * 20], [cx - sz * .5, e[1] + v * 8], e);
    })),
    OUT = RY.map((y, g) => Array.from({
      length: 11
    }, (_, i) => {
      const v = i / 5 - 1,
        e = [cx + sz * .16, cy + (g - 1) * sz * .06 + v * sz * .02];
      return bz(e, [cx + sz * .5, e[1] + v * 8], [cx + sz * .5, y + v * 20], [1100, y + v * 30]);
    }));
  const path = (c, P) => {
    c.beginPath();
    P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]));
  };
  const fit = () => {
    const d = Math.min(1.5, window.devicePixelRatio || 1),
      w = bx.clientWidth,
      h = bx.clientHeight;
    if (!w) return;
    const s = w / 1392;
    [lc, base = document.createElement('canvas')].forEach(c => {
      c.width = Math.round(w * d);
      c.height = Math.round(h * d);
    });
    x.setTransform(d * s, 0, 0, d * s, 0, 0);
    x.lineCap = 'round';
    const q = base.getContext('2d');
    q.setTransform(d * s, 0, 0, d * s, 0, 0);
    q.lineWidth = .9;
    [...IN, ...OUT].forEach(g => g.forEach((P, i) => {
      const e = Math.abs(i / 5 - 1);
      q.strokeStyle = 'rgba(92,108,148,' + (.2 + .24 * e * e) + ')';
      path(q, P);
      q.stroke();
    }));
    const z = Math.round(gc.clientWidth * d);
    if (z && gc.width !== z) gc.width = gc.height = z;
  };
  const comet = (P, u, L, col, w) => {
    const n = P.length - 1,
      hd = u * (1 + L);
    let a = null;
    for (let j = 0; j <= 14; j++) {
      const f = hd - L + L * j / 14;
      if (f < 0 || f > 1) {
        a = null;
        continue;
      }
      const i = Math.min(n - 1, Math.floor(f * n)),
        r = f * n - i,
        b = [P[i][0] + (P[i + 1][0] - P[i][0]) * r, P[i][1] + (P[i + 1][1] - P[i][1]) * r];
      if (a) {
        x.strokeStyle = 'rgba(' + col + ',' + (j / 14 * j / 14).toFixed(3) + ')';
        x.lineWidth = w * (.5 + .5 * j / 14);
        x.beginPath();
        x.moveTo(a[0], a[1]);
        x.lineTo(b[0], b[1]);
        x.stroke();
      }
      a = b;
    }
  };
  const frame = (u, n, dt) => {
    x.clearRect(0, 0, 1400, 660);
    x.save();
    x.setTransform(1, 0, 0, 1, 0, 0);
    if (base) x.drawImage(base, 0, 0);
    x.restore();
    for (let j = 0; j < 7; j++) {
      const v = (u - .3 - j * .11) / 1.05;
      if (v > 0 && v < 1) comet(IN[k][(j * 4 + 2) % 11], v, .34, '22,34,73', 2.6);
    }
    const fade = 1 - cl((u - LEN + .4) / .4);
    OUT.forEach((g, i) => {
      const s = 2.7 + i * .7,
        w = out(cl((u - s) / .7));
      if (w > 0) {
        x.save();
        x.beginPath();
        x.rect(cx, 0, (1104 - cx) * w, 640);
        x.clip();
        g.forEach((P, q) => {
          x.strokeStyle = 'rgba(197,2,30,' + .7 * fade * (.5 + .5 * Math.abs(q / 5 - 1)) + ')';
          x.lineWidth = 1.2;
          path(x, P);
          x.stroke();
        });
        x.restore();
      }
    });
    const q = io(cl((u - .7) / 2)),
      close = io(cl((u - 2.1) / .6)),
      full = Math.max(close, 1 - io(cl(u / .55))),
      glow = Math.max(cl((u - 2.4) / .3) * (1 - .55 * cl((u - 3.2) / 1.6)), .45 * (1 - cl(u / .7))),
      g = 1 - Math.pow(.02, dt),
      z = n / 1000;
    yaw += (-.3 + mx * .3 - yaw) * g;
    pit += (.2 + my * .16 - pit) * g;
    if (E) E.draw({
      turn: [PI * q, -PI * q, 2 * PI * q],
      spin: [z * .05, 0, -z * .09],
      yaw: yaw + .03 * Math.sin(z * .7),
      pitch: pit + .02 * Math.sin(z * .53),
      glow,
      a0: 1.57 - z * 1.7,
      a1: full > .995 ? 6.2832 : .9 + 5.3832 * full,
      core: 0
    });
    cd.forEach((e, i) => e.classList.toggle('on', i === k));
    cr.forEach((e, i) => e.classList.toggle('on', u > 3.2 + i * .7 && u < LEN - .2));
  };
  const start = () => {
      if (!E) {
        fit();
        E = ENG3D(gc);
        if (E) gc.parentNode.classList.add('ok');
      }
    },
    still = () => {
      start();
      frame(5.4, 0, 1);
    };
  stage.listen(bx, 'pointermove', e => {
    const r = bx.getBoundingClientRect();
    mx = cl((e.clientX - r.left) / r.width) * 2 - 1;
    my = cl((e.clientY - r.top) / r.height) * 2 - 1;
  }, {
    passive: true
  });
  stage.listen(bx, 'pointerleave', () => {
    mx = my = 0;
  });
  cd.forEach((e, i) => stage.listen(e, 'click', () => {
    k = i;
    t0 = performance.now();
    if (st) still();
  }));
  const rs = () => {
    fit();
    if (st && E) still();
  };
  stage.listen(window, 'resize', rs);
  stage.offs.push(() => {
    if (E) E.kill();
  });
  stage.see(bx, v => {
    if (v) start();
    if (st) {
      if (v) {
        still();
        setTimeout(still, 700);
      }
      return;
    }
    if (v && !off) {
      last = performance.now();
      t0 = last - (stage.cz0 || 0);
      off = stage.loop(n => {
        let u = (n - t0) / 1000;
        if (u >= LEN) {
          k = (k + 1) % 4;
          t0 = n;
          u = 0;
        }
        frame(u, n, Math.min(.1, (n - last) / 1000));
        last = n;
      });
    }
    if (!v && off) {
      stage.cz0 = performance.now() - t0;
      off();
      off = null;
    }
  }, .02);
}

export function insuranceAndBrands(stage, st) {
  conn(stage, st);
  const ev = (s, ms, key, n) => stage.every(stage.one(s), ms, () => {
    if (!stage.held[key]) stage.setState(q => ({
      [key]: ((q[key] || 0) + 1) % n
    }));
  });
  ev('[data-oem]', 4800, 'b', 3);
  ev('[data-doc]', 4200, 'c', 5);
  ev('[data-fk]', 5200, 'd', 2);
  const w = stage.one('[data-wb]');
  if (!st) stage.see(w, () => [...w.querySelectorAll('u')].forEach((e, i) => stage.run(e, [{
    transform: 'scaleX(0)'
  }, {
    transform: 'none'
  }], {
    duration: 900,
    delay: i * 90
  })), .3, true);
}
