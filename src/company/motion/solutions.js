
export function solutions(stage, st) {
  const b = stage.one('[data-fleet]'),
    vp = b.parentNode,
    N = [14, 16, 9, 12, 11],
    pt = [...b.querySelectorAll('[data-fr]')],
    mv = [...b.querySelectorAll('[data-fv]')],
    gs = [...b.querySelectorAll('[data-fg],[data-fr],[data-fv]')],
    L = pt.map(p => p.getTotalLength()),
    ps = [.12, .4, .3, .22, .5],
    bars = stage.all('[data-fs]'),
    ft = stage.all('[data-ft]');
  let off = null,
    T = 0,
    last = 0;
  const cam = {
    x: .5,
    y: .5,
    z: 1 / 2.4
  };
  const put = dt => {
    const W = b.clientWidth,
      H = b.clientHeight,
      VW = vp.clientWidth,
      VH = vp.clientHeight,
      s = stage.state.d || 0;
    const at = [];
    pt.forEach((p, i) => {
      const u = (ps[i] + T / (N[i] * 5)) % 1.1,
        q = Math.min(1, u),
        a = p.getPointAtLength(L[i] * q);
      at.push([a.x / 1320, a.y / 1120]);
      p.style.strokeDasharray = L[i] * q + ' 9999';
      mv[i].style.transform = 'translate(' + a.x / 1320 * W + 'px,' + a.y / 1120 * H + 'px)';
      if (bars[i]) bars[i].style.transform = 'scaleX(' + q + ')';
      const m = Math.max(1, Math.ceil(N[i] * (1 - q))),
        t = m + ' min';
      ft.forEach(f => {
        if (f.getAttribute('data-ft') === String(i) && f.textContent !== t) f.textContent = t;
      });
    });
    const to = s ? {
        x: at[s - 1][0],
        y: at[s - 1][1],
        z: 1
      } : {
        x: .5,
        y: .5,
        z: 1 / 2.4
      },
      k = dt ? 1 - Math.pow(.02, dt) : 1;
    for (const q in to) cam[q] += (to[q] - cam[q]) * k;
    const z = Math.max(cam.z, VW / W, VH / H),
      cy = VH * (s ? .42 : .45);
    const lx = Math.min(0, Math.max(VW - W * z, VW / 2 - cam.x * W * z)),
      ly = Math.min(0, Math.max(VH - H * z, cy - cam.y * H * z));
    b.style.transform = 'translate(' + lx + 'px,' + ly + 'px) scale(' + z + ')';
    b.style.setProperty('--k', (1 / z).toFixed(4));
    if (b.s !== s) {
      b.s = s;
      gs.forEach(g => {
        const i = g.getAttribute('data-fg') || g.getAttribute('data-fr') || g.getAttribute('data-fv');
        g.classList.toggle('dim', !!s && Number(i) !== s - 1);
      });
    }
  };
  stage.fput = () => put(0);
  put(0);
  if (!st) stage.see(b, v => {
    if (v && !off) {
      last = performance.now();
      off = stage.loop(n => {
        const dt = Math.min(.1, (n - last) / 1000);
        T += dt;
        last = n;
        put(dt);
      });
    }
    if (!v && off) {
      off();
      off = null;
    }
  }, .05);
  stage.listen(window, 'resize', stage.fput);
  stage.every(vp, 5200, () => {
    if (!stage.held.d) stage.setState(s => ({
      d: ((s.d || 0) + 1) % 6
    }));
  });
}
