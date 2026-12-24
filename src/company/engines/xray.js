import SNDD from "../data/sounds.json";
/* The car you can see into, and the five example sounds. XRAY(canvas, picture, view) -> draw(kind, seconds, found 0..1, listening 0..1). SOUND: made here, measured here, so picture and sound always agree */
const XRAY = (cv, src, view) => {
  const x = cv.getContext('2d'),
    im = new Image();
  im.src = src;
  const T = Math.PI * 2,
    V = view || [-40, -150, 1760, 850];
  let W = 0,
    H = 0,
    d = 1,
    z = 1,
    base = null;
  const NV = '22,34,73',
    RD = '197,2,30';
  const E = {
      crank: [1368, 432, 33],
      alt: [1478, 356, 19],
      ps: [1296, 340, 17],
      ten: [1430, 398, 11]
    },
    FW = [1329, 511],
    RW = [247, 511],
    AT = [[1424, 372], [1329, 511], [1368, 338], [247, 511], [905, 556]];
  /* the belt: straight runs between the wheels it turns, and the arcs round them */
  const belt = (() => {
    const C = [E.ps, E.alt, E.crank],
      P = [],
      n = C.length;
    const tan = (a, b) => {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        L = Math.hypot(dx, dy),
        g = Math.atan2(dy, dx),
        q = Math.acos((a[2] - b[2]) / L);
      const t = g - q;
      return [[a[0] + a[2] * Math.cos(t), a[1] + a[2] * Math.sin(t)], [b[0] + b[2] * Math.cos(t), b[1] + b[2] * Math.sin(t)], t];
    };
    const S = C.map((c, i) => tan(c, C[(i + 1) % n]));
    S.forEach((s, i) => {
      const c = C[(i + 1) % n],
        nx = S[(i + 1) % n];
      P.push(s[0], s[1]);
      let a = s[2],
        b = nx[2];
      while (b < a) b += T;
      for (let k = 1; k < 10; k++) {
        const t = a + (b - a) * k / 10;
        P.push([c[0] + c[2] * Math.cos(t), c[1] + c[2] * Math.sin(t)]);
      }
    });
    return P;
  })();
  const poly = (q, P, close) => {
    q.beginPath();
    P.forEach((p, i) => i ? q.lineTo(p[0], p[1]) : q.moveTo(p[0], p[1]));
    if (close) q.closePath();
  };
  const steel = (q, x0, y0, x1, y1, a) => {
    const g = q.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(252,253,255,' + a + ')');
    g.addColorStop(.45, 'rgba(206,213,227,' + a + ')');
    g.addColorStop(1, 'rgba(150,161,188,' + a + ')');
    return g;
  };
  const rr = (q, a, b, w, h, r) => {
    q.beginPath();
    q.roundRect(a, b, w, h, r);
  };
  const PIPE = [[1296, 470], [1284, 520], [1250, 552], [1190, 557], [1130, 557]];
  const pipe = (q, P, w, line, fill) => {
    q.lineJoin = 'round';
    q.lineCap = 'butt';
    poly(q, P);
    q.strokeStyle = line;
    q.lineWidth = w;
    q.stroke();
    q.strokeStyle = fill;
    q.lineWidth = w - 3;
    q.stroke();
    q.strokeStyle = 'rgba(255,255,255,.75)';
    q.lineWidth = w * .22;
    q.save();
    q.translate(0, -w * .16);
    poly(q, P);
    q.stroke();
    q.restore();
  };
  const spring = (q, a, b, n, w) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      L = Math.hypot(dx, dy),
      nx = -dy / L,
      ny = dx / L;
    q.beginPath();
    for (let i = 0; i <= n * 12; i++) {
      const u = i / (n * 12),
        s = Math.sin(u * n * T) * w;
      const X = a[0] + dx * u + nx * s,
        Y = a[1] + dy * u + ny * s;
      i ? q.lineTo(X, Y) : q.moveTo(X, Y);
    }
    q.stroke();
  };
  /* everything that does not move */
  const still = q => {
    const ln = (a, w) => {
      q.strokeStyle = 'rgba(' + NV + ',' + a + ')';
      q.lineWidth = w;
    };
    /* exhaust */
    const L1 = 'rgba(' + NV + ',.62)',
      F1 = '#C9D1E0';
    pipe(q, PIPE, 17, L1, F1);
    pipe(q, [[1010, 557], [748, 557]], 17, L1, F1);
    pipe(q, [[600, 557], [540, 557]], 17, L1, F1);
    pipe(q, [[404, 548], [330, 540], [300, 556], [66, 562]], 15, L1, F1);
    [[1010, 536, 120, 42, 16], [600, 530, 148, 52, 22], [404, 522, 136, 50, 20]].forEach(([a, b, w, h, r]) => {
      rr(q, a, b, w, h, r);
      q.fillStyle = steel(q, a, b, a, b + h, .96);
      q.fill();
      ln(.66, 1.8);
      q.stroke();
      ln(.26, 1.1);
      for (let i = 1; i < 6; i++) {
        q.beginPath();
        q.moveTo(a + w * i / 6, b + 5);
        q.lineTo(a + w * i / 6, b + h - 5);
        q.stroke();
      }
    });
    rr(q, 893, 543, 24, 28, 5);
    q.fillStyle = '#B4BED2';
    q.fill();
    ln(.66, 1.6);
    q.stroke();
    /* fuel tank, seats' floor line */
    q.beginPath();
    q.moveTo(470, 440);
    q.lineTo(700, 440);
    q.quadraticCurveTo(724, 440, 720, 466);
    q.lineTo(708, 506);
    q.quadraticCurveTo(704, 516, 690, 516);
    q.lineTo(494, 516);
    q.quadraticCurveTo(478, 516, 474, 500);
    q.lineTo(456, 462);
    q.quadraticCurveTo(450, 440, 470, 440);
    q.closePath();
    q.fillStyle = 'rgba(214,220,232,.5)';
    q.fill();
    ln(.42, 1.5);
    q.stroke();
    ln(.2, 1);
    [466, 490].forEach(y => {
      q.beginPath();
      q.moveTo(478, y);
      q.lineTo(700, y);
      q.stroke();
    });
    /* gearbox and shaft */
    q.beginPath();
    q.moveTo(1262, 350);
    q.lineTo(1190, 366);
    q.lineTo(1158, 396);
    q.lineTo(1158, 442);
    q.lineTo(1192, 468);
    q.lineTo(1262, 472);
    q.closePath();
    q.fillStyle = steel(q, 1160, 350, 1260, 470, .92);
    q.fill();
    ln(.62, 1.8);
    q.stroke();
    ln(.3, 1.1);
    for (let i = 0; i < 6; i++) {
      q.beginPath();
      q.moveTo(1176 + i * 14, 378 - i * 2);
      q.lineTo(1176 + i * 14, 454 + i * 2);
      q.stroke();
    }
    /* suspension */
    ln(.58, 5);
    q.beginPath();
    q.moveTo(1312, 470);
    q.lineTo(1290, 298);
    q.moveTo(262, 474);
    q.lineTo(276, 336);
    q.stroke();
    ln(.62, 3.2);
    spring(q, [1306, 420], [1292, 306], 6, 17);
    spring(q, [264, 452], [276, 346], 6, 17);
    /* engine */
    poly(q, [[1258, 300], [1456, 300], [1474, 326], [1474, 442], [1440, 476], [1290, 476], [1258, 446]], 1);
    q.fillStyle = steel(q, 1258, 300, 1474, 476, .95);
    q.fill();
    ln(.72, 2);
    q.stroke();
    rr(q, 1266, 276, 182, 26, 9);
    q.fillStyle = steel(q, 1266, 270, 1266, 306, .98);
    q.fill();
    ln(.72, 2);
    q.stroke();
    rr(q, 1392, 266, 30, 12, 4);
    q.fillStyle = '#C3CBDC';
    q.fill();
    ln(.6, 1.5);
    q.stroke();
    ln(.3, 1.1);
    for (let i = 0; i < 9; i++) {
      q.beginPath();
      q.moveTo(1282 + i * 19, 282);
      q.lineTo(1282 + i * 19, 296);
      q.stroke();
    }
    [[1266, 312], [1462, 332], [1266, 444], [1440, 462]].forEach(([a, b]) => {
      q.beginPath();
      q.arc(a + 4, b, 3.4, 0, T);
      q.stroke();
    });
    /* cylinder */
    rr(q, 1340, 306, 56, 92, 6);
    q.fillStyle = 'rgba(247,249,252,.98)';
    q.fill();
    ln(.72, 2);
    q.stroke();
    ln(.3, 1);
    for (let i = 0; i < 6; i++) {
      [1332, 1396].forEach(a => {
        q.beginPath();
        q.moveTo(a, 318 + i * 13);
        q.lineTo(a + 8, 318 + i * 13);
        q.stroke();
      });
    }
    /* alternator, radiator, battery */
    q.beginPath();
    q.arc(1478, 356, 31, 0, T);
    q.fillStyle = steel(q, 1450, 326, 1506, 388, .97);
    q.fill();
    ln(.68, 1.9);
    q.stroke();
    rr(q, 1546, 372, 20, 128, 5);
    q.fillStyle = 'rgba(226,231,240,.9)';
    q.fill();
    ln(.6, 1.7);
    q.stroke();
    ln(.36, 1);
    for (let i = 1; i < 21; i++) {
      q.beginPath();
      q.moveTo(1547, 372 + i * 6);
      q.lineTo(1565, 372 + i * 6);
      q.stroke();
    }
  };
  const wheelp = (q, c, r, a, w) => {
    q.beginPath();
    q.arc(c[0], c[1], c[2] || r, 0, T);
    q.fillStyle = steel(q, c[0] - 30, c[1] - 30, c[0] + 30, c[1] + 30, 1);
    q.fill();
    q.strokeStyle = 'rgba(' + NV + ',.8)';
    q.lineWidth = 2;
    q.stroke();
    const R = c[2] || r;
    for (let i = 0; i < 5; i++) {
      const t = a + i * T / 5;
      q.beginPath();
      q.arc(c[0] + Math.cos(t) * R * .58, c[1] + Math.sin(t) * R * .58, R * .15, 0, T);
      q.strokeStyle = 'rgba(' + NV + ',.5)';
      q.lineWidth = 1.3;
      q.stroke();
    }
    q.beginPath();
    q.arc(c[0], c[1], R * .22, 0, T);
    q.fillStyle = 'rgb(' + NV + ')';
    q.fill();
  };
  const disc = (q, c, hot, a) => {
    const col = hot ? RD : NV;
    q.beginPath();
    q.arc(c[0], c[1], 74, 0, T);
    q.arc(c[0], c[1], 40, 0, T, true);
    q.fillStyle = hot ? 'rgba(' + RD + ',' + .22 * hot + ')' : 'rgba(228,233,242,.62)';
    q.fill();
    q.strokeStyle = 'rgba(' + col + ',.75)';
    q.lineWidth = 2;
    q.beginPath();
    q.arc(c[0], c[1], 74, 0, T);
    q.stroke();
    q.beginPath();
    q.arc(c[0], c[1], 40, 0, T);
    q.stroke();
    q.fillStyle = 'rgba(' + col + ',.6)';
    for (let i = 0; i < 24; i++) {
      const t = a + i * T / 24,
        r = i % 2 ? 50 : 63;
      q.beginPath();
      q.arc(c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r, 2.7, 0, T);
      q.fill();
    }
  };
  const calip = (q, c, hot) => {
    q.beginPath();
    q.arc(c[0], c[1], 84, -2.72, -1.86);
    q.arc(c[0], c[1], 48, -1.86, -2.72, true);
    q.closePath();
    q.fillStyle = hot ? 'rgba(' + RD + ',' + (.55 + .4 * hot) + ')' : 'rgba(92,106,142,.92)';
    q.fill();
    q.strokeStyle = hot ? 'rgb(' + RD + ')' : 'rgba(' + NV + ',.85)';
    q.lineWidth = 2;
    q.stroke();
  };
  const fit = () => {
    d = Math.min(1.5, window.devicePixelRatio || 1);
    W = cv.clientWidth;
    H = cv.clientHeight;
    if (!W || !im.complete || !im.naturalWidth) return false;
    z = W / V[2];
    cv.width = Math.round(W * d);
    cv.height = Math.round(H * d);
    base = document.createElement('canvas');
    base.width = cv.width;
    base.height = cv.height;
    const q = base.getContext('2d');
    q.setTransform(d * z, 0, 0, d * z, -V[0] * d * z, -V[1] * d * z);
    q.drawImage(im, 0, 0, 1680, 656);
    still(q);
    return true;
  };
  const WAVE = [[7, 46, 3.2, 30], [5, 23, 5, 9], [4, 6, 2, 0], [5, 5, 9, 0], [4, 9, 7, 3]];
  const draw = (k, t, f, on) => {
    if (!base && !fit()) return;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, cv.width, cv.height);
    x.drawImage(base, 0, 0);
    x.setTransform(d * z, 0, 0, d * z, -V[0] * d * z, -V[1] * d * z);
    const a = t * 9;
    const h = j => k === j ? f : 0;
    /* piston and rod */
    {
      const c = E.crank,
        ph = t * (k === 2 ? 11 : 13),
        cx = c[0] + 13 * Math.cos(ph),
        cy = c[1] + 13 * Math.sin(ph),
        py = 350 + 17 * Math.sin(ph) + (k === 2 ? 2 * f * Math.sin(ph * 6) : 0),
        q = h(2);
      x.strokeStyle = q ? 'rgba(' + RD + ',' + (.4 + .6 * q) + ')' : 'rgba(' + NV + ',.8)';
      x.lineWidth = 7;
      x.lineCap = 'round';
      x.beginPath();
      x.moveTo(1368, py + 10);
      x.lineTo(cx, cy);
      x.stroke();
      rr(x, 1343, py - 20, 50, 34, 5);
      x.fillStyle = q ? 'rgba(' + RD + ',' + (.35 + .6 * q) + ')' : '#8F9BB7';
      x.fill();
      x.strokeStyle = q ? 'rgb(' + RD + ')' : 'rgba(' + NV + ',.8)';
      x.lineWidth = 2;
      x.stroke();
      x.lineWidth = 1.4;
      [-12, -6].forEach(o => {
        x.beginPath();
        x.moveTo(1345, py + o);
        x.lineTo(1391, py + o);
        x.stroke();
      });
      if (q) {
        rr(x, 1340, 306, 56, 92, 6);
        x.strokeStyle = 'rgba(' + RD + ',' + q + ')';
        x.lineWidth = 3;
        x.stroke();
      }
    }
    wheelp(x, E.crank, 0, a);
    wheelp(x, E.alt, 0, a * 1.7);
    wheelp(x, E.ps, 0, a * 1.9);
    wheelp(x, E.ten, 0, -a * 2.6);
    {
      const q = h(0),
        slip = q * Math.sin(t * 60) * .9;
      x.lineJoin = 'round';
      poly(x, belt.map((p, i) => [p[0], p[1] + (i % 11 < 2 ? 0 : slip)]), 1);
      x.strokeStyle = q ? 'rgb(' + Math.round(22 + 175 * q) + ',' + Math.round(34 - 32 * q) + ',' + Math.round(73 - 43 * q) + ')' : 'rgb(' + NV + ')';
      x.lineWidth = 7 + 2.5 * q;
      x.stroke();
      x.setLineDash([5, 7]);
      x.lineDashOffset = -t * 300;
      x.strokeStyle = 'rgba(255,255,255,.55)';
      x.lineWidth = 2;
      x.stroke();
      x.setLineDash([]);
    }
    /* brakes and bearing */
    disc(x, FW, h(1), t * 2.2);
    calip(x, FW, h(1));
    disc(x, RW, 0, t * 2.2);
    calip(x, RW, 0);
    {
      const q = h(3),
        c = RW,
        w = q ? 3 : 2;
      x.strokeStyle = q ? 'rgba(' + RD + ',' + (.3 + .7 * q) + ')' : 'rgba(' + NV + ',.8)';
      x.fillStyle = q ? 'rgba(255,236,238,.96)' : 'rgba(246,248,252,.95)';
      x.lineWidth = w;
      x.beginPath();
      x.arc(c[0], c[1], 34, 0, T);
      x.fill();
      x.stroke();
      x.beginPath();
      x.arc(c[0], c[1], 17, 0, T);
      x.stroke();
      for (let i = 0; i < 10; i++) {
        const u = t * 1.4 + i * T / 10;
        x.beginPath();
        x.arc(c[0] + Math.cos(u) * 25.5, c[1] + Math.sin(u) * 25.5, 6, 0, T);
        x.fillStyle = q ? 'rgb(' + RD + ')' : '#6F7C9E';
        x.fill();
      }
    }
    /* what leaves the engine */
    {
      const P = [[1296, 470], [1284, 520], [1250, 552], [1130, 557], [748, 557], [540, 557], [330, 541], [300, 556], [66, 562]];
      const D = [0];
      for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      const L = D[D.length - 1];
      for (let j = 0; j < 9; j++) {
        const s = (t * .16 + j / 9) % 1 * L;
        let i = 1;
        while (D[i] < s) i++;
        const u = (s - D[i - 1]) / (D[i] - D[i - 1]);
        x.fillStyle = 'rgba(' + NV + ',.55)';
        x.beginPath();
        x.arc(P[i - 1][0] + (P[i][0] - P[i - 1][0]) * u, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * u, 3, 0, T);
        x.fill();
      }
      const q = h(4);
      if (q) {
        rr(x, 889, 540, 32, 34, 6);
        x.fillStyle = 'rgba(' + RD + ',' + .8 * q + ')';
        x.fill();
        for (let i = 0; i < 9; i++) {
          const u = (t * 1.7 + i / 9) % 1,
            s = Math.sin(i * 12.9) * 34;
          x.fillStyle = 'rgba(' + RD + ',' + (.32 * q * (1 - u)).toFixed(3) + ')';
          x.beginPath();
          x.arc(905 + s * u, 574 + 60 * u, 4 + 13 * u, 0, T);
          x.fill();
        }
      }
    }
    /* the sound itself */
    {
      const [n, w, amp, jag] = WAVE[k],
        c = AT[k],
        far = 330,
        col = [22 + 175 * f, 34 - 32 * f, 73 - 43 * f].map(Math.round).join(',');
      if (on > 0) for (let i = 0; i < n; i++) {
        const u = (t * .52 + i / n) % 1,
          r = 46 + far * u,
          al = on * Math.pow(1 - u, 1.35) * Math.min(1, u * 8) * .62;
        x.strokeStyle = 'rgba(' + col + ',' + al.toFixed(3) + ')';
        x.lineWidth = 2.6 - 1.2 * u;
        x.beginPath();
        for (let j = 0; j <= 180; j++) {
          const g = j / 180 * T,
            rg = r + amp * (.6 + u) * Math.sin(g * w + t * 5) + (jag ? jag * .16 * Math.sin(g * 71 + i * 9) * Math.sin(g * 37 + t * 9) : 0);
          const X = c[0] + Math.cos(g) * rg,
            Y = c[1] + Math.sin(g) * rg;
          j ? x.lineTo(X, Y) : x.moveTo(X, Y);
        }
        x.stroke();
      }
    }
  };
  im.onload = () => {
    fit();
    if (cv.onready) cv.onready();
  };
  return {
    draw,
    fit: () => {
      base = null;
      fit();
    },
    at: k => [(AT[k][0] - V[0]) / V[2], (AT[k][1] - V[1]) / V[3]]
  };
};
const SOUND = (() => {
  const SR = 22050,
    LEN = 3,
    N = SR * LEN,
    T = Math.PI * 2;
  let ctx = null,
    node = null;
  const C = {};
  const rng = s => () => (s = s * 16807 % 2147483647) / 1073741823.5 - 1;
  const bp = (I, f, q) => {
    const w = T * f / SR,
      a = Math.sin(w) / (2 * q),
      c = Math.cos(w),
      n = 1 + a;
    let x1 = 0,
      x2 = 0,
      y1 = 0,
      y2 = 0;
    return I.map(v => {
      const y = (a * v - a * x2 + 2 * c * y1 - (1 - a) * y2) / n;
      x2 = x1;
      x1 = v;
      y2 = y1;
      y1 = y;
      return y;
    });
  };
  const norm = (A, g) => {
    let m = 0;
    A.forEach(v => m = Math.max(m, Math.abs(v)));
    return A.map(v => v / (m || 1) * g);
  };
  const make = k => {
    if (C[k]) return C[k];
    const r = rng(77 + k * 13),
      noise = new Float32Array(N).map(() => r());
    const low = bp(noise, 90, .7),
      bed = new Float32Array(N).map((_, i) => {
        const t = i / SR,
          w = 1 + .004 * Math.sin(t * 5);
        let v = 0;
        for (let h = 1; h < 10; h++) v += Math.sin(T * 27 * h * t * w + h * h) / (h * .8 + .6);
        return v * .16 * (1 + .25 * Math.sin(T * 13.5 * t)) + low[i] * .9;
      });
    let F;
    if (k === 0) {
      let p = 0;
      F = new Float32Array(N).map((_, i) => {
        const t = i / SR,
          e = Math.pow(Math.max(0, Math.sin(T * t / 1.5 + .4)), .5);
        p += T * (2850 + 90 * Math.sin(T * 6.1 * t) + 160 * Math.sin(T * .67 * t)) / SR;
        return e * (.55 + .45 * Math.sin(T * 58 * t)) * (Math.sin(p) + .42 * Math.sin(2 * p) + .2 * Math.sin(3 * p));
      });
    } else if (k === 1) {
      const a = bp(noise, 3300, 1.6),
        b = bp(noise, 5200, 3);
      F = a.map((v, i) => {
        const t = i / SR,
          m = t % 1.5,
          e = m < 1.05 ? Math.sin(Math.PI * m / 1.05) : 0;
        return e * (v + .7 * b[i]) * (.55 + .45 * Math.sin(T * 7 * t)) * (.7 + .3 * Math.sin(T * 210 * t));
      });
    } else if (k === 2) {
      const c = bp(noise, 1500, .8);
      F = new Float32Array(N).map((_, i) => {
        const t = i / SR,
          m = t % .15,
          e = Math.exp(-m * 62);
        return e * (Math.sin(T * 820 * m) + .7 * Math.sin(T * 1540 * m) + .4 * Math.sin(T * 2700 * m) + 1.6 * c[i]);
      });
    } else if (k === 3) {
      const a = bp(noise, 430, 4),
        b = bp(noise, 760, 5);
      F = a.map((v, i) => {
        const t = i / SR,
          g = .55 + .45 * t / LEN;
        return g * (1.5 * v + .8 * b[i] + .22 * Math.sin(T * 236 * t) + .12 * Math.sin(T * 472 * t)) * (.6 + .4 * Math.sin(T * 19 * t));
      });
    } else {
      const a = bp(noise, 620, .8),
        b = bp(noise, 1700, .9);
      F = a.map((v, i) => {
        const m = i / SR % .1,
          e = Math.min(1, m * 240) * Math.exp(-m * 34);
        return e * (v + .55 * b[i]);
      });
    }
    F = norm(F, 1);
    const B = norm(bed, 1);
    return C[k] = {
      F,
      B,
      mix: norm(F.map((v, i) => v * [.42, .7, .8, .8, .85][k] + B[i] * .5), .9)
    };
  };
  const fft = re => {
    const n = re.length,
      im = new Float32Array(n);
    for (let i = 1, j = 0; i < n; i++) {
      let b = n >> 1;
      for (; j & b; b >>= 1) j ^= b;
      j ^= b;
      if (i < j) {
        const t = re[i];
        re[i] = re[j];
        re[j] = t;
      }
    }
    for (let l = 2; l <= n; l <<= 1) {
      const a = -T / l;
      for (let i = 0; i < n; i += l) for (let j = 0; j < l / 2; j++) {
        const c = Math.cos(a * j),
          s = Math.sin(a * j),
          p = i + j,
          q = p + l / 2,
          xr = re[q] * c - im[q] * s,
          xi = re[q] * s + im[q] * c;
        re[q] = re[p] - xr;
        im[q] = im[p] - xi;
        re[p] += xr;
        im[p] += xi;
      }
    }
    return [re, im];
  };
  /* 60 slices of 110 pitches: how loud, and how much of it is the fault */
  const S = {};
  const slices = k => {
    if (S[k]) return S[k];
    if (SNDD[k]) {
      const b = atob(SNDD[k]),
        o = [];
      for (let r = 0; r < 60; r++) {
        const w = [];
        for (let j = 0; j < 110; j++) {
          const i = (r * 110 + j) * 2;
          w.push([b.charCodeAt(i) / 255, b.charCodeAt(i + 1) / 255]);
        }
        o.push(w);
      }
      return S[k] = o;
    }
    const m = make(k),
      n = 4096,
      w0 = 1400,
      R = 60,
      Q = 110,
      out = [];
    const sp = (A, o) => {
      const re = new Float32Array(n);
      for (let i = 0; i < w0; i++) re[i] = A[(o + i) % N] * (.5 - .5 * Math.cos(T * i / w0));
      const [a, b] = fft(re);
      const P = [];
      for (let j = 0; j < Q; j++) {
        const f0 = 40 * Math.pow(190, j / Q),
          f1 = 40 * Math.pow(190, (j + 1) / Q),
          i0 = f0 * n / SR,
          i1 = f1 * n / SR,
          mg = i => {
            const q = Math.floor(i),
              u = i - q;
            return Math.hypot(a[q], b[q]) * (1 - u) + Math.hypot(a[q + 1], b[q + 1]) * u;
          };
        let e = Math.max(mg(i0), mg(i1));
        for (let i = Math.ceil(i0); i <= i1; i++) e = Math.max(e, mg(i));
        P.push(e * .9);
      }
      return P;
    };
    for (let r = 0; r < R; r++) {
      const o = Math.floor(r / R * N),
        f = sp(m.F, o),
        b = sp(m.B, o);
      out.push(f.map((v, j) => {
        const q = v * [.42, .7, .8, .8, .85][k],
          w = b[j] * .5;
        return [Math.min(1, Math.log1p((q + w) * .16) / 2.5), q / (q + w + 1e-6)];
      }));
    }
    return S[k] = out;
  };
  /* the sound as a landscape: newest in front, low to high from left to right */
  const land = (cv, k, t, f) => {
    const d = Math.min(1.5, window.devicePixelRatio || 1),
      W = cv.clientWidth,
      H = cv.clientHeight;
    if (!W) return;
    if (cv.width !== Math.round(W * d)) {
      cv.width = Math.round(W * d);
      cv.height = Math.round(H * d);
    }
    const x = cv.getContext('2d'),
      P = slices(k),
      R = 30;
    x.setTransform(d, 0, 0, d, 0, 0);
    x.clearRect(0, 0, W, H);
    const adv = t * 12,
      i0 = Math.floor(adv),
      fr = adv - i0;
    x.lineJoin = 'round';
    for (let l = R; l >= 0; l--) {
      const g = (l + 0) / R,
        z = (l + fr) / R;
      if (z > 1) continue;
      const row = P[((i0 - l) % 60 + 60) % 60],
        w = W * (1 - .22 * z),
        ox = (W - w) / 2,
        y = H - 10 - H * .60 * z,
        A = H * .44 * (1 - .30 * z),
        al = Math.min(1, (1 - z) * 4) * Math.min(1, (l + fr) * .9 + .1);
      const pt = j => {
        const e = Math.sin(Math.PI * Math.min(1, Math.max(0, (j + 1) / 111)));
        return [ox + w * j / 109, y - A * Math.pow(row[j][0], 1.5) * Math.min(1, e * 5)];
      };
      x.beginPath();
      for (let j = 0; j < 110; j++) {
        const p = pt(j);
        j ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]);
      }
      x.lineTo(ox + w, y + 6);
      x.lineTo(ox, y + 6);
      x.closePath();
      x.fillStyle = 'rgba(246,247,250,' + .92 * al + ')';
      x.fill();
      let a = pt(0),
        c = -1;
      x.beginPath();
      x.moveTo(a[0], a[1]);
      const flush = h => {
        const m = h / 8 * f;
        x.strokeStyle = 'rgba(' + Math.round(40 + 157 * m) + ',' + Math.round(52 - 50 * m) + ',' + Math.round(94 - 64 * m) + ',' + ((.30 + .6 * (h / 8) * (.35 + .65 * f)) * al * (1 - .45 * z)).toFixed(3) + ')';
        x.lineWidth = .9 + 1.1 * (h / 8) * f;
        x.stroke();
      };
      for (let j = 1; j < 110; j++) {
        const p = pt(j),
          h = Math.round(8 * Math.min(1, row[j][1] * row[j][0] * 2.6));
        if (h !== c && c >= 0) {
          flush(c);
          x.beginPath();
          x.moveTo(a[0], a[1]);
        }
        c = h;
        x.lineTo(p[0], p[1]);
        a = p;
      }
      flush(c);
    }
  };
  const stop = () => {
    if (node) {
      try {
        node.g.gain.linearRampToValueAtTime(0, ctx.currentTime + .08);
        node.s.stop(ctx.currentTime + .1);
      } catch (e) {}
      node = null;
    }
  };
  const play = (k, end) => {
    stop();
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      ctx.resume();
    } catch (e) {
      return false;
    }
    const m = make(k).mix,
      b = ctx.createBuffer(1, m.length, SR);
    b.getChannelData(0).set(m);
    const s = ctx.createBufferSource(),
      g = ctx.createGain();
    s.buffer = b;
    s.loop = true;
    s.connect(g);
    g.connect(ctx.destination);
    const n = ctx.currentTime;
    g.gain.setValueAtTime(0, n);
    g.gain.linearRampToValueAtTime(.32, n + .12);
    g.gain.setValueAtTime(.32, n + 5.6);
    g.gain.linearRampToValueAtTime(0, n + 6);
    s.start(n);
    s.stop(n + 6.05);
    const me = node = {
      s,
      g
    };
    s.onended = () => {
      if (node === me) node = null;
      end && end();
    };
    return true;
  };
  /* what the phone's bars show: this moment of the same sound, low in the middle, high at the edges */
  const bars = (k, t, n) => {
    const P = slices(k),
      r = P[Math.floor(t * 12 * 1.6667) % 60],
      m = (n - 1) / 2;
    return Array.from({
      length: n
    }, (_, i) => {
      const u = Math.abs(i - m) / m,
        j = Math.floor(8 + u * 88);
      return Math.max(r[j][0], r[j + 2][0], r[j + 5][0]) * (1 - u * .35);
    });
  };
  return {
    land,
    play,
    stop,
    bars,
    slices,
    make
  };
})();

export { XRAY, SOUND };
