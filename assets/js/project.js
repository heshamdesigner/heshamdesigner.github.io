/* Hesham Designer — one project page.
   Everything comes from content.json — the same file the dashboard writes —
   so adding, editing or deleting a project there is all it takes. */
(function () {
  'use strict';

  var root = document.getElementById('projBody');
  if (!root) return;

  var params = new URLSearchParams(window.location.search);
  var wanted = params.get('p') || '';

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function slugOf(image) {
    return String(image || '').split('/').pop().replace(/\.[a-z0-9]+$/i, '');
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function waUrl(digits, message) {
    var q = encodeURIComponent(message || '').replace(/%20/g, '+');
    return 'https://wa.me/' + String(digits).replace(/\D/g, '') + (q ? '?text=' + q : '');
  }

  function getJSON(path) {
    return fetch(path, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error(path + ' ' + r.status);
      return r.json();
    });
  }

  function notFound(msg) {
    root.innerHTML = '<h1>المشروع مش موجود</h1>' +
      '<p class="proj__missing" style="margin-top:14px">' + esc(msg) + '</p>' +
      '<p style="margin-top:22px"><a class="btn btn--solid" href="index.html#work">ارجع للأعمال</a></p>';
    var ld = document.getElementById('loader');
    if (ld) ld.remove();
  }

  function pending(text) {
    return '<div class="proj__pending">' + esc(text) + '</div>';
  }

  /* everything on this page comes from content.json — the same file the
     dashboard edits, so a new project, an edit or a delete shows up here */
  getJSON('content.json').then(function (content) {
    content = content || {};
    var works = (content.works && content.works.items) || [];
    var contact = content.contact || {};

    var idx = -1;
    for (var i = 0; i < works.length; i++) {
      if ((works[i].id || slugOf(works[i].image)) === wanted) { idx = i; break; }
    }
    if (idx < 0) {
      notFound('يمكن اللينك قديم، أو المشروع اتشال من الأعمال.');
      return;
    }

    var item = works[idx];
    var mine = item;
    var before = item.before || '';
    var prev = works[(idx - 1 + works.length) % works.length];
    var next = works[(idx + 1) % works.length];
    var total = works.length;
    var ext = (String(item.image).split('.').pop() || '').toUpperCase();

    var facts = [
      ['النوع', item.caption || ''],
      ['المقاس', (item.w && item.h) ? (item.w + ' × ' + item.h + ' بكسل') : ''],
      ['الصيغة', ext === 'JPG' ? 'JPEG' : ext]
    ];
    if (mine.client) facts.push(['العميل', mine.client]);
    if (mine.year) facts.push(['السنة', mine.year]);
    if (mine.tools) facts.push(['الأدوات', mine.tools]);

    var factsHtml = facts.filter(function (f) { return f[1]; }).map(function (f) {
      return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>';
    }).join('');

    var html = '';
    html += '<div class="proj__head">' +
      '<span class="proj__kicker">Project ' + pad(idx + 1) + ' / ' + pad(total) + '</span>' +
      '<h1>' + esc(item.title) + '</h1>' +
      (item.caption ? '<p class="proj__type">' + esc(item.caption) + '</p>' : '') +
      '</div>';

    html += '<div class="proj__poster"><img src="' + esc(item.image) + '" width="' + (item.w || 1600) +
      '" height="' + (item.h || 1600) + '" alt="' + esc(item.alt || item.title) + '" fetchpriority="high" decoding="async"></div>';

    html += '<div class="proj__grid">';
    html += '<div class="proj__block"><h2>الفكرة</h2>' +
      (mine.idea ? '<p>' + esc(mine.idea) + '</p>'
        : pending('حكاية المشروع — الفكرة والتنفيذ — لسه محتاجة تتكتب.')) +
      '</div>';
    html += '<aside class="proj__facts"><dl>' + factsHtml + '</dl></aside>';
    html += '</div>';

    if (before) {
      html += '<div class="proj__compare">' +
        '<figure class="proj__frame"><img src="' + esc(before) + '" alt="قبل التصميم" loading="lazy" decoding="async"><figcaption><b>قبل</b> الصورة الأصلية</figcaption></figure>' +
        '<figure class="proj__frame"><img src="' + esc(item.image) + '" alt="بعد التصميم" loading="lazy" decoding="async"><figcaption><b>بعد</b> التصميم النهائي</figcaption></figure>' +
        '</div>';
    }

    html += '<div class="proj__cta">' +
      '<p>عايز بوستر زي ده لدرسك أو كورسك؟</p>' +
      '<a class="btn btn--solid" href="' + esc(waUrl(contact.phoneDigits, contact.whatsappMessage)) + '" target="_blank" rel="noopener">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.7A8.4 8.4 0 1 1 21 11.5Z"/></svg>' +
      'كلمني على واتساب</a></div>';

    html += '<div class="proj__nav">' +
      '<a class="next" href="project.html?p=' + encodeURIComponent(next.id || slugOf(next.image)) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m11 6-6 6 6 6"/></svg>' +
      'المشروع اللي بعده</a>' +
      '<a class="prev" href="project.html?p=' + encodeURIComponent(prev.id || slugOf(prev.image)) + '">' +
      'المشروع اللي قبله' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m11 6-6 6 6 6"/></svg></a>' +
      '</div>';

    root.innerHTML = html;

    document.title = item.title + ' — Hesham Designer';
    var desc = (item.idea || item.alt || item.title) + ' — مشروع من أعمال Hesham Designer.';
    var md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', desc);

    var pageUrl = 'https://heshamdesigner.github.io/project.html?p=' + encodeURIComponent(item.id || slugOf(item.image));
    var posterUrl = item.image ? 'https://heshamdesigner.github.io/' + String(item.image).replace(/^\.?\//, '') : '';
    var metaSet = function (sel, val) {
      if (!val) return;
      var el = document.querySelector(sel);
      if (el) el.setAttribute('content', val);
    };
    metaSet('meta[property="og:title"]', item.title + ' — Hesham Designer');
    metaSet('meta[property="og:description"]', desc);
    metaSet('meta[property="og:url"]', pageUrl);
    metaSet('meta[name="twitter:title"]', item.title + ' — Hesham Designer');
    metaSet('meta[name="twitter:description"]', desc);

    var fab = document.getElementById('waFab');
    if (fab) fab.setAttribute('href', waUrl(contact.phoneDigits, contact.whatsappMessage));
    var ph = document.getElementById('projPhone');
    if (ph && contact.phoneDigits) ph.setAttribute('href', 'tel:+' + String(contact.phoneDigits).replace(/\D/g, ''));
    var pht = document.getElementById('projPhoneText');
    if (pht && contact.phoneDisplay) pht.textContent = contact.phoneDisplay;
  }).catch(function (err) {
    console.error('[project] ' + (err && err.message || err));
    notFound('حصلت مشكلة في تحميل بيانات المشروع. جرب تحدّث الصفحة.');
  });

  /* the opening screen is only ever a blink here */
  (function () {
    var ld = document.getElementById('loader');
    if (!ld) return;
    var start = (window.performance && performance.now) ? performance.now() : Date.now();
    var drop = function () {
      var now = (window.performance && performance.now) ? performance.now() : Date.now();
      var left = 180 - (now - start);
      var go = function () {
        ld.style.opacity = '0';
        ld.style.visibility = 'hidden';
        window.setTimeout(function () { if (ld.parentNode) ld.parentNode.removeChild(ld); }, 320);
      };
      if (left > 0) window.setTimeout(go, left); else go();
    };
    if (document.readyState === 'complete') drop();
    else window.addEventListener('load', drop);
    window.setTimeout(drop, 950);
  })();

  var y = document.getElementById('year');
  if (y) y.textContent = String(new Date().getFullYear());
})();
