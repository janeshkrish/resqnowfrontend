
export function story(stage, st) {
  if (st) return;
  const E = 'cubic-bezier(.6,0,.2,1)',
    dr = [{
      strokeDasharray: '1 1',
      strokeDashoffset: 1
    }, {
      strokeDasharray: '1 1',
      strokeDashoffset: 0
    }],
    pop = [{
      opacity: 0,
      transform: 'scale(.6)'
    }, {
      opacity: 1,
      transform: 'none'
    }];
  const c = stage.one('[data-cn]');
  stage.see(c, () => {
    [...c.querySelectorAll('[data-c2] i')].forEach((g, i) => stage.run(g, pop, {
      duration: 650,
      delay: 500 + i * 110
    }));
    [...c.querySelectorAll('[data-c1]')].forEach((p, i) => stage.run(p, dr, {
      duration: 1500,
      delay: 1500 + i * 150,
      easing: E
    }));
  }, .3, true);
  const h = stage.one('[data-c3]');
  let off = null;
  stage.see(c, v => {
    if (v && !off) off = stage.loop(n => {
      const u = n / 3000 % 1;
      h.setAttribute('r', 58 + 44 * u);
      h.style.opacity = 1 - u;
    });
    if (!v && off) {
      off();
      off = null;
    }
  }, .1);
  stage.all('.tr3').forEach((t, k) => stage.see(t, () => {
    [...t.querySelectorAll('[data-t2] i')].forEach((g, i) => stage.run(g, pop, {
      duration: 600,
      delay: 400 + k * 200 + i * 110
    }));
    [...t.querySelectorAll('[data-t3]')].forEach((p, i) => stage.run(p, dr, {
      duration: 1100,
      delay: 1300 + i * 160,
      easing: E
    }));
  }, .5, true));
  const m = stage.one('[data-ms]');
  stage.see(m, () => stage.run(m.querySelector('[data-t3]'), dr, {
    duration: 1600,
    delay: 300,
    easing: E
  }), .5, true);
  const l = stage.one('[data-lane]');
  stage.see(l, () => [...l.children].forEach((g, i) => stage.run(g, [{
    transform: 'translateX(-90px)',
    opacity: 0
  }, {
    transform: 'none',
    opacity: 1
  }], {
    duration: 1300,
    delay: 500 - i * 160
  })), .5, true);
  const t = stage.one('[data-tl]');
  stage.see(t, () => {
    [...t.children].forEach((x, i) => {
      stage.run(x.querySelector('[data-tll]'), [{
        transform: 'scaleX(0)'
      }, {
        transform: 'none'
      }], {
        duration: 700,
        delay: 200 + i * 700,
        easing: 'linear'
      });
      stage.run(x.querySelector('.pc'), [{
        opacity: 0,
        transform: 'translateY(22px)'
      }, {
        opacity: 1,
        transform: 'none'
      }], {
        duration: 800,
        delay: 200 + i * 700
      });
    });
  }, .3, true);
}
