(function () {
  var scenes = Array.prototype.slice.call(document.querySelectorAll('[data-scene]'));
  if (!scenes.length) return;

  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var ticking = false;
  var bound = false;

  function clamp01(t) { return t < 0 ? 0 : (t > 1 ? 1 : t); }
  function ease(t) { return t * t * (3 - 2 * t); }
  function seg(p, a, b) { return clamp01((p - a) / (b - a)); }
  function set(st, k, v) { st.style.setProperty(k, v); }

  function progressOf(sec) {
    var total = sec.offsetHeight - window.innerHeight;
    if (total <= 0) return 0;
    return clamp01(-sec.getBoundingClientRect().top / total);
  }

  function swap(st, p) {
    var z = ease(seg(p, 0, 0.72));
    var rev = ease(seg(p, 0.46, 0.80));
    set(st, '--s', (1 + 1.5 * z).toFixed(4));
    set(st, '--oa', (1 - seg(p, 0.20, 0.50)).toFixed(4));
    set(st, '--ov', (seg(p, 0.05, 0.50) * 0.90).toFixed(4));
    set(st, '--ob', rev.toFixed(4));
    set(st, '--yb', ((1 - rev) * 46).toFixed(2) + 'px');
    set(st, '--sb', (0.96 + 0.04 * rev).toFixed(4));
  }

  function chapters(st, p) {
    var c = ease(seg(p, 0.46, 0.78));
    var outA = seg(p, 0.36, 0.52);
    var inB = seg(p, 0.50, 0.66);
    set(st, '--ca', (1 - c).toFixed(4));
    set(st, '--cb', c.toFixed(4));
    set(st, '--sa', (1 - 0.06 * c).toFixed(4));
    set(st, '--sb2', (1.06 - 0.06 * c).toFixed(4));
    set(st, '--ta', (1 - ease(outA)).toFixed(4));
    set(st, '--tb', ease(inB).toFixed(4));
    set(st, '--ya', (-26 * ease(outA)).toFixed(1) + 'px');
    set(st, '--yb2', (26 * (1 - ease(inB))).toFixed(1) + 'px');
  }

  function steps(st, p) {
    var wins = [[0.10, 0.32], [0.28, 0.50], [0.46, 0.68]];
    for (var i = 0; i < wins.length; i++) {
      var t = ease(seg(p, wins[i][0], wins[i][1]));
      set(st, '--r' + (i + 1), t.toFixed(4));
      set(st, '--ry' + (i + 1), ((1 - t) * 26).toFixed(1) + 'px');
    }
  }

  function draw() {
    ticking = false;
    for (var i = 0; i < scenes.length; i++) {
      var sec = scenes[i];
      var st = sec.firstElementChild;
      if (!st) continue;
      var p = progressOf(sec);
      set(st, '--p', p.toFixed(4));
      var kind = sec.getAttribute('data-scene');
      if (kind === 'swap') swap(st, p);
      else if (kind === 'chapters') chapters(st, p);
      else if (kind === 'steps') steps(st, p);
    }
  }

  function onScroll() {
    if (!ticking) { ticking = true; window.requestAnimationFrame(draw); }
  }

  function clear() {
    for (var i = 0; i < scenes.length; i++) {
      var st = scenes[i].firstElementChild;
      if (st) st.removeAttribute('style');
    }
  }

  function sync() {
    if (mq.matches) {
      if (bound) {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
        window.removeEventListener('orientationchange', onScroll);
        bound = false;
      }
      clear();
    } else {
      if (!bound) {
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll);
        window.addEventListener('orientationchange', onScroll);
        bound = true;
      }
      draw();
    }
  }

  if (mq.addEventListener) mq.addEventListener('change', sync);
  else if (mq.addListener) mq.addListener(sync);

  sync();
})();
