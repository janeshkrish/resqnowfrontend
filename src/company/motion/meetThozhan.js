import { tzMount } from "../engines/thozhan";
import { rideAt } from "./ride";

export function filmInit(stage, st) {
  const F = stage.one('[data-film]');
  if (!F) return;
  const el = {};
  F.querySelectorAll('[data-f]').forEach(e => {
    el[e.getAttribute('data-f')] = e;
  });
  const q = (s, r = F) => [...r.querySelectorAll(s)];
  const CH = [0, 4.8, 11, 17, 23.4, 28.4],
    DUR = 37;
  const cl = x => x < 0 ? 0 : x > 1 ? 1 : x,
    out = x => 1 - Math.pow(1 - x, 4),
    io = x => x < .5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2,
    back = x => 1 + 2.1 * Math.pow(x - 1, 3) + 1.1 * Math.pow(x - 1, 2);
  const P = (t, a, b, e = out) => e(cl((t - a) / (b - a)));
  const win = (t, a, b, c, d) => P(t, a, b) * (1 - P(t, c, d, io));
  const key = (t, K) => {
    let i = 0;
    while (i < K.length - 2 && t >= K[i + 1][0]) i++;
    const a = K[i],
      b = K[i + 1],
      u = io(cl((t - a[0]) / (b[0] - a[0] || 1)));
    return a.slice(1).map((v, j) => v + (b[j + 1] - v) * u);
  };
  const vis = (e, o) => {
    e.style.opacity = o;
    e.style.visibility = o > .003 ? 'visible' : 'hidden';
  };
  const words = (e, t, a, d, b) => q('.cw2 i', e).forEach((w, i) => {
    w.style.transform = 'translateY(' + (110 * (1 - P(t, a + i * .11, a + i * .11 + .7)) - 115 * P(t, b + i * .03, b + i * .03 + .4, io)) + '%)';
  });
  const fit = () => {
    const s = el.stage.clientHeight / 738;
    el.in.style.transform = 'translateX(' + (el.stage.clientWidth - 1312 * s) / 2 + 'px) scale(' + s + ')';
  };
  fit();
  stage.listen(window, 'resize', fit);
  let T3 = null;
  const mount = () => {
    if (T3) return;
    const s = Math.round(620 * Math.min(1.4, (window.devicePixelRatio || 1) * el.stage.clientHeight / 738));
    el.cv.width = el.cv.height = s;
    T3 = tzMount(el.cv);
    if (T3) el.cv.classList.add('ok');
    stage.offs.push(() => T3 && T3.kill());
  };
  const rw = q('[data-r]'),
    ln = q('[data-l]'),
    cv = q('[data-c]'),
    bars = q('[data-b]').filter(b => b.tagName === 'U'),
    chb = q('[data-ch]');
  const wave = (t, amp, ph, k) => {
    let d = '';
    for (let x = 0; x <= 700; x += 7) {
      const e = Math.sin(Math.PI * x / 700),
        sp = .35 + .65 * Math.abs(Math.sin(x / 61 + t * 2.7) * Math.sin(x / 143 - t * 1.6));
      const y = 75 + Math.sin(x / 15 * k + t * 9 + ph) * 62 * e * sp * amp;
      d += (x ? 'L' : 'M') + x + ' ' + y.toFixed(1);
    }
    return d;
  };
  const seek = t => {
    stage.ft = t;
    /* where he is */
    const [cx, cy, s] = key(t, [[0, 968, 420, .86], [.9, 968, 392, 1.02], [4.3, 968, 392, 1.02], [5.3, 262, 384, .72], [10.6, 262, 384, .72], [11.6, 656, 412, .74], [14.6, 656, 412, .74], [15.6, 430, 412, .74], [16.7, 430, 412, .74], [17.6, 600, 700, .0001], [31.7, 968, 900, .8], [33, 968, 392, 1.02], [37, 968, 392, 1.04]]);
    const hop = t > 14.2 && t < 15.1 ? Math.sin((t - 14.2) / .9 * Math.PI) * -26 : 0;
    el.tz.style.transform = 'translate(' + cx + 'px,' + (cy + hop) + 'px) scale(' + s + ')';
    el.tz.classList.toggle('top', t > 31);
    const on = t < 17.6 || t > 31.8;
    el.tz.style.visibility = on ? 'visible' : 'hidden';
    if (T3 && on) {
      const wake = P(t, .9, 1.25),
        bl = [2.9, 6.9, 9.4, 13, 16.2, 34.6].some(b => t > b && t < b + .13) ? .05 : 1;
      const hear = win(t, 5, 5.5, 10.4, 10.9),
        think = win(t, 11.4, 11.9, 14, 14.4),
        joy = t > 14.4 && t < 17.6 || t > 1.7 && t < 2.75 || t > 33.2 && t < 36 ? 1 : 0;
      const spin = t < 1.6 ? -.7 * (1 - P(t, .2, 1.6)) : 0;
      T3.draw({
        t,
        open: wake * bl,
        tall: 1 + .24 * hear,
        happy: joy,
        scan: think,
        yaw: spin + .36 * hear + Math.sin(t * 1.7) * .22 * think + (t > 14.8 && t < 17 ? .30 * P(t, 14.8, 15.3) : 0) - (t < 5 ? .22 * P(t, 2, 2.8) * (1 - P(t, 4.2, 5)) : 0) - (t > 32 ? .20 * P(t, 33, 34) : 0),
        pitch: -.04 * hear,
        roll: .07 * hear * Math.sin(t * 1.3) + .06 * think,
        light: .14 + .12 * wake + hear * (.35 + .5 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 3.1))) + .35 * joy,
        lx: .7 * hear + Math.sin(t * 2.4) * .7 * think,
        ly: .4 * think,
        brow: think,
        bob: Math.sin(t * 1.25) * 1.2
      });
    }
    /* 1 name */
    vis(el.s1, 1 - P(t, 4.1, 4.6, io));
    el.ta.style.clipPath = 'inset(-10% ' + (100 - 100 * P(t, 1.3, 2.7, io)) + '% -10% -5%)';
    el.t1.style.transform = 'translateY(' + 24 * (1 - P(t, 2.5, 3.3)) + 'px)';
    el.t1.style.opacity = P(t, 2.5, 3.3);
    el.s1.style.transform = 'translateX(' + -60 * P(t, 4, 4.7, io) + 'px)';
    /* 2 hears */
    const v2 = win(t, 5.1, 5.6, 10.5, 10.95);
    vis(el.s2, v2);
    if (v2 > 0) {
      words(el.l0, t, 5.3, 0, 7.1);
      words(el.l1, t, 7.25, 0, 8.9);
      words(el.l2, t, 9.05, 0, 10.6);
      const am = win(t, 5.2, 5.7, 10.3, 10.8) * (.45 + .55 * Math.abs(Math.sin(t * 2.2)));
      el.wv.setAttribute('d', wave(t, am, 0, 1));
      el.wv2.setAttribute('d', wave(t * .8, am * .75, 1.4, .6));
      el.c2.style.opacity = P(t, 6, 6.6);
    }
    /* 3 understands */
    const v3 = win(t, 11.4, 12, 14.05, 14.4),
      pull = P(t, 13.4, 14.3, io);
    [el.obk, el.ofr].forEach((o, side) => {
      o.style.visibility = v3 > .003 ? 'visible' : 'hidden';
      if (v3 <= .003) return;
      [...o.children].forEach((b, i) => {
        const a = i / 6 * 6.2832 + t * .85,
          z = Math.sin(a),
          r = 455 * (1 - pull),
          k = (.80 + .32 * z) * (1 - .6 * pull);
        const f = z > 0 ? 1 : 0;
        b.style.opacity = f === side ? v3 * P(t, 11.5 + i * .09, 12.1 + i * .09) * (f ? 1 : .55) * (1 - pull * .8) : 0;
        b.style.transform = 'translate(' + (656 + Math.cos(a) * r) + 'px,' + (396 + z * 196 * (1 - pull)) + 'px) translate(-50%,-50%) scale(' + k + ')';
      });
    });
    const v3t = win(t, 11.7, 12.3, 16.5, 16.95);
    vis(el.t3, v3t);
    el.t3.style.transform = 'translateY(' + 26 * (1 - P(t, 11.7, 12.4)) + 'px)';
    const fc = win(t, 14.5, 15, 16.5, 17);
    vis(el.fc, fc);
    el.fc.style.transform = 'translateX(' + (-150 * (1 - P(t, 14.5, 15.4, back)) + 120 * P(t, 16.5, 17, io)) + 'px) scale(' + (.7 + .3 * P(t, 14.5, 15.3, back)) + ')';
    /* 4 fills, 5 sends */
    const pin = P(t, 17, 18.1),
      zo = P(t, 23.3, 24.4, io) * (1 - P(t, 27.6, 28.8, io)),
      v4 = win(t, 17, 17.3, 32.6, 32.7);
    vis(el.fp, v4);
    el.fp.style.transform = 'translate(' + (620 * (1 - pin) - 200 * zo) + 'px,' + -262 * zo + 'px) rotate(' + 5 * (1 - pin) + 'deg) scale(' + (1 + .72 * zo) + ')';
    const v4t = win(t, 17.2, 17.8, 22.9, 23.3);
    vis(el.t4, v4t);
    el.t4.style.transform = 'translateY(' + 26 * (1 - P(t, 17.2, 17.9)) + 'px)';
    vis(el.rw, t > 17.5 && t < 23.5 ? 1 - P(t, 22.9, 23.3, io) : 0);
    rw.forEach((r, i) => {
      const a = 18.1 + i * 1.02;
      const u = P(t, a, a + .55);
      r.style.opacity = u;
      r.style.transform = 'translateX(' + -30 * (1 - u) + 'px)';
      const g = P(t, a + .3, a + .85, io);
      ln[i].style.strokeDashoffset = 1 - g;
      ln[i].style.opacity = g > 0 ? .25 + .75 * (1 - P(t, a + .9, a + 1.5)) : 0;
      cv[i].style.transform = 'scaleX(' + (1 - P(t, a + .7, a + 1.2, io)) + ')';
    });
    const v5 = win(t, 23.9, 24.5, 27.5, 27.9);
    vis(el.t5, v5);
    el.t5.style.transform = 'translateY(' + 26 * (1 - P(t, 23.9, 24.6)) + 'px)';
    const sl = P(t, 25.2, 26.7, io);
    el.kn.style.transform = 'translateX(' + 306 * sl + 'px)';
    el.sf.style.transform = 'scaleX(' + (.08 + .92 * sl) + ')';
    el.sf.style.opacity = sl > 0 ? 1 : 0;
    el.stx.style.opacity = 1 - cl(sl * 2.2);
    el.ok.style.opacity = P(t, 26.7, 27.1);
    el.kn.style.opacity = 1 - P(t, 26.7, 27);
    /* 6 sets off */
    const v6 = win(t, 28.3, 29.3, 32.5, 32.6);
    vis(el.cty, v6);
    el.ov.style.opacity = P(t, 27.9, 28.5);
    if (t > 27.8 && t < 33) rideAt(stage, F, cl((t - 28.9) / 3.4));
    el.t6.style.opacity = P(t, 28.9, 29.6);
    el.t6.style.transform = 'translateY(' + 26 * (1 - P(t, 28.9, 29.6)) + 'px)';
    const v7 = P(t, 31.9, 32.9, io);
    el.ec.style.visibility = v7 > 0 ? 'visible' : 'hidden';
    el.ec.style.clipPath = 'inset(' + (100 - 100 * v7) + '% 0 0 0)';
    el.t7.style.opacity = P(t, 32.7, 33.5);
    el.t7.style.transform = 'translateY(' + 30 * (1 - P(t, 32.7, 33.6)) + 'px)';
    el.wm.style.opacity = P(t, 33.5, 34.2);
    bars.forEach((b, i) => {
      const a = CH[i],
        z = CH[i + 1] || DUR;
      b.style.transform = 'scaleX(' + cl((t - a) / (z - a)) + ')';
      chb[i].classList.toggle('on', t >= a && t < z);
    });
  };
  stage.seekFilm = t => {
    mount();
    seek(t);
  };
  let seen = false,
    off = null,
    last = 0,
    hold = st;
  stage.ft = 0;
  stage.fplay = false;
  const run = () => {
    const go = seen && !hold;
    stage.fplay = go;
    F.classList.toggle('paused', hold);
    el.pp.setAttribute('data-on', hold ? '0' : '1');
    if (go && !off) {
      mount();
      last = performance.now();
      off = stage.loop(n => {
        const dt = Math.min(.1, (n - last) / 1000);
        last = n;
        let t = stage.ft + dt;
        if (t >= DUR) t = 0;
        seek(t);
      });
    }
    if (!go && off) {
      off();
      off = null;
      seek(stage.ft);
    }
  };
  stage.see(el.stage, v => {
    seen = v;
    if (v) mount();
    run();
    if (hold) seek(stage.ft || (st ? 15.8 : 0));
  }, .3);
  const tog = () => {
    hold = !hold;
    run();
  };
  stage.listen(el.pp, 'click', tog);
  stage.listen(el.big, 'click', tog);
  stage.listen(el.ag, 'click', () => {
    hold = false;
    stage.ft = 0;
    run();
    seek(0);
  });
  chb.forEach((b, i) => stage.listen(b, 'click', () => {
    stage.ft = CH[i] + (hold ? 1.6 : .01);
    seek(stage.ft);
    if (!st && hold) {
      hold = false;
      run();
    }
  }));
  stage.setHold = h => {
    hold = h;
    run();
  };
  seek(st ? 15.8 : 0);
}

export function meetThozhan(stage, st) {
  filmInit(stage, st);
  if (st) return;
  const cv = stage.one('[data-cv]');
  if (cv) stage.see(cv, () => {
    cv.querySelectorAll('li').forEach((l, i) => stage.run(l, [{
      opacity: 0,
      transform: 'translate(-24px,-50%)'
    }, {
      opacity: 1,
      transform: 'translate(0,-50%)'
    }], {
      duration: 600,
      delay: i * 55
    }));
    cv.querySelectorAll('path').forEach((p, i) => {
      stage.run(p, [{
        strokeDasharray: '1 1',
        strokeDashoffset: 1
      }, {
        strokeDasharray: '1 1',
        strokeDashoffset: 0
      }], {
        duration: 1100,
        delay: 350 + i * 55,
        easing: 'cubic-bezier(.6,0,.2,1)'
      });
    });
    stage.run(cv.querySelector('.res'), [{
      opacity: 0,
      transform: 'translate(-40px,-50%)'
    }, {
      opacity: 1,
      transform: 'translate(0,-50%)'
    }], {
      duration: 900,
      delay: 1300
    });
  }, .3, true);
  const wk = stage.one('[data-wk]');
  if (wk) stage.see(wk, () => {
    wk.querySelectorAll('path').forEach((p, i) => stage.run(p, [{
      strokeDasharray: '1 1',
      strokeDashoffset: 1
    }, {
      strokeDasharray: '1 1',
      strokeDashoffset: 0
    }], {
      duration: [1500, 700, 500][i],
      delay: [0, 1500, 2200][i],
      easing: 'linear'
    }));
    stage.run(wk.querySelector('.tg'), [{
      opacity: 0,
      transform: 'scaleX(.4)'
    }, {
      opacity: 1,
      transform: 'none'
    }], {
      duration: 500,
      delay: 2100
    });
  }, .4, true);
}
