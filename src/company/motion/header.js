/** The glass bar: a light that follows the pointer, a drop that slides under the words, and a slimmer bar once you scroll. */
export function glass(stage) {
  const h = stage.one('[data-hd]');
  if (!h) return;
  const bar = h.querySelector('[data-bar]'),
    blob = h.querySelector('[data-blob]'),
    prg = h.querySelector('[data-prg]'),
    nav = h.querySelector('.nav'),
    st = stage.still();
  let act = 0,
    mini = null,
    dk = null,
    up = null;
  const put = e => {
    if (!e) {
      blob.style.opacity = 0;
      return;
    }
    const cold = blob.style.opacity !== '1';
    if (cold) blob.style.transition = 'opacity .25s';
    blob.style.transform = 'translateX(' + (e.parentNode === nav ? e.offsetLeft : e.parentNode.offsetLeft) + 'px)';
    blob.style.width = e.offsetWidth + 'px';
    blob.style.opacity = 1;
    if (cold) {
      void blob.offsetWidth;
      blob.style.transition = '';
    }
  };
  const rest = stage.rest = () => put(nav.querySelector(':scope > .dd > .open') || nav.querySelector('.on'));
  [...nav.querySelectorAll(':scope > a,:scope > .dd > button')].forEach(e => {
    stage.listen(e, 'pointerenter', () => put(e));
    stage.listen(e, 'focus', () => put(e));
  });
  stage.listen(nav, 'pointerleave', rest);
  stage.listen(nav, 'focusout', rest);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(rest);
  rest();
  const mv = e => {
    const r = bar.getBoundingClientRect();
    if (e.clientY > r.bottom + 160) return;
    act = performance.now();
    h.style.setProperty('--mx', (e.clientX - r.left).toFixed(0) + 'px');
    h.style.setProperty('--my', (e.clientY - r.top).toFixed(0) + 'px');
  };
  stage.listen(window, 'pointermove', mv, {
    passive: true
  });
  const shut = e => {
    if (stage.state.menu && (e.type === 'keyup' ? e.key === 'Escape' : !h.contains(e.target))) stage.setState({
      menu: 0
    });
  };
  stage.listen(document, 'pointerdown', shut);
  stage.listen(h, 'keyup', shut);
  const sc = e => {
    const t = e && e.target && e.target !== document && e.target.scrollHeight ? e.target : document.scrollingElement;
    if (!t || t !== document.scrollingElement && !t.contains(stage.root)) return;
    const y = t.scrollTop,
      m = y > 40;
    if (m !== mini) {
      mini = m;
      h.classList.toggle('mini', m);
    }
    prg.style.transform = 'scaleX(' + stage.cl(y / Math.max(1, t.scrollHeight - t.clientHeight)) + ')';
    const c = h.getBoundingClientRect().top + 34,
      foot = stage.one('.ft'),
      u = !!foot && foot.getBoundingClientRect().top < c - 50;
    if (u !== up) {
      up = u;
      h.classList.toggle('up', u);
    }
    const d = stage.all('[data-dark]').some(x => {
      const q = x.getBoundingClientRect();
      return q.top < c && q.bottom > c;
    });
    if (d !== dk) {
      dk = d;
      h.classList.toggle('dk', d);
    }
  };
  stage.listen(document, 'scroll', sc, {
    passive: true,
    capture: true
  });
  sc();
  if (!st) {
    let last = 0;
    stage.see(bar, v => {
      if (stage.goff) {
        stage.goff();
        stage.goff = null;
      }
      if (v) stage.goff = stage.loop(n => {
        if (n - last < 33 || n - act < 1600) return;
        last = n;
        h.style.setProperty('--mx', (50 + 46 * Math.sin(n / 3600)).toFixed(1) + '%');
        h.style.setProperty('--my', (30 + 30 * Math.sin(n / 2300)).toFixed(0) + '%');
      });
    }, 0);
  }
}
