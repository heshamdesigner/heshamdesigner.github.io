/* Hesham Designer — motion + lightbox
   Everything here is progressive: the page reads fine without it. */
(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Nothing in here may fail silently: a swallowed error looks exactly like
     "the nav still jumps", so any throw is named loudly in the console. */
  var diag = window.__motion = { reduced: reduce, duration: 720, clicks: 0, glides: 0, last: null, sections: 0, error: null };
  window.addEventListener('error', function (ev) {
    diag.error = String(ev.message || ev.type) + ' @ ' + (ev.filename || 'inline') + ':' + (ev.lineno || 0);
    console.error('[motion] script error: ' + diag.error);
  });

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

  /* ---------- motion system: one curve, three durations ---------- */
  var DUR_SLOW = 720;                 // the glide between sections
  function easeOut(t) { return 1 - Math.pow(1 - t, 5); }  // same shape as --ease

  /* the pinned bar's height, shared with CSS so anchors land below it */
  function measureHeader() {
    if (!header) return;
    var h = Math.round(header.getBoundingClientRect().height);
    if (h > 0) document.documentElement.style.setProperty('--header-h', h + 'px');
  }
  measureHeader();
  window.addEventListener('resize', measureHeader, { passive: true });
  window.addEventListener('load', measureHeader);

  /* ---------- glide to a section instead of jumping ---------- */
  var glideRaf = null;

  function headerGap() {
    if (!header) return 18;
    var cs = window.getComputedStyle(header);
    if (cs.position !== 'fixed' && cs.position !== 'sticky') return 18;
    return header.getBoundingClientRect().height + 18;
  }

  function stopGlide() {
    if (glideRaf) { window.cancelAnimationFrame(glideRaf); glideRaf = null; }
    document.documentElement.style.scrollBehavior = '';
    document.documentElement.classList.remove('is-gliding');
  }

  function showIn(el) {
    if (!el) return;
    if (el.classList && el.classList.contains('reveal')) el.classList.add('is-in');
    [].slice.call(el.querySelectorAll('.reveal')).forEach(function (n) { n.classList.add('is-in'); });
  }

  function sectionTop(el) {
    if (!el || el.id === 'top') return 0;
    var y = el.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0);
    return Math.max(0, Math.round(y - headerGap()));
  }

  function glideTo(y, animate) {
    stopGlide();
    var from = window.pageYOffset || document.documentElement.scrollTop || 0;
    var dist = y - from;
    /* a nav click always glides, even when the OS asks for reduced motion:
       it is a scroll the visitor asked for, not decoration */
    if (!animate || Math.abs(dist) < 3) {
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, y);
      document.documentElement.style.scrollBehavior = '';
      diag.last = { from: from, to: y, mode: 'instant' };
      return;
    }
    diag.glides++;
    diag.last = { from: from, to: y, mode: 'glide', at: Date.now() };
    document.documentElement.style.scrollBehavior = 'auto';  // the loop drives, not CSS
    document.documentElement.classList.add('is-gliding');
    var t0 = null;
    glideRaf = window.requestAnimationFrame(function step(now) {
      if (t0 === null) t0 = now;
      var t = Math.min(1, (now - t0) / DUR_SLOW);
      window.scrollTo(0, Math.round(from + dist * easeOut(t)));
      if (t < 1) {
        glideRaf = window.requestAnimationFrame(step);
      } else {
        glideRaf = null;
        document.documentElement.classList.remove('is-gliding');
        document.documentElement.style.scrollBehavior = '';
      }
    });
  }

  /* a wheel, a finger or a key cancels the glide: the visitor wins */
  ['wheel', 'touchstart', 'keydown'].forEach(function (evt) {
    window.addEventListener(evt, stopGlide, { passive: true });
  });

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    diag.clicks++;
    var href = a.getAttribute('href') || '';
    if (href.length < 2) return;
    var el = document.getElementById(href.slice(1));
    if (!el) return;
    e.preventDefault();
    showIn(el);
    // start the posters loading now so the fly-past is not empty boxes
    [].slice.call(document.querySelectorAll('.work img')).forEach(function (img) { img.loading = 'eager'; });
    glideTo(sectionTop(el), true);
    if (window.history && window.history.replaceState) window.history.replaceState(null, '', href);
    if (el.id !== 'top') {
      el.setAttribute('tabindex', '-1');
      try { el.focus({ preventScroll: true }); }
      catch (err) { console.warn('[motion] focus(preventScroll) failed, using plain focus:', err); el.focus(); }
    }
  });

  /* ---------- which section am I in? (nav follows the page) ---------- */
  var navLinks = [].slice.call(document.querySelectorAll('.nav a[href^="#"]'));
  var navTargets = navLinks.map(function (a) {
    var id = (a.getAttribute('href') || '').slice(1);
    return id ? document.getElementById(id) : null;
  });
  if (navLinks.length && 'IntersectionObserver' in window) {
    var navSeen = {};
    var navIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { navSeen[en.target.id] = en.isIntersecting; });
      var current = null;
      navTargets.forEach(function (t) { if (t && navSeen[t.id]) current = t.id; });
      navLinks.forEach(function (a) {
        var on = !!current && a.getAttribute('href') === '#' + current;
        a.classList.toggle('is-current', on);
        if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
    navTargets.forEach(function (t) { if (t) navIo.observe(t); });
    diag.sections = navTargets.filter(Boolean).length;
  }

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

  /* the poster itself opens the project page now; the corner badge still
     opens the big view */
  figures.forEach(function (f, i) {
    var btn = f.querySelector('.work__zoom');
    if (btn) btn.addEventListener('click', function (e) { e.preventDefault(); open(i); });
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

  /* ---------- kinetic headings: word-by-word mask reveal ---------- */
  if (!reduce) {
    [].slice.call(document.querySelectorAll('.sec-head h2, .contact h2')).forEach(function (h) {
      if (h.querySelector('*')) return;
      var words = h.textContent.trim().split(/\s+/);
      h.textContent = '';
      words.forEach(function (word, i) {
        var outer = document.createElement('span');
        outer.className = 'w';
        var inner = document.createElement('i');
        inner.style.setProperty('--i', i);
        inner.textContent = word;
        outer.appendChild(inner);
        h.appendChild(outer);
        if (i < words.length - 1) h.appendChild(document.createTextNode(' '));
      });
    });
  }

  /* ---------- hero constellation field ---------- */
  var fx = document.getElementById('heroFx');
  if (fx && !reduce && fx.getContext) {
    var ctx = fx.getContext('2d');
    var heroEl = fx.parentElement;
    var vw = 0, vh = 0, dpr = 1, dots = [], rafId = null, inView = true;
    var pointer = { x: -9999, y: -9999 };

    function build() {
      var box = heroEl.getBoundingClientRect();
      vw = Math.max(1, Math.round(box.width));
      vh = Math.max(1, Math.round(box.height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      fx.width = Math.round(vw * dpr);
      fx.height = Math.round(vh * dpr);
      fx.style.width = vw + 'px';
      fx.style.height = vh + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var count = vw < 700 ? 30 : Math.min(70, Math.round(vw / 19));
      dots = [];
      for (var i = 0; i < count; i++) {
        dots.push({
          x: Math.random() * vw,
          y: Math.random() * vh,
          vx: (Math.random() - 0.5) * 0.26,
          vy: (Math.random() - 0.5) * 0.26,
          r: Math.random() * 1.5 + 0.7
        });
      }
    }

    function draw() {
      ctx.clearRect(0, 0, vw, vh);
      var reach = vw < 700 ? 108 : 152;
      var reach2 = reach * reach;
      var i, j, p, q, dx, dy, d2, dd, alpha;
      for (i = 0; i < dots.length; i++) {
        p = dots[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -24) p.x = vw + 24; else if (p.x > vw + 24) p.x = -24;
        if (p.y < -24) p.y = vh + 24; else if (p.y > vh + 24) p.y = -24;
        dx = p.x - pointer.x; dy = p.y - pointer.y;
        d2 = dx * dx + dy * dy;
        if (d2 < 16000 && d2 > 1) {
          dd = Math.sqrt(d2);
          p.x += (dx / dd) * (1 - dd / 126) * 1.1;
          p.y += (dy / dd) * (1 - dd / 126) * 1.1;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, 6.2832);
        ctx.fillStyle = p.r > 1.6 ? 'rgba(255,255,255,.66)' : 'rgba(255,255,255,.34)';
        ctx.fill();
      }
      for (i = 0; i < dots.length; i++) {
        p = dots[i];
        for (j = i + 1; j < dots.length; j++) {
          q = dots[j];
          dx = p.x - q.x; dy = p.y - q.y;
          d2 = dx * dx + dy * dy;
          if (d2 < reach2) {
            alpha = (1 - Math.sqrt(d2) / reach) * 0.34;
            ctx.strokeStyle = 'rgba(255,47,47,' + alpha.toFixed(3) + ')';
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }
      }
      rafId = window.requestAnimationFrame(draw);
    }

    function play() {
      if (rafId === null && inView && !document.hidden) rafId = window.requestAnimationFrame(draw);
    }
    function pause() {
      if (rafId !== null) { window.cancelAnimationFrame(rafId); rafId = null; }
    }

    build();
    play();
    fx.classList.add('is-on');

    window.addEventListener('resize', function () {
      pause(); build(); play();
    }, { passive: true });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) pause(); else play();
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        inView = entries[0].isIntersecting;
        if (inView) play(); else pause();
      }, { threshold: 0 }).observe(heroEl);
    }

    heroEl.addEventListener('pointermove', function (e) {
      var r = heroEl.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
    }, { passive: true });
    heroEl.addEventListener('pointerleave', function () {
      pointer.x = -9999; pointer.y = -9999;
    }, { passive: true });
  }

  /* ---------- gentle scroll parallax on the hero ---------- */
  var heroTitle = document.querySelector('.hero h1');
  var heroStage = document.querySelector('.hero__stage');
  if (heroTitle && !reduce) {
    var pTick = false;
    window.addEventListener('scroll', function () {
      if (pTick) return;
      pTick = true;
      window.requestAnimationFrame(function () {
        var y = window.pageYOffset || 0;
        if (y < window.innerHeight * 1.3) {
          heroTitle.style.transform = 'translate3d(0,' + (y * -0.05).toFixed(2) + 'px,0)';
          if (heroStage) heroStage.style.transform = 'translate3d(0,' + (y * 0.045).toFixed(2) + 'px,0)';
        }
        pTick = false;
      });
    }, { passive: true });
  }

  /* ---------- safety net: if motion never runs, show the content ---------- */
  window.setTimeout(function () {
    var shown = document.querySelectorAll('.reveal.is-in').length;
    var total = document.querySelectorAll('.reveal').length;
    if (total && !shown) {
      [].slice.call(document.querySelectorAll('.reveal')).forEach(function (el) { el.classList.add('is-in'); });
    }
    var firstChar = document.querySelector('.hero h1 b');
    if (firstChar && parseFloat(window.getComputedStyle(firstChar).opacity) < 0.9) {
      document.documentElement.classList.add('is-static');
    }
  }, 2600);

  /* ---------- ambient decoration: animate only what is on screen ---------- */
  var fxLayers = [].slice.call(document.querySelectorAll('.section-fx'));
  if (fxLayers.length && 'IntersectionObserver' in window) {
    var fxIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        en.target.classList.toggle('is-paused', !en.isIntersecting);
      });
    }, { rootMargin: '140px 0px' });
    fxLayers.forEach(function (el) { fxIo.observe(el); });
  }
  document.addEventListener('visibilitychange', function () {
    document.body.classList.toggle('is-hidden', document.hidden);
  });

  /* ---------- the Quran disc: a random surah, from a random place ---------- */
  var disc = document.getElementById('quranDisc');
  if (disc) {
    var QURAN_SERVER = 'https://cdn.mp3quran.net/audio/yasser-dosari/r1/';
    var QURAN_NAMES = ["الفاتحة", "البقرة", "آل عمران", "النساء", "المائدة", "الأنعام", "الأعراف", "الأنفال", "التوبة", "يونس", "هود", "يوسف", "الرعد", "إبراهيم", "الحجر", "النحل", "الإسراء", "الكهف", "مريم", "طه", "الأنبياء", "الحج", "المؤمنون", "النور", "الفرقان", "الشعراء", "النمل", "القصص", "العنكبوت", "الروم", "لقمان", "السجدة", "الأحزاب", "سبأ", "فاطر", "يس", "الصافات", "ص", "الزمر", "غافر", "فصلت", "الشورى", "الزخرف", "الدخان", "الجاثية", "الأحقاف", "محمد", "الفتح", "الحجرات", "ق", "الذاريات", "الطور", "النجم", "القمر", "الرحمن", "الواقعة", "الحديد", "المجادلة", "الحشر", "الممتحنة", "الصف", "الجمعة", "المنافقون", "التغابن", "الطلاق", "التحريم", "الملك", "القلم", "الحاقة", "المعارج", "نوح", "الجن", "المزمل", "المدثر", "القيامة", "الإنسان", "المرسلات", "النبأ", "النازعات", "عبس", "التكوير", "الانفطار", "المطففين", "الانشقاق", "البروج", "الطارق", "الأعلى", "الغاشية", "الفجر", "البلد", "الشمس", "الليل", "الضحى", "الشرح", "التين", "العلق", "القدر", "البينة", "الزلزلة", "العاديات", "القارعة", "التكاثر", "العصر", "الهمزة", "الفيل", "قريش", "الماعون", "الكوثر", "الكافرون", "النصر", "المسد", "الإخلاص", "الفلق", "الناس"];

    var discTitle = document.getElementById('quranTitle');
    var discSub = document.getElementById('quranSub');
    var iconPlay = document.getElementById('discPlay');
    var iconStop = document.getElementById('discStop');

    var audio = new Audio();
    audio.preload = 'metadata';   // enough to learn the length, no wasted bytes
    var qState = 'idle';          // idle | loading | playing | error
    var qLast = 0, qTimer = null, qWantSeek = false;
    var qSurah = 0, qName = '', qSrc = '';

    /* same idea as __motion: if it ever misbehaves, one line in the console
       says exactly where it stopped instead of a button that does nothing */
    var qDiag = window.__quran = { starts: 0, error: '', offset: 0 };
    Object.defineProperties(qDiag, {
      state: { get: function () { return qState; }, enumerable: true },
      surah: { get: function () { return qSurah; }, enumerable: true },
      name: { get: function () { return qName; }, enumerable: true },
      src: { get: function () { return qSrc; }, enumerable: true },
      duration: { get: function () { return audio.duration; }, enumerable: true },
      currentTime: { get: function () { return audio.currentTime; }, enumerable: true }
    });

    function pad3(n) { return ('00' + n).slice(-3); }

    function paint() {
      var busy = qState === 'playing' || qState === 'loading';
      disc.classList.toggle('is-playing', qState === 'playing');
      disc.classList.toggle('is-loading', qState === 'loading');
      disc.setAttribute('aria-pressed', busy ? 'true' : 'false');
      disc.setAttribute('aria-label', busy
        ? 'اقفل التلاوة'
        : 'شغّل تلاوة عشوائية بصوت الشيخ ياسر الدوسري');
      if (iconPlay && iconStop) {
        iconPlay.style.display = busy ? 'none' : '';
        iconStop.style.display = busy ? '' : 'none';
      }
    }

    function say(title, sub) {
      if (discTitle && title) discTitle.textContent = title;
      if (discSub && sub) discSub.textContent = sub;
    }

    function clearTimer() {
      if (qTimer) { clearTimeout(qTimer); qTimer = null; }
    }

    function unload() {
      clearTimer();
      qWantSeek = false;
      try { audio.pause(); } catch (err) { /* nothing to pause */ }
      audio.removeAttribute('src');
      try { audio.load(); } catch (err) { /* some browsers skip this */ }
    }

    function fail(reason) {
      unload();
      qState = 'error';
      qDiag.error = reason;
      paint();
      say('سورة ' + qName, 'مش قادر أجيب الصوت، جرب تاني');
      console.warn('[quran] ' + reason + ' — ' + qSrc);
    }

    function stop(sub) {
      unload();
      qState = 'idle';
      paint();
      say(qName ? 'سورة ' + qName : 'قرآن · تشغيل عشوائي', sub || 'اضغط لسورة تانية');
    }

    function start() {
      var n = 1 + Math.floor(Math.random() * QURAN_NAMES.length);
      if (n === qLast) n = (n % QURAN_NAMES.length) + 1;
      qLast = n;
      qSurah = n;
      qName = QURAN_NAMES[n - 1];
      qSrc = QURAN_SERVER + pad3(n) + '.mp3';
      qDiag.starts++;
      qDiag.error = '';
      qDiag.offset = 0;
      qWantSeek = true;
      qState = 'loading';
      paint();
      say('سورة ' + qName, 'بجيب الصوت…');
      clearTimer();
      qTimer = setTimeout(function () {
        if (qState === 'loading') fail('التسجيل اتأخر في الرد');
      }, 14000);
      audio.src = qSrc;
      try { audio.load(); } catch (err) { /* the src assignment is enough on some browsers */ }
      /* iOS Safari only lets play() through inside the tap itself, so start here
         and move to the random spot as soon as the length is known. */
      var go = audio.play();
      if (go && go.catch) {
        go.catch(function (err) { fail('المتصفح رفض التشغيل: ' + (err && err.name || err)); });
      }
    }

    audio.addEventListener('loadedmetadata', function () {
      if (!qWantSeek) return;
      qWantSeek = false;
      var d = audio.duration;
      /* start somewhere in the middle of the surah, never at the very top */
      var at = 0;
      if (isFinite(d) && d > 20) at = d * (0.2 + Math.random() * 0.6);
      else if (isFinite(d) && d > 4) at = d * 0.4;
      if (at > 0) {
        try { audio.currentTime = at; } catch (err) { console.warn('[quran] seek failed:', err); }
      }
      qDiag.offset = Math.round(at * 10) / 10;
    });

    audio.addEventListener('playing', function () {
      clearTimer();
      qState = 'playing';
      paint();
      say('سورة ' + qName, 'شغال · اضغط عشان تقف');
    });

    audio.addEventListener('error', function () {
      if (qState === 'loading' || qState === 'playing') fail('مصدر الصوت مش راضي يفتح');
    });

    audio.addEventListener('ended', function () {
      stop('خلصت · اضغط لسورة تانية');
    });

    disc.addEventListener('click', function () {
      if (qState === 'playing' || qState === 'loading') stop('واقف · اضغط لسورة تانية');
      else start();
    });
  }

  /* ---------- the opening screen: the H draws itself, then the page appears ---------- */
  var loader = document.getElementById('loader');
  if (loader) {
    var loaderGone = false;
    var dropLoader = function () {
      if (loaderGone) return;
      loaderGone = true;
      try { sessionStorage.setItem('hd_seen', '1'); } catch (err) { /* private mode */ }
      loader.classList.add('is-done');
      loader.style.opacity = '0';
      loader.style.visibility = 'hidden';
      window.setTimeout(function () {
        if (loader.parentNode) loader.parentNode.removeChild(loader);
      }, 200);
    };
    var root = document.documentElement;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) root.classList.add('no-loader');

    if (root.classList.contains('no-loader')) {
      /* nothing to draw: the page is just there */
      dropLoader();
    } else {
      /* the letter draws in ~0.65s from the first paint; the page appears the moment it finishes */
      var now = (window.performance && performance.now) ? performance.now() : 0;
      var paints = (window.performance && performance.getEntriesByType) ? performance.getEntriesByType('paint') : [];
      var firstPaint = 0;
      for (var i = 0; i < paints.length; i++) { if (paints[i].name === 'first-paint') firstPaint = paints[i].startTime; }
      if (!firstPaint) firstPaint = now;
      var drawEnd = Math.max(0, firstPaint + 700 - now);
      var lastStroke = loader.querySelector('.ld-bar');
      if (lastStroke) lastStroke.addEventListener('animationend', dropLoader);
      window.setTimeout(dropLoader, drawEnd);
      window.setTimeout(dropLoader, Math.max(drawEnd, firstPaint + 980 - now));   /* hard cap: under a second */
    }
  }

  /* ---------- works filter (the category bar above the grid) ---------- */
  (function () {
    var bar = document.getElementById('worksFilters');
    var colsBox = document.getElementById('worksCols');
    if (!bar || !colsBox) return;
    var cols = [].slice.call(colsBox.querySelectorAll('.works__col'));
    var figures = [].slice.call(colsBox.querySelectorAll('.work'));
    if (cols.length < 2 || !figures.length) return;

    var buttons = [].slice.call(bar.querySelectorAll('.works__filter'));
    var empty = document.getElementById('worksEmpty');
    var current = '*';

    function apply(cat) {
      current = cat;
      var shown = [], hidden = [];
      figures.forEach(function (f) {
        var hit = cat === '*' || (f.getAttribute('data-cat') || '') === cat;
        (hit ? shown : hidden).push(f);
      });

      buttons.forEach(function (b) {
        var on = b.getAttribute('data-cat') === cat;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });

      /* the two columns stay balanced: every visible poster goes back in turn */
      shown.forEach(function (f, i) {
        f.classList.remove('is-out');
        f.classList.add('is-in');            /* whatever is shown has already been revealed */
        f.style.setProperty('--n', i + 1);
        f.style.setProperty('--i', i);
        cols[i % 2].appendChild(f);
      });
      hidden.forEach(function (f) { f.classList.add('is-out'); });

      if (empty) empty.hidden = shown.length > 0;

      /* re-run the entrance so a filter reads as a change, not a jump */
      colsBox.classList.remove('is-filtering');
      void colsBox.offsetWidth;
      colsBox.classList.add('is-filtering');

      diag.filter = { cat: cat, shown: shown.length, hidden: hidden.length };
    }

    buttons.forEach(function (b) {
      b.addEventListener('click', function () {
        var cat = b.getAttribute('data-cat') || '*';
        if (cat === current) return;
        apply(cat);
      });
    });

    diag.filter = { cat: '*', shown: figures.length, hidden: 0 };
  })();

  /* ---------- year ---------- */
  var y = document.getElementById('year');
  if (y) y.textContent = String(new Date().getFullYear());
})();
