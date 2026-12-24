import { tzMount } from "../engines/thozhan";

/** Thozhan, live: looks at the pointer, blinks, breathes. Drawn only while it can be seen. */
export function thozhan(stage, cv) {
  let T = null,
    off = null;
  const want = {},
    cur = {
      open: 1,
      tall: 1,
      happy: 0,
      scan: 0,
      yaw: 0,
      pitch: 0,
      roll: 0,
      light: .3,
      lx: 0,
      ly: 0,
      brow: 0
    };
  let mx = 0,
    my = 0,
    act = 0;
  const mv = e => {
    const r = cv.getBoundingClientRect();
    mx = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / 620));
    my = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / 420));
    act = performance.now();
  };
  stage.listen(window, 'pointermove', mv, {
    passive: true
  });
  const api = {
    mood(m) {
      Object.assign(want, {
        tall: 1,
        happy: 0,
        scan: 0,
        roll: 0,
        light: .3,
        brow: 0,
        ...m
      });
    }
  };
  api.mood({});
  cv.tz = api;
  const st = stage.still();
  const pose = n => {
    const idle = n - act > 2600;
    const lx = idle ? Math.sin(n / 2900) * .55 : mx,
      ly = idle ? Math.sin(n / 4100) * .25 : -my;
    const to = {
      ...want,
      yaw: lx * .42,
      pitch: ly * -.16 - .02,
      lx: lx * .9,
      ly: ly * .8,
      open: n % 5200 < 130 || n % 5200 > 260 && n % 5200 < 340 && Math.floor(n / 5200) % 3 === 0 ? .04 : 1
    };
    for (const q in to) cur[q] += (to[q] - cur[q]) * (q === 'open' ? .5 : q === 'happy' ? .3 : .11);
    cur.t = n / 1000;
    cur.bob = Math.sin(n / 800) * .8;
    return {
      ...cur,
      light: cur.light + (want.talk ? .35 * Math.abs(Math.sin(n / 90) * Math.sin(n / 210)) : .06 * Math.sin(n / 700))
    };
  };
  stage.see(cv, v => {
    if (v) {
      if (!T) {
        const d = Math.min(1.5, window.devicePixelRatio || 1);
        cv.width = cv.height = Math.round(cv.clientWidth * d);
        T = tzMount(cv);
        if (T) cv.classList.add('ok');
      }
      if (T && !off) {
        if (st) T.draw({
          light: .3
        });else {
          let last = 0;
          off = stage.loop(n => {
            if (n - last < 15) return;
            last = n;
            T.draw(pose(n));
          });
        }
      }
    } else if (off) {
      off();
      off = null;
    }
  }, 0);
  stage.offs.push(() => T && T.kill());
}
