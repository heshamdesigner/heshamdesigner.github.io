/* Hesham Designer — v3 motion
   One reveal system, a tilting 3D title, a connected work grid, the Quran disc,
   a lightbox and a copy button. No libraries: IntersectionObserver + rAF only.
   Everything degrades: the page reads fine with JS off. */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var smallScreen = window.matchMedia('(max-width: 820px)').matches;
  var lite = reduce || smallScreen;
  if (lite) root.classList.add('lite');

  function later(fn, ms) { return window.setTimeout(fn, ms); }

  var diag = window.__v3 = { lite: lite, reveals: 0, lines: 0, error: null };
  window.addEventListener('error', function (ev) {
    diag.error = String(ev.message || ev.type) + ' @ ' + (ev.filename || 'inline') + ':' + (ev.lineno || 0);
    console.error('[v3] ' + diag.error);
  });

  /* ---------- header, progress bar ---------- */
  var header = document.getElementById('siteHeader');
  var bar = document.getElementById('progress');
  var ticking = false;

  function onScroll() {
    var y = window.pageYOffset || root.scrollTop || 0;
    if (header) header.classList.toggle('is-stuck', y > 20);
    if (bar) {
      var h = root.scrollHeight - window.innerHeight;
      bar.style.transform = 'scaleX(' + (h > 0 ? Math.min(y / h, 1) : 0) + ')';
    }
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  onScroll();

  /* ---------- reveal: one observer, one class ---------- */
  var items = [].slice.call(document.querySelectorAll('.rv'));
  function showAll() {
    items.forEach(function (el) { el.classList.add('in'); });
    root.classList.add('ready');
  }
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('in');
        diag.reveals++;
        io.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  } else {
    showAll();
  }
  /* safety net: if the observer never fires (odd embedded browsers), anything
     already on screen still appears instead of leaving the page blank */
  later(function () {
    items.forEach(function (el) {
      if (el.classList.contains('in')) return;
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.95 && r.bottom > 0) el.classList.add('in');
    });
  }, 1600);
  root.classList.add('ready');

  /* ---------- a section that leaves the screen stops working ---------- */
  var sections = [].slice.call(document.querySelectorAll('.section, .hero, .marquee'));
  if ('IntersectionObserver' in window && !reduce) {
    var secIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        en.target.classList.toggle('off', !en.isIntersecting);
      });
    }, { rootMargin: '15% 0px 15% 0px', threshold: 0 });
    sections.forEach(function (s) { secIo.observe(s); });
  }

  /* ---------- the big title leans with the pointer ---------- */
  var tilt = document.getElementById('heroTilt');
  var title = tilt ? tilt.querySelector('.hero__title') : null;
  if (tilt && title && !lite) {
    var raf = null, tx = 0, ty = 0;
    tilt.addEventListener('pointermove', function (e) {
      var r = tilt.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5;
      var py = (e.clientY - r.top) / r.height - 0.5;
      tx = px * 9; ty = -py * 7;
      if (raf) return;
      raf = requestAnimationFrame(function () {
        title.style.transform = 'rotateY(' + tx.toFixed(2) + 'deg) rotateX(' + ty.toFixed(2) + 'deg) translateZ(0)';
        raf = null;
      });
    });
    tilt.addEventListener('pointerleave', function () { title.style.transform = ''; });
  }

  /* ---------- the hero poster follows the pointer a little ---------- */
  var heroCard = document.getElementById('heroCard');
  if (heroCard && !lite) {
    var hraf = null, hx = 0, hy = 0;
    var stage = heroCard.parentElement;
    stage.addEventListener('pointermove', function (e) {
      var r = stage.getBoundingClientRect();
      hx = ((e.clientX - r.left) / r.width - 0.5) * 12;
      hy = ((e.clientY - r.top) / r.height - 0.5) * 12;
      if (hraf) return;
      hraf = requestAnimationFrame(function () {
        heroCard.style.transform = 'rotate(-2.4deg) translate3d(' + hx.toFixed(1) + 'px,' + hy.toFixed(1) + 'px,0)';
        hraf = null;
      });
    });
    stage.addEventListener('pointerleave', function () { heroCard.style.transform = ''; });
  }

  /* ---------- the work grid: thin lines between the cards ---------- */
  var svg = document.getElementById('gridLines');
  var grid = document.getElementById('grid3d');
  var PAIRS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [0, 2], [3, 5]];

  function edgePoint(rect, cx, cy, tx, ty) {
    var dx = tx - cx, dy = ty - cy;
    if (!dx && !dy) return { x: cx, y: cy };
    var hw = rect.width / 2, hh = rect.height / 2;
    var sx = dx ? hw / Math.abs(dx) : Infinity;
    var sy = dy ? hh / Math.abs(dy) : Infinity;
    var s = Math.min(sx, sy);
    return { x: Math.round(cx + dx * s), y: Math.round(cy + dy * s) };
  }

  function drawLines() {
    if (!svg || !grid) return;
    if (lite) { svg.innerHTML = ''; return; }
    var nodes = [].slice.call(grid.querySelectorAll('.node'));
    if (!nodes.length) return;
    var gr = grid.getBoundingClientRect();
    var W = Math.round(gr.width), H = Math.round(gr.height);
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    var boxes = nodes.map(function (n) {
      var r = n.getBoundingClientRect();
      return { l: r.left - gr.left, t: r.top - gr.top, w: r.width, h: r.height,
               cx: r.left - gr.left + r.width / 2, cy: r.top - gr.top + r.height / 2 };
    });
    var out = [];
    PAIRS.forEach(function (p) {
      var a = boxes[p[0]], b = boxes[p[1]];
      if (!a || !b) return;
      var from = edgePoint(a, a.cx, a.cy, b.cx, b.cy);
      var to = edgePoint(b, b.cx, b.cy, a.cx, a.cy);
      var mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2;
      var bend = Math.min(70, Math.abs(from.x - to.x) * 0.16);
      out.push('<path d="M' + from.x + ' ' + from.y + ' Q' + (mx + bend) + ' ' + my + ' ' + to.x + ' ' + to.y + '"/>');
    });
    boxes.forEach(function (b) { out.push('<circle cx="' + Math.round(b.cx) + '" cy="' + Math.round(b.cy) + '" r="0"/>'); });
    svg.innerHTML = out.join('');
    diag.lines = PAIRS.length;
  }

  if (grid && 'IntersectionObserver' in window && !lite) {
    var gIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        gIo.disconnect();
        later(drawLines, 900);   /* after the reveal has settled */
        later(drawLines, 1800);
      });
    }, { threshold: 0.05 });
    gIo.observe(grid);
  } else if (grid && !lite) {
    later(drawLines, 1200);
  }

  var rz = null;
  window.addEventListener('resize', function () {
    if (rz) cancelAnimationFrame(rz);
    rz = requestAnimationFrame(function () { drawLines(); });
  }, { passive: true });
  window.addEventListener('load', function () { later(drawLines, 400); });

  /* ---------- nav: glide to a section, and follow the page ---------- */
  var glideRaf = null;
  function easeOut(t) { return 1 - Math.pow(1 - t, 5); }
  function headerGap() {
    if (!header) return 18;
    return header.getBoundingClientRect().height + 16;
  }
  function stopGlide() {
    if (glideRaf) { cancelAnimationFrame(glideRaf); glideRaf = null; }
    root.style.scrollBehavior = '';
  }
  function glideTo(y) {
    stopGlide();
    var from = window.pageYOffset || root.scrollTop || 0;
    var dist = y - from;
    if (Math.abs(dist) < 3) { window.scrollTo(0, y); return; }
    root.style.scrollBehavior = 'auto';
    var t0 = null;
    glideRaf = requestAnimationFrame(function step(now) {
      if (t0 === null) t0 = now;
      var t = Math.min(1, (now - t0) / 700);
      window.scrollTo(0, Math.round(from + dist * easeOut(t)));
      if (t < 1) glideRaf = requestAnimationFrame(step);
      else { glideRaf = null; root.style.scrollBehavior = ''; }
    });
  }
  ['wheel', 'touchstart', 'keydown'].forEach(function (evt) {
    window.addEventListener(evt, stopGlide, { passive: true });
  });
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (href.length < 2) return;
    var el = document.getElementById(href.slice(1));
    if (!el) return;
    e.preventDefault();
    var y = el.id === 'top' ? 0 : Math.max(0, el.getBoundingClientRect().top + (window.pageYOffset || 0) - headerGap());
    glideTo(y);
    if (window.history && window.history.replaceState) window.history.replaceState(null, '', href);
  });

  var navLinks = [].slice.call(document.querySelectorAll('.nav a[href^="#"]'));
  if (navLinks.length && 'IntersectionObserver' in window) {
    var seen = {};
    var navIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { seen[en.target.id] = en.isIntersecting; });
      var current = null;
      navLinks.forEach(function (a) {
        var id = (a.getAttribute('href') || '').slice(1);
        if (seen[id]) current = id;
      });
      navLinks.forEach(function (a) {
        var on = !!current && a.getAttribute('href') === '#' + current;
        a.classList.toggle('is-current', on);
        if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
    navLinks.forEach(function (a) {
      var id = (a.getAttribute('href') || '').slice(1);
      var t = id ? document.getElementById(id) : null;
      if (t) navIo.observe(t);
    });
  }

  /* ---------- the Quran disc: a random surah, from a random place ---------- */
  var disc = document.getElementById('quranDisc');
  if (disc) {
    var QURAN_SERVER = 'https://cdn.mp3quran.net/audio/yasser-dosari/r1/';
    var QURAN_NAMES = ["الفاتحة","البقرة","آل عمران","النساء","المائدة","الأنعام","الأعراف","الأنفال","التوبة","يونس","هود","يوسف","الرعد","إبراهيم","الحجر","النحل","الإسراء","الكهف","مريم","طه","الأنبياء","الحج","المؤمنون","النور","الفرقان","الشعراء","النمل","القصص","العنكبوت","الروم","لقمان","السجدة","الأحزاب","سبأ","فاطر","يس","الصافات","ص","الزمر","غافر","فصلت","الشورى","الزخرف","الدخان","الجاثية","الأحقاف","محمد","الفتح","الحجرات","ق","الذاريات","الطور","النجم","القمر","الرحمن","الواقعة","الحديد","المجادلة","الحشر","الممتحنة","الصف","الجمعة","المنافقون","التغابن","الطلاق","التحريم","الملك","القلم","الحاقة","المعارج","نوح","الجن","المزمل","المدثر","القيامة","الإنسان","المرسلات","النبأ","النازعات","عبس","التكوير","الانفطار","المطففين","الانشقاق","البروج","الطارق","الأعلى","الغاشية","الفجر","البلد","الشمس","الليل","الضحى","الشرح","التين","العلق","القدر","البينة","الزلزلة","العاديات","القارعة","التكاثر","العصر","الهمزة","الفيل","قريش","الماعون","الكوثر","الكافرون","النصر","المسد","الإخلاص","الفلق","الناس"];

    var discTitle = document.getElementById('quranTitle');
    var discSub = document.getElementById('quranSub');
    var iconPlay = document.getElementById('discPlay');
    var iconStop = document.getElementById('discStop');

    var audio = new Audio();
    audio.preload = 'metadata';
    var qState = 'idle', qLast = 0, qTimer = null, qWantSeek = false;
    var qSurah = 0, qName = '', qSrc = '';
    var qDiag = window.__quran = { starts: 0, error: '', offset: 0 };

    function pad3(n) { return ('00' + n).slice(-3); }

    function paint() {
      var busy = qState === 'playing' || qState === 'loading';
      disc.classList.toggle('is-playing', qState === 'playing');
      disc.classList.toggle('is-loading', qState === 'loading');
      disc.setAttribute('aria-pressed', busy ? 'true' : 'false');
      disc.setAttribute('aria-label', busy ? 'اقفل التلاوة' : 'شغّل تلاوة عشوائية بصوت الشيخ ياسر الدوسري');
      if (iconPlay && iconStop) {
        iconPlay.style.display = busy ? 'none' : '';
        iconStop.style.display = busy ? '' : 'none';
      }
    }
    function say(title, sub) {
      if (discTitle && title) discTitle.textContent = title;
      if (discSub && sub) discSub.textContent = sub;
    }
    function clearTimer() { if (qTimer) { clearTimeout(qTimer); qTimer = null; } }
    function unload() {
      clearTimer(); qWantSeek = false;
      try { audio.pause(); } catch (err) { /* nothing playing */ }
      audio.removeAttribute('src');
      try { audio.load(); } catch (err) { /* some browsers skip this */ }
    }
    function fail(reason) {
      unload(); qState = 'error'; qDiag.error = reason; paint();
      say('سورة ' + qName, 'مش قادر أجيب الصوت، جرب تاني');
      console.warn('[quran] ' + reason + ' — ' + qSrc);
    }
    function stop(sub) {
      unload(); qState = 'idle'; paint();
      say(qName ? 'سورة ' + qName : 'قرآن · تشغيل عشوائي', sub || 'اضغط لسورة تانية');
    }
    function start() {
      var n = 1 + Math.floor(Math.random() * QURAN_NAMES.length);
      if (n === qLast) n = (n % QURAN_NAMES.length) + 1;
      qLast = n; qSurah = n; qName = QURAN_NAMES[n - 1];
      qSrc = QURAN_SERVER + pad3(n) + '.mp3';
      qDiag.starts++; qDiag.error = ''; qDiag.offset = 0;
      qWantSeek = true; qState = 'loading'; paint();
      say('سورة ' + qName, 'بجيب الصوت…');
      clearTimer();
      qTimer = setTimeout(function () { if (qState === 'loading') fail('التسجيل اتأخر في الرد'); }, 14000);
      audio.src = qSrc;
      try { audio.load(); } catch (err) { /* src assignment is enough on some browsers */ }
      var go = audio.play();
      if (go && go.catch) go.catch(function (err) { fail('المتصفح رفض التشغيل: ' + ((err && err.name) || err)); });
    }

    audio.addEventListener('loadedmetadata', function () {
      if (!qWantSeek) return;
      qWantSeek = false;
      var d = audio.duration, at = 0;
      if (isFinite(d) && d > 20) at = d * (0.2 + Math.random() * 0.6);
      else if (isFinite(d) && d > 4) at = d * 0.4;
      if (at > 0) { try { audio.currentTime = at; } catch (err) { console.warn('[quran] seek failed:', err); } }
      qDiag.offset = Math.round(at * 10) / 10;
    });
    audio.addEventListener('playing', function () {
      clearTimer(); qState = 'playing'; paint();
      say('سورة ' + qName, 'شغال · اضغط عشان تقف');
    });
    audio.addEventListener('error', function () {
      if (qState === 'loading' || qState === 'playing') fail('مصدر الصوت مش راضي يفتح');
    });
    audio.addEventListener('ended', function () { stop('خلصت · اضغط لسورة تانية'); });
    disc.addEventListener('click', function () {
      if (qState === 'playing' || qState === 'loading') stop('واقف · اضغط لسورة تانية');
      else start();
    });
  }

  /* ---------- copy the phone number ---------- */
  var copyBtn = document.getElementById('copyPhone');
  var toast = document.getElementById('toast');
  function say2(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-on');
    setTimeout(function () { toast.classList.remove('is-on'); }, 1900);
  }
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var phone = copyBtn.getAttribute('data-phone') || '';
      var done = function () { say2('اتنسخ: ' + phone); };
      var fallback = function () {
        try {
          var ta = document.createElement('textarea');
          ta.value = phone; ta.setAttribute('readonly', '');
          ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select(); document.execCommand('copy');
          document.body.removeChild(ta); done();
        } catch (err) { say2('مقدرتش أنسخ، اكتبه بإيدك: ' + phone); }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(phone).then(done, fallback);
      } else fallback();
    });
  }

  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
