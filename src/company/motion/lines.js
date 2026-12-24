import { flow as FX } from "../data/shapes";

/** Light running along the fine lines behind a page. Drawn only while it can be seen. */
export function flow(stage, cv) {
  const k = cv.getAttribute('data-fx'),
    S = {
      home: [2, .42, .64, 150],
      ide: [2, .74, .93, 210],
      top: [1, .36, .7, 90],
      foot: [2, .45, .8, 100],
      road: [0, 9, 10, 0]
    }[k],
    W0 = {
      home: 1440,
      ide: 1392,
      top: 1440,
      foot: 1440,
      road: 1000
    }[k],
    P = FX[k];
  if (!P || !S[0]) return;
  const x = cv.getContext('2d'),
    st = stage.still();
  let seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const cars = [];
  P.forEach(p => {
    const D = [0];
    for (let i = 1; i < p.length; i++) D.push(D[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    for (let j = 0; j < S[0]; j++) cars.push({
      p,
      D,
      L: D[D.length - 1],
      u: rnd(),
      v: S[3] * (.75 + .5 * rnd()),
      t: 60 + 70 * rnd()
    });
  });
  let W = 0,
    H = 0,
    s = 1;
  const fit = () => {
    const d = Math.min(1.5, window.devicePixelRatio || 1);
    W = cv.clientWidth;
    H = cv.clientHeight;
    s = W / W0;
    cv.width = Math.round(W * d);
    cv.height = Math.round(H * d);
    x.setTransform(d * s, 0, 0, d * s, 0, 0);
    x.lineCap = 'round';
  };
  const sm = (a, b, t) => {
    t = stage.cl((t - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const draw = dt => {
    x.clearRect(0, 0, W / s + 2, H / s + 2);
    cars.forEach(c => {
      const span = c.L + c.t;
      c.u = (c.u + c.v * dt / span) % 1;
      const hd = c.u * span,
        n = 9;
      let i = 1;
      const at = q => {
        q = Math.max(0, Math.min(c.L, q));
        while (i < c.D.length - 1 && c.D[i] < q) i++;
        while (i > 1 && c.D[i - 1] > q) i--;
        const f = (q - c.D[i - 1]) / (c.D[i] - c.D[i - 1] || 1),
          a = c.p[i - 1],
          b = c.p[i];
        return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      };
      let a = at(hd - c.t);
      for (let j = 1; j <= n; j++) {
        const q = hd - c.t + c.t * j / n,
          b = at(q),
          g = j / n,
          m = sm(S[1], S[2], stage.cl(q / c.L)),
          e = Math.min(1, Math.min(hd, c.L + c.t - hd) / 80);
        x.strokeStyle = 'rgba(' + Math.round(22 + 175 * m) + ',' + Math.round(34 - 32 * m) + ',' + Math.round(73 - 43 * m) + ',' + (g * g * .85 * e).toFixed(3) + ')';
        x.lineWidth = .8 + 1.5 * g;
        x.beginPath();
        x.moveTo(a[0], a[1]);
        x.lineTo(b[0], b[1]);
        x.stroke();
        a = b;
      }
    });
  };
  fit();
  draw(0);
  const rs = () => {
    fit();
    draw(0);
  };
  stage.listen(window, 'resize', rs);
  if (st) return;
  let off = null,
    last = 0;
  stage.see(cv, v => {
    if (v && !off) {
      last = performance.now();
      off = stage.loop(n => {
        const dt = Math.min(.05, (n - last) / 1000);
        last = n;
        draw(dt);
      });
    }
    if (!v && off) {
      off();
      off = null;
    }
  }, 0);
}
