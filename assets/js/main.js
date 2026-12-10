/* Hesham Designer — motion + lightbox
   Everything here is progressive: the page reads fine without it. */
(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- header + scroll progress ---------- */
  var header = document.getElementById('siteHeader');
  var bar = document.getElementById('progress');
  var ticking = false;

  function onScroll() {
    var y = window.pageYOffset || document.documentElement.scrollTop;
    if (header) header.classList.toggle('is-stuck', y > 24);
    if (bar) {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var p = h > 0 ? Math.min(y / h, 1) : 0;
      bar.style.transform = 'scaleX(' + p + ')';
    }
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; window.requestAnimationFrame(onScroll); }
  }, { passive: true });
  onScroll();

  /* ---------- scroll reveals ---------- */
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---------- hero pointer parallax (desktop only) ---------- */
  var frame = document.getElementById('heroFrame');
  var stage = frame ? frame.parentElement : null;
  if (frame && stage && !reduce && window.matchMedia('(pointer:fine)').matches) {
    var raf = null, tx = 0, ty = 0;
    stage.addEventListener('pointermove', function (e) {
      var r = stage.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 14;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 14;
      if (!raf) raf = window.requestAnimationFrame(function () {
        frame.style.transform = 'rotate(-3deg) translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0)';
        raf = null;
      });
    });
    stage.addEventListener('pointerleave', function () {
      frame.style.transform = '';
    });
  }

  /* ---------- lightbox ---------- */
  var figures = [].slice.call(document.querySelectorAll('.work'));
  var lb = document.getElementById('lightbox');
  var lbImg = document.getElementById('lbImg');
  var lbTitle = document.getElementById('lbTitle');
  var lbTag = document.getElementById('lbTag');
  var lbCount = document.getElementById('lbCount');
  var lastFocus = null;
  var idx = 0;

  var data = figures.map(function (f) {
    var img = f.querySelector('img');
    var h3 = f.querySelector('h3');
    var tag = f.querySelector('.work__cap p');
    return {
      src: img ? img.getAttribute('src') : '',
      alt: img ? img.getAttribute('alt') : '',
      title: h3 ? h3.textContent : '',
      tag: tag ? tag.textContent : ''
    };
  });

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function show(i) {
    if (!data.length) return;
    idx = (i + data.length) % data.length;
    var d = data[idx];
    lbImg.setAttribute('src', d.src);
    lbImg.setAttribute('alt', d.alt);
    lbTitle.textContent = d.title;
    lbTag.textContent = d.tag;
    lbCount.textContent = pad(idx + 1) + ' / ' + pad(data.length);
  }

  function open(i) {
    lastFocus = document.activeElement;
    show(i);
    lb.classList.add('is-open');
    lb.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-locked');
    document.getElementById('lbClose').focus();
  }

  function close() {
    lb.classList.remove('is-open');
    lb.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-locked');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  figures.forEach(function (f, i) {
    var btn = f.querySelector('.work__btn');
    if (btn) btn.addEventListener('click', function () { open(i); });
  });

  document.getElementById('lbClose').addEventListener('click', close);
  document.getElementById('lbNext').addEventListener('click', function () { show(idx + 1); });
  document.getElementById('lbPrev').addEventListener('click', function () { show(idx - 1); });

  lb.addEventListener('click', function (e) {
    if (e.target === lb || e.target.classList.contains('lightbox__fig')) close();
  });

  document.addEventListener('keydown', function (e) {
    if (!lb.classList.contains('is-open')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(idx + 1);
    else if (e.key === 'ArrowRight') show(idx - 1);
  });

  var sx = null;
  lb.addEventListener('touchstart', function (e) {
    sx = e.touches[0].clientX;
  }, { passive: true });
  lb.addEventListener('touchend', function (e) {
    if (sx === null) return;
    var dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 55) { dx < 0 ? show(idx + 1) : show(idx - 1); }
    sx = null;
  }, { passive: true });

  /* ---------- copy phone ---------- */
  var copyBtn = document.getElementById('copyPhone');
  var toast = document.getElementById('toast');
  var toastTimer = null;

  function say(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('is-on'); }, 2200);
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var num = copyBtn.getAttribute('data-phone') || '';
      var done = function () { say('الرقم اتنسخ'); };
      var fallback = function () { say('الرقم: ' + num); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(num).then(done, fallback);
      } else {
        var ta = document.createElement('textarea');
        ta.value = num;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (err) { fallback(); }
        document.body.removeChild(ta);
      }
    });
  }

  /* ---------- year ---------- */
  var y = document.getElementById('year');
  if (y) y.textContent = String(new Date().getFullYear());
})();
