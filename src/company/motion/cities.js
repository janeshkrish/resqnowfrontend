
export function cities(stage, st) {
  const m = stage.one('[data-tn]'),
    h = stage.one('[data-th]');
  if (st) return;
  let off = null;
  stage.see(m, v => {
    if (v && !off) off = stage.loop(n => {
      const u = n / 2800 % 1;
      h.setAttribute('r', 10 + 34 * u);
      h.style.opacity = 1 - u;
      m.querySelectorAll('[data-tr]').forEach(p => {
        p.style.strokeDashoffset = -(n / 60) % 9;
      });
    });
    if (!v && off) {
      off();
      off = null;
    }
  }, .05);
}
