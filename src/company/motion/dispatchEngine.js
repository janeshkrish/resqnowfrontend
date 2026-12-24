import { ENG3D } from "../engines/engine3d";

/** One case at a time: a vehicle asks, the engine turns, its light closes, help sets off. */
export function engines(stage, st) {
  stage.all('[data-eng]').forEach(bx => {
    const [cx, cy, sz, ox, oy] = bx.getAttribute('data-eng').split(',').map(Number),
      VY = [84, 236, 392, 552],
      lc = bx.querySelector('[data-el]'),
      gc = bx.querySelector('[data-eg]'),
      ev = [...bx.querySelectorAll('[data-ev]')],
      eb = [...bx.querySelectorAll('[data-eb]')],
      eo = [...bx.querySelectorAll('[data-eo]')],
      x = lc.getContext('2d');
    let E = null,
      base = null,
      s = 1,
      k = 1,
      k0 = -1,
      t0 = 0,
      last = 0,
      off = null,
      mx = 0,
      my = 0,
      yaw = -.42,
      pit = .2,
      lx = 0;
    const LEN = 5.4,
      {
        cl,
        out,
        io
      } = stage,
      PI = Math.PI;
    const bz = (a, b, c, e, n) => {
      const o = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          q = 1 - t;
        o.push([0, 1].map(z => q * q * q * a[z] + 3 * q * q * t * b[z] + 3 * q * t * t * c[z] + t * t * t * e[z]));
      }
      return o;
    };
    const IN = VY.map((y, g) => Array.from({
      length: 13
    }, (_, i) => {
      const v = i / 6 - 1,
        e = [cx - sz * .13, cy + (g - 1.5) * sz * .048 + v * sz * .02];
      return bz([244, y + v * 15], [cx - sz * .62 + 20, y + v * 13], [cx - sz * .52, e[1] + v * 8], e, 44);
    }));
    const OUT = Array.from({
      length: 11
    }, (_, i) => {
      const v = i / 5 - 1,
        dy = oy - cy;
      return bz([cx + sz * .12, cy + v * sz * .05], [cx + sz * .40, cy + v * 26 + dy * .1], [ox - 210, oy + v * 12 - dy * .1], [ox - 118, oy + v * 5 - 14], 44);
    });
    const path = (c, P) => {
      c.beginPath();
      P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]));
    };
    const fit = () => {
      const d = Math.min(1.5, window.devicePixelRatio || 1),
        w = bx.clientWidth,
        h = bx.clientHeight;
      if (!w) return;
      s = w / 1392;
      [lc, base = document.createElement('canvas')].forEach(c => {
        c.width = Math.round(w * d);
        c.height = Math.round(h * d);
      });
      x.setTransform(d * s, 0, 0, d * s, 0, 0);
      x.lineCap = 'round';
      const q = base.getContext('2d');
      q.setTransform(d * s, 0, 0, d * s, 0, 0);
      IN.forEach(g => g.forEach((P, i) => {
        const a = q.createLinearGradient(244, 0, cx - sz * .2, 0),
          e = Math.abs(i / 6 - 1),
          al = .20 + .22 * e * e;
        a.addColorStop(0, 'rgba(140,154,187,0)');
        a.addColorStop(.10, 'rgba(140,154,187,' + al + ')');
        a.addColorStop(1, 'rgba(22,34,73,' + (al + .08) + ')');
        q.strokeStyle = a;
        q.lineWidth = .9;
        path(q, P);
        q.stroke();
      }));
      OUT.forEach((P, i) => {
        const a = q.createLinearGradient(cx + sz * .19, 0, ox - 118, 0),
          e = Math.abs(i / 5 - 1),
          al = .16 + .2 * e * e;
        a.addColorStop(0, 'rgba(22,34,73,' + al + ')');
        a.addColorStop(1, 'rgba(140,154,187,' + al + ')');
        q.strokeStyle = a;
        q.lineWidth = .9;
        path(q, P);
        q.stroke();
      });
      const z = Math.round(gc.clientWidth * d);
      if (z && gc.width !== z) gc.width = gc.height = z;
    };
    const comet = (P, u, L, col, w) => {
      const n = P.length - 1,
        hd = u * (1 + L),
        N = 14;
      let a = null;
      for (let j = 0; j <= N; j++) {
        const f = hd - L + L * j / N;
        if (f < 0 || f > 1) {
          a = null;
          continue;
        }
        const i = Math.min(n - 1, Math.floor(f * n)),
          r = f * n - i,
          b = [P[i][0] + (P[i + 1][0] - P[i][0]) * r, P[i][1] + (P[i + 1][1] - P[i][1]) * r];
        if (a) {
          x.strokeStyle = 'rgba(' + col + ',' + (j / N * j / N).toFixed(3) + ')';
          x.lineWidth = w * (.5 + .5 * j / N);
          x.beginPath();
          x.moveTo(a[0], a[1]);
          x.lineTo(b[0], b[1]);
          x.stroke();
        }
        a = b;
      }
    };
    const show = (i, u) => {
      ev.forEach((e, j) => e.classList.toggle('on', j === i));
      const A = u > .1 && u < LEN - .25,
        C = u > 3.35 && u < LEN - .1;
      eb.forEach((e, j) => e.classList.toggle('on', j === i && A));
      eo.forEach((e, j) => e.classList.toggle('on', j === i && C));
    };
    const frame = (u, n, dt) => {
      x.clearRect(0, 0, 1400, 660);
      x.save();
      x.setTransform(1, 0, 0, 1, 0, 0);
      if (base) x.drawImage(base, 0, 0);
      x.restore();
      if (u > .3 && u < 2.1) for (let j = 0; j < 7; j++) {
        const v = cl((u - .35 - j * .11) / 1);
        if (v > 0 && v < 1) comet(IN[k][(j * 5 + 2) % 13], v, .34, '22,34,73', 2.6);
      }
      if (u > 2.95) {
        const w = out(cl((u - 2.95) / .6)),
          fade = 1 - cl((u - LEN + .4) / .4);
        x.save();
        x.beginPath();
        x.rect(cx, 0, (ox - 100 - cx) * w, 640);
        x.clip();
        OUT.forEach((P, i) => {
          x.strokeStyle = 'rgba(197,2,30,' + .75 * fade * (.55 + .45 * Math.abs(i / 5 - 1)) + ')';
          x.lineWidth = 1.25;
          path(x, P);
          x.stroke();
        });
        x.restore();
        for (let j = 0; j < 6; j++) {
          const v = ((u - 3.2) / 1.3 + j / 6) % 1;
          if (u > 3.2 && fade > .9) comet(OUT[(j * 4 + 1) % 11], v, .3, '159,0,24', 2.8);
        }
      }
      const q = io(cl((u - .75) / 2.2)),
        close = io(cl((u - 2.35) / .65)),
        open = 1 - io(cl(u / .55)),
        full = Math.max(close, open),
        glow = Math.max(cl((u - 2.75) / .3) * (1 - .55 * cl((u - 3.4) / 1.6)), .45 * (1 - cl(u / .7)));
      const g = 1 - Math.pow(.02, dt);
      yaw += (-.42 + mx * .30 - yaw) * g;
      pit += (.2 + my * .16 - pit) * g;
      const z = n / 1000;
      const A1 = .9 + (6.2832 - .9) * full;
      if (E) E.draw({
        turn: [PI * q, -PI * q, 2 * PI * q],
        spin: [z * .05, 0, -z * .09],
        yaw: yaw + .03 * Math.sin(z * .7),
        pitch: pit + .02 * Math.sin(z * .53),
        glow,
        a0: 1.57 - z * 1.7 - (full > .999 ? 0 : 0),
        a1: full > .995 ? 6.2832 : A1,
        core: 0
      });
      show(k, u);
    };
    const start = () => {
      if (!E) {
        fit();
        E = ENG3D(gc);
        if (E) gc.parentNode.classList.add('ok');
      }
    };
    const mv = e => {
      const r = bx.getBoundingClientRect();
      mx = Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width * 2 - 1));
      my = Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height * 2 - 1));
    };
    stage.listen(bx, 'pointermove', mv, {
      passive: true
    });
    stage.listen(bx, 'pointerleave', () => {
      mx = my = 0;
    });
    ev.forEach((e, i) => stage.listen(e, 'click', () => {
      k = i;
      t0 = performance.now();
      if (st) {
        start();
        frame(4.2, 0, 1);
      }
    }));
    const rs = () => {
      fit();
      if (st && E) frame(4.2, 0, 1);
    };
    stage.listen(window, 'resize', rs);
    stage.offs.push(() => {
      if (E) E.kill();
    });
    stage.see(bx, v => {
      if (v) start();
      if (st) {
        if (v) {
          frame(4.2, 0, 1);
          setTimeout(() => frame(4.2, 0, 1), 700);
        }
        return;
      }
      if (v && !off) {
        last = performance.now();
        t0 = last - (stage.ez || 0);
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
        stage.ez = performance.now() - t0;
        off();
        off = null;
      }
    }, .02);
  });
}
