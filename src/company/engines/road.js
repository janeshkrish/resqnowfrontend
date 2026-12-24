/* The road: hills of the Western Ghats, the wind farms outside Coimbatore, and one rescue, told in step with the phone.
   ROAD(canvas, {car, tow}, wrap) -> draw(film time, clock) */
const ROAD = (cv, src, wrap, park) => {
  const x = cv.getContext('2d'),
    I = {};
  const OY = park ? 210 : 0;
  let W = 0,
    H = 0,
    d = 1,
    s = 1,
    L = null,
    acc = 0,
    pt = 0;
  for (const k in src) {
    I[k] = new Image();
    I[k].onload = () => { if (cv.onready) cv.onready(); };
    I[k].src = src[k];
  }
  const cl = v => v < 0 ? 0 : v > 1 ? 1 : v,
    sm = v => {
      v = cl(v);
      return v * v * (3 - 2 * v);
    },
    V = 640,
    STOP = 2.6,
    GO = 26.3,
    END = 30,
    T = Math.PI * 2;
  /* how far the world has moved by film time t: rolling to a stop, still, then away again */
  const dist = t => {
    let q = Math.min(t, STOP),
      u = q / STOP,
      a = V * STOP * (u - u * u * u / 3 * 1);
    a = V * (q - q * q / (2 * STOP));
    if (t > GO) {
      const g = t - GO,
        G = END - GO;
      a += V * g * g / (2 * G);
    }
    return a;
  };
  const CAR = {
      w: 1680,
      h: 656,
      y: 640,
      wh: [[247, 511, 97], [1329, 511, 97]]
    },
    TOW = {
      w: 1416,
      h: 708,
      y: 678,
      wh: [[331, 561, 66], [616, 561, 66], [1116, 561, 68]]
    };
  const cut = {};
  const wheel = (k, V0) => {
    if (cut[k]) return cut[k];
    const im = I[k];
    if (!im.complete || !im.naturalWidth) return null;
    return cut[k] = V0.wh.map(([a, b, r]) => {
      const c = document.createElement('canvas');
      c.width = c.height = 2 * r;
      const q = c.getContext('2d');
      q.beginPath();
      q.arc(r, r, r - .5, 0, T);
      q.clip();
      q.drawImage(im, a - r, b - r, 2 * r, 2 * r, 0, 0, 2 * r, 2 * r);
      return c;
    });
  };
  const tile = (w, h, fn) => {
    const c = document.createElement('canvas');
    c.width = Math.round(w * d * s);
    c.height = Math.round(h * d * s);
    const q = c.getContext('2d');
    q.scale(d * s, d * s);
    q.lineCap = 'round';
    q.lineJoin = 'round';
    fn(q, w, h);
    return {
      c,
      w,
      h
    };
  };
  /* one range of hills, engraved in fine lines. Repeats after w */
  const hills = (w, h, top, A, n, gap, a, f0, f1) => tile(w, h, q => {
    const P = [[1, .52, .4], [2, .30, 2.1], [3, .22, 4.4], [5, .12, 1.2], [9, .055, 3.3], [16, .026, .6]].map(([k, m, p]) => [k + A.k, m, p + A.p]);
    const f = u => {
      let v = 0;
      P.forEach(([k, m, p]) => v += m * Math.sin(u / w * T * Math.round(k) + p));
      return Math.pow(cl(.5 + v * .62), 1.25);
    };
    const yy = (u, j) => top + (1 - f(u)) * A.h + j * gap + A.h * .10 * j / n * Math.sin(u / w * T * 11 + j * .22) * f(u);
    const path = j => {
      q.beginPath();
      for (let u = -4; u <= w + 4; u += 4) u < 0 ? q.moveTo(u, yy(u, j)) : q.lineTo(u, yy(u, j));
    };
    path(0);
    q.lineTo(w + 4, h);
    q.lineTo(-4, h);
    q.closePath();
    const g = q.createLinearGradient(0, top, 0, h);
    g.addColorStop(0, f0);
    g.addColorStop(1, f1);
    q.fillStyle = g;
    q.fill();
    for (let j = 0; j < n; j++) {
      path(j);
      q.strokeStyle = 'rgba(34,48,92,' + (a * Math.pow(1 - j / n, 1.5)).toFixed(3) + ')';
      q.lineWidth = j ? .75 : 1.25;
      q.stroke();
    }
    A.f = u => yy((u % w + w) % w, 0);
  });
  const palm = (q, px, py, z, lean) => {
    const top = [px + lean * z, py - 92 * z],
      N = 'rgba(28,42,84,';
    q.strokeStyle = N + '.5)';
    q.lineWidth = 1.7 * z;
    q.beginPath();
    q.moveTo(px, py);
    q.quadraticCurveTo(px + lean * .15 * z, py - 50 * z, top[0], top[1]);
    q.stroke();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * (.02 + i / 9 * .96),
        l = (30 + 7 * Math.sin(i * 2.3)) * z,
        dp = (16 + 9 * Math.abs(Math.cos(a))) * z;
      const e = [top[0] + Math.cos(a) * l * 1.12, top[1] + Math.sin(a) * l * .62 + dp * .7],
        c = [top[0] + Math.cos(a) * l * .62, top[1] + Math.sin(a) * l * .86];
      q.strokeStyle = N + '.42)';
      q.lineWidth = .9 * z;
      q.beginPath();
      q.moveTo(...top);
      q.quadraticCurveTo(...c, ...e);
      q.stroke();
      q.lineWidth = .55 * z;
      q.strokeStyle = N + '.36)';
      for (let k = 2; k < 11; k++) {
        const u = k / 11,
          v = 1 - u,
          X = v * v * top[0] + 2 * v * u * c[0] + u * u * e[0],
          Y = v * v * top[1] + 2 * v * u * c[1] + u * u * e[1],
          ll = 9 * z * Math.sin(Math.PI * (.12 + .8 * u));
        q.beginPath();
        q.moveTo(X, Y);
        q.lineTo(X + Math.cos(a) * 2.6 * z, Y + ll);
        q.stroke();
      }
    }
  };
  const G = 330; /* where wheels touch the road, from the top of the strip */
  const make = () => {
    L = {};
    const a = {
        h: 118,
        k: 0,
        p: 0
      },
      b = {
        h: 84,
        k: 1,
        p: 2.2
      },
      c = {
        h: 44,
        k: 1,
        p: 4.6
      };
    L.a = hills(2600, 330, 30, a, 22, 6.6, .30, '#E3E8F1', '#F3F5F9');
    L.b = hills(2200, 330, 118, b, 17, 6.4, .34, '#E8ECF3', '#F5F6FA');
    L.c = hills(1800, 330, 206, c, 10, 6, .32, '#EDF0F5', '#F6F7FA');
    L.A = a;
    L.B = b;
    L.C = c;
    L.t = tile(1800, 330, q => {
      [[60, .62, 8], [96, .86, -7], [128, .7, 9], [402, .8, 11], [436, .58, -6], [688, .95, 7], [722, .7, 14], [905, .62, -8], [942, .9, 12], [985, .7, 5], [1236, .82, -9], [1268, .6, 8], [1470, .92, 10], [1502, .72, -8], [1690, .66, 7], [1724, .84, 12]].forEach(([u, z, l]) => palm(q, u, 292, z, l));
    });
    /* the roadside: crash barrier, lamps, and the kilometre stone every Indian driver knows */
    L.r = tile(1440, 330, q => {
      const N = 'rgba(28,42,84,';
      for (const u of [300, 1020]) {
        q.strokeStyle = N + '.5)';
        q.lineWidth = 2.4;
        q.beginPath();
        q.moveTo(u, 304);
        q.lineTo(u, 150);
        q.quadraticCurveTo(u, 126, u + 26, 124);
        q.lineTo(u + 46, 123);
        q.stroke();
        q.lineWidth = 4;
        q.beginPath();
        q.moveTo(u + 34, 124.500);
        q.lineTo(u + 56, 124);
        q.stroke();
      }
      for (let u = 0; u < 1440; u += 60) {
        q.fillStyle = '#A9B2C6';
        q.fillRect(u + 27, 280, 5, 24);
      }
      const g = q.createLinearGradient(0, 274, 0, 292);
      [[0, '#F9FAFC'], [.22, '#C9D0DE'], [.42, '#F1F3F8'], [.6, '#AEB7CA'], [.8, '#E3E7EF'], [1, '#B4BDCF']].forEach(z => g.addColorStop(...z));
      q.fillStyle = g;
      q.fillRect(0, 274, 1440, 17);
      for (let u = 30; u < 1440; u += 120) {
        q.fillStyle = '#C5021E';
        q.fillRect(u - 3, 279, 6, 6);
      }
      const k = 690;
      q.fillStyle = '#FFFFFF';
      q.strokeStyle = N + '.5)';
      q.lineWidth = 1.2;
      q.beginPath();
      q.moveTo(k, 316);
      q.lineTo(k, 272);
      q.quadraticCurveTo(k, 252, k + 23, 252);
      q.quadraticCurveTo(k + 46, 252, k + 46, 272);
      q.lineTo(k + 46, 316);
      q.closePath();
      q.fill();
      q.save();
      q.clip();
      q.fillStyle = '#F2B705';
      q.fillRect(k, 250, 46, 21);
      q.restore();
      q.stroke();
      q.fillStyle = '#0B1228';
      q.textAlign = 'center';
      q.font = '600 9px "Noto Sans Tamil",Archivo,sans-serif';
      q.fillText('கோவை', k + 23, 285);
      q.font = '700 17px Archivo,sans-serif';
      q.fillText('12', k + 23, 304);
      q.font = '600 8.500px Archivo,sans-serif';
      q.fillText('NH 544', k + 23, 266);
    });
  };
  const fit = () => {
    d = Math.min(1.5, window.devicePixelRatio || 1);
    W = cv.clientWidth;
    H = cv.clientHeight - OY;
    if (!W || H <= 0) return false;
    s = Math.max(.74, Math.min(1.16, W / 1412));
    cv.width = Math.round(W * d);
    cv.height = Math.round((H + OY) * d);
    make();
    return true;
  };
  const lay = (t, off, y) => {
    const p = t.w,
      w = t.w * s,
      o = (off % p + p) % p;
    for (let X = -o * s; X < W; X += w) if (X + w > 0) x.drawImage(t.c, X, y, w, t.h * s);
  };
  const turb = (u, by, z, ang) => {
    const h = 74 * z,
      hy = by - h;
    x.strokeStyle = 'rgba(40,54,98,.62)';
    x.lineWidth = Math.max(1, 1.9 * z * s);
    x.beginPath();
    x.moveTo(u * s, by * s);
    x.lineTo(u * s, hy * s);
    x.stroke();
    for (let i = 0; i < 3; i++) {
      const a = ang + i * T / 3,
        c = Math.cos(a),
        q = Math.sin(a),
        r = 40 * z;
      x.lineWidth = Math.max(.9, 1.7 * z * s);
      x.strokeStyle = 'rgba(40,54,98,.7)';
      x.beginPath();
      x.moveTo(u * s, hy * s);
      x.lineTo((u + c * r * .8) * s, (hy + q * r * .8) * s);
      x.stroke();
      x.strokeStyle = 'rgba(197,2,30,.85)';
      x.beginPath();
      x.moveTo((u + c * r * .8) * s, (hy + q * r * .8) * s);
      x.lineTo((u + c * r) * s, (hy + q * r) * s);
      x.stroke();
    }
    x.fillStyle = '#33426F';
    x.beginPath();
    x.arc(u * s, hy * s, 2.2 * z * s, 0, T);
    x.fill();
  };
  const car = (k, V0, X, w, roll, tilt, dy) => {
    const im = I[k];
    if (!im.complete || !im.naturalWidth) return;
    const z = w / V0.w * s,
      y = (G + dy) * s - V0.y * z,
      wh = wheel(k, V0);
    x.save();
    x.translate(X * s, y);
    if (tilt) {
      x.translate(V0.wh[1][0] * z, V0.y * z);
      x.rotate(tilt);
      x.translate(-V0.wh[1][0] * z, -V0.y * z);
    }
    x.drawImage(im, 0, 0, V0.w * z, V0.h * z);
    if (wh && roll) V0.wh.forEach(([a, b, r], i) => {
      x.save();
      x.translate(a * z, b * z);
      x.rotate(roll / (V0 === CAR ? 129 : 114) * V0.w / w);
      x.drawImage(wh[i], -r * z, -r * z, 2 * r * z, 2 * r * z);
      x.restore();
    });
    x.restore();
  };
  const glow = (X, Y, r, col, a) => {
    if (a < .01) return;
    const g = x.createRadialGradient(X * s, Y * s, 0, X * s, Y * s, r * s);
    g.addColorStop(0, 'rgba(' + col + ',' + a + ')');
    g.addColorStop(.25, 'rgba(' + col + ',' + a * .45 + ')');
    g.addColorStop(1, 'rgba(' + col + ',0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(X * s, Y * s, r * s, 0, T);
    x.fill();
  };
  const CW = 268,
    TW = 424,
    CX = 566,
    TX = 72;
  const lb = wrap ? [...wrap.querySelectorAll('[data-rl]')] : [];
  const say = (i, X, Y, a, txt) => {
    const e = lb[i];
    if (!e) return;
    if (e.a !== a) {
      e.a = a;
      e.style.opacity = a;
    }
    if (a > 0) e.style.transform = 'translate(' + (X * s).toFixed(1) + 'px,' + (cv.offsetTop + Y * s).toFixed(1) + 'px) translate(-50%,-100%)';
    if (txt && e.t !== txt) {
      e.t = txt;
      e.querySelector('u').textContent = txt;
    }
  };
  let b0 = 0;
  const draw = (t, n) => {
    if (!L && !fit()) return;
    if (park) {
      t = 6;
      acc = -620;
    }
    if (t < pt - 20) acc += dist(END);
    pt = t;
    const D = acc + dist(t),
      sec = n / 1000;
    x.setTransform(d, 0, 0, d, 0, OY * d);
    x.clearRect(0, -OY, W, H + OY);
    lay(L.a, D * .05, 0);
    {
      const p = 2200,
        o = D * .11,
        B = [[180, .7], [330, .95], [505, .78], [1020, .9], [1190, .72], [1660, .92], [1830, .74]];
      B.forEach(([u, z], i) => {
        let X = ((u - o) % p + p) % p;
        for (; X * s < W + 80; X += p) turb(X, L.B.f(u) + 7, z, sec * (.9 + .13 * i) + i * 1.3);
        if (X - p < 60) turb(X - p, L.B.f(u) + 7, z, sec * (.9 + .13 * i) + i * 1.3);
      });
      lay(L.b, o, 0);
    }
    lay(L.c, D * .24, 0);
    lay(L.t, D * .42, 0);
    /* the road */
    const y0 = 303 * s;
    const g = x.createLinearGradient(0, y0, 0, H);
    g.addColorStop(0, '#DDE2EB');
    g.addColorStop(.3, '#E6EAF1');
    g.addColorStop(1, '#F1F3F7');
    x.fillStyle = g;
    x.fillRect(0, y0, W, H - y0);
    x.fillStyle = 'rgba(255,255,255,.95)';
    x.fillRect(0, y0 + 5 * s, W, 2.6 * s);
    lay(L.r, D, 0);
    x.fillStyle = 'rgba(255,255,255,.98)';
    const dash = 150,
      od = (D % dash + dash) % dash;
    for (let X = -od; X * s < W; X += dash) {
      x.beginPath();
      x.moveTo((X + 6) * s, 343 * s);
      x.lineTo((X + 76) * s, 343 * s);
      x.lineTo((X + 70) * s, 347.5 * s);
      x.lineTo(X * s, 347.5 * s);
      x.fill();
    }
    /* parked: the bike, and the truck that rolls in with a car on its back */
    if (park) {
      if (!b0) b0 = n;
      const u = cl((n - b0) / 2600),
        e = 1 - Math.pow(1 - u, 3),
        U = W / s,
        bw = U * .235,
        w = U * .575,
        X = U * .395 - (1 - e) * U * .42,
        z = w / TOW.w;
      if (I.bike.complete && I.bike.naturalWidth) {
        const h = bw * 770 / 1240;
        x.drawImage(I.bike, U * .052 * s, (G + 8 - h * .966) * s, bw * s, h * s);
      }
      if (n) {
        const roll = (1 - e) * -U * .42 + .001,
          cw = w * .535;
        x.save();
        car('car', CAR, X + w * .068, cw, 0, 0, 6 - (TOW.y - 371) * z + 1);
        x.restore();
        car('tow', TOW, X, w, roll, 0, 6);
        const bl = Math.floor(n / 300) % 2;
        [[1040, 0], [1160, 1]].forEach(([a, i]) => glow(X + a * z, G + 6 - (678 - 34) * z, 70, i ? '255,52,60' : '255,70,50', i === bl ? .7 : .08));
      }
      return;
    }
    /* the call for help goes out */
    const call = cl((t - 10.6) / .5) * (1 - cl((t - 14.6) / .8));
    if (call > 0) {
      x.save();
      x.beginPath();
      x.rect(0, 0, W, y0 + 4 * s);
      x.clip();
      for (let i = 0; i < 4; i++) {
        const u = ((t - 10.6) / 3.2 + i / 4) % 1,
          r = 30 + 560 * u;
        x.strokeStyle = 'rgba(197,2,30,' + (.55 * call * Math.pow(1 - u, 1.6)).toFixed(3) + ')';
        x.lineWidth = 1.8 * s;
        x.beginPath();
        x.arc((CX + CW * .5) * s, (G - 60) * s, r * s, Math.PI, T);
        x.stroke();
      }
      x.restore();
    }
    /* help arrives, then falls back as the car drives on */
    const p = cl((t - 14.4) / 5.8),
      e = 1 - Math.pow(1 - p, 2.1),
      away = t > GO ? dist(t) - dist(GO) : 0,
      own = t > GO + 1 ? V * .5 * Math.pow(t - GO - 1, 2) / (END - GO) : 0;
    const tx = TX - (TW + 70) * (1 - e) - Math.max(0, away - own);
    if (t > 14.3 && tx > -TW - 60) {
      car('tow', TOW, tx, TW, tx - TX + (t > GO ? away : 0) + .001, 0, 3);
      const z = TW / 1416,
        bl = Math.floor(n / 260) % 2;
      [[1040, 0], [1160, 1]].forEach(([a, i]) => glow(tx + a * z, G + 3 - (678 - 34) * z, 40, i ? '255,52,60' : '255,70,50', i === bl ? .85 : .12));
      say(1, tx + TW * .72, G - 224, t > 14.9 && t < 26 ? 1 : 0, t < 20.2 ? 'Help, ' + Math.max(1, Math.ceil(8 * (1 - p))) + ' min' : t < 22 ? 'Help is here' : t < 24 ? 'Fitting the spare' : 'All done');
    } else say(1, 0, 0, 0);
    /* the car that stopped: low at the back until the wheel is changed */
    const v = t < STOP ? 1 - t / STOP : t > GO ? (t - GO) / (END - GO) : 0,
      sag = sm((t - 1.2) / 1.2) * (1 - sm((t - 23) / 1)),
      dv = t < STOP ? -Math.sin(cl(t / STOP) * Math.PI) * .006 : 0;
    const bob = v > .05 ? Math.sin(D / 34) * .5 * v : 0;
    car('car', CAR, CX, CW, D, sag * -.011 - dv, 3 + bob);
    if (t > 1.6 && t < 24.6) {
      const on = n % 760 < 380 ? 1 : .0,
        z = CW / 1680;
      glow(CX + 62 * z, G - (640 - 220) * z, 26, '255,150,20', on * .95);
      glow(CX + 1590 * z, G - (640 - 330) * z, 24, '255,150,20', on * .9);
    }
    say(0, CX + CW * .52, G - 112, t > 1.8 && t < 14.2 ? 1 : t > 24.8 && t < 29 ? 1 : 0, t < 20 ? t < 10.9 ? 'Flat tyre' : 'Asking for help' : 'Moving again');
    if (lb[0]) lb[0].classList.toggle('g', t > 20);
  };
  return {
    draw,
    fit,
    D: dist
  };
};

export { ROAD };
