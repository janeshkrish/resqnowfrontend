import { engines } from "./dispatchEngine";

export function platform(stage, st) {
  engines(stage, st);
  stage.every(stage.one('[data-tabs]'), 3800, () => {
    if (!stage.held.a) stage.setState(s => ({
      a: (s.a + 1) % 5
    }));
  });
  if (st) return;
  const q = stage.one('.qu');
  stage.see(q, () => {
    [...q.querySelectorAll('svg')].forEach((s, k) => [...s.querySelectorAll('circle,path,line')].forEach((e, i, all) => stage.run(e, [{
      opacity: 0
    }, {
      opacity: 1
    }], {
      duration: 500,
      delay: 200 + k * 120 + i * Math.min(40, 1100 / all.length)
    })));
    const h = q.querySelector('.hand');
    stage.run(h, [{
      transform: 'rotate(-160deg)'
    }, {
      transform: 'rotate(48deg)'
    }], {
      duration: 2200,
      delay: 400
    });
  }, .3, true);
  const c = stage.one('[data-ch2]');
  stage.see(c, () => {
    const d = (q, delay, duration) => stage.run(c.querySelector(q), [{
      strokeDasharray: '1 1',
      strokeDashoffset: 1
    }, {
      strokeDasharray: '1 1',
      strokeDashoffset: 0
    }], {
      duration,
      delay,
      easing: 'cubic-bezier(.45,0,.3,1)'
    });
    d('[data-b1]', 200, 1100);
    d('[data-b2]', 1400, 700);
    d('[data-b3]', 2200, 1100);
    [...c.querySelectorAll('[data-pt]')].forEach((p, i) => stage.run(p, [{
      opacity: 0
    }, {
      opacity: 1
    }], {
      duration: 300,
      delay: [150, 1300, 2100, 3250][i]
    }));
  }, .35, true);
}
