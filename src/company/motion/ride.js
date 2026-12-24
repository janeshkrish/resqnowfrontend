/** The technician's ride, in the app and on the fine-line map, always in step. */
export function rideAt(stage, box, p) {
  box.querySelectorAll('[data-ride],[data-fine]').forEach(s => {
    const fine = s.hasAttribute('data-fine'),
      d = s.querySelector('[data-d]');
    if (!d.L) d.L = d.getTotalLength();
    const a = d.getPointAtLength(d.L * p);
    d.style.strokeDasharray = d.L * p + ' 9999';
    d.style.opacity = p > .004 ? 1 : 0;
    const m = Math.ceil(8 * (1 - p)),
      t = m > 0 ? m + ' min' : 'Here';
    if (fine) {
      const vb = d.ownerSVGElement.viewBox.baseVal;
      s.querySelector('[data-fmv]').style.transform = 'translate(' + a.x / vb.width * s.clientWidth + 'px,' + a.y / vb.height * s.clientHeight + 'px)';
      const f = s.querySelector('[data-fmin]');
      if (f.textContent !== t) f.textContent = t;
    } else {
      s.querySelector('[data-mv]').style.transform = 'translate(' + a.x + 'px,' + a.y + 'px)';
      if (s.t !== t) {
        s.t = t;
        const n = Math.max(1, m);
        s.querySelector('[data-min]').textContent = n + ' min';
        s.querySelector('[data-eta]').textContent = n + ' min';
        s.querySelector('[data-km]').textContent = (n * .2).toFixed(1) + ' km away \u00b7 live traffic';
      }
    }
  });
}

export function rides(stage, box) {
  let off = null,
    t0 = 0;
  const st = stage.still();
  rideAt(stage, box, .42);
  if (st) return;
  stage.see(box, v => {
    if (v && !off) {
      t0 = performance.now();
      off = stage.loop(n => {
        const u = (n - t0) / 1000 % 16;
        rideAt(stage, box, stage.cl(u / 13));
      });
    }
    if (!v && off) {
      off();
      off = null;
    }
  }, .15);
}
