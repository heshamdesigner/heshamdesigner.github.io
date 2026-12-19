/* Renders the public page from content.json + template.html.
   Shared by the dashboard (browser) and by build checks (node). */
(function (root) {
  'use strict';

  var social = root.SiteSocial || (typeof module !== 'undefined' && module.exports ? require('./social.js') : null);

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function waUrl(digits, message) {
    var q = encodeURIComponent(message || '').replace(/%20/g, '+');
    return 'https://wa.me/' + String(digits).replace(/\D/g, '') + (q ? '?text=' + q : '');
  }

  function nameChars(word, l2) {
    var out = '';
    for (var i = 0; i < word.length; i++) {
      var ch = word.charAt(i);
      if (ch === ' ') { out += ' '; continue; }
      out += '<b style="--i:' + i + '">' + esc(ch) + '</b>';
    }
    return out;
  }

  function marqueeBlock(items) {
    var span = '<span>' + items.map(esc).join(' <b>✦</b> ') + ' <b>✦</b></span>';
    function row(cls) {
      return '\n    <div class="marquee__row' + cls + '">\n' +
             '      <div class="marquee__track' + (cls ? ' marquee__track--rev' : '') + '"' +
             (cls ? '' : ' id="marqueeTrack"') + '>\n' +
             '        ' + span + '\n        ' + span + '\n      </div>\n    </div>';
    }
    return row('') + row(' marquee__row--alt') + '\n  ';
  }

  /* the poster file name is the project's address: it survives re-ordering
     the grid, and project.html finds the project by it */
  function slugOf(image) {
    return String(image || '').split('/').pop().replace(/\.[a-z0-9]+$/i, '');
  }

  function workFigure(item, index) {
    var n = index + 1;
    /* the stable id the dashboard keeps, so a project link survives a new image */
    var slug = item.id || slugOf(item.image);
    return '' +
      '<figure class="work reveal" style="--n:' + n + '" data-d="' + (index % 2 === 0 ? 1 : 2) + '" data-cat="' + esc(item.cat || '') + '">\n' +
      '          <div class="work__media">\n' +
      '          <a class="work__btn" href="project.html?p=' + encodeURIComponent(slug) + '" aria-label="افتح صفحة مشروع ' + esc(item.title) + '">\n' +
      '            <img src="' + esc(item.image) + '" width="' + (item.w || 1600) + '" height="' + (item.h || 1600) + '" alt="' + esc(item.alt) + '" loading="lazy" decoding="async">\n' +
      '          </a>\n' +
      '          <button class="work__zoom" type="button" aria-label="كبّر بوستر ' + esc(item.title) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg></button>\n' +
      '          </div>\n' +
      '          <figcaption class="work__cap">\n' +
      '            <div>\n' +
      '              <span class="work__idx">' + pad(n) + '</span>\n' +
      '              <h3>' + esc(item.title) + '</h3>\n' +
      '            </div>\n' +
      '            <p>' + esc(item.caption) + '</p>\n' +
      '          </figcaption>\n' +
      '        </figure>';
  }

  /* the category bar above the grid: one button per category, plus "all".
     No categories means no bar at all, so an older content.json renders as before. */
  function worksFilters(cats, allLabel) {
    var list = (cats || []).filter(function (c) { return c && c.id; });
    if (!list.length) return '';
    var out = '\n      <div class="works__filters" id="worksFilters" role="group" aria-label="تصنيفات الأعمال">\n' +
      '        <button class="works__filter is-active" type="button" data-cat="*" aria-pressed="true">' + esc(allLabel || 'الكل') + '</button>\n';
    list.forEach(function (c) {
      out += '        <button class="works__filter" type="button" data-cat="' + esc(c.id) + '" aria-pressed="false">' + esc(c.name) + '</button>\n';
    });
    out += '      </div>\n      <p class="works__empty" id="worksEmpty" hidden>مفيش شغل في التصنيف ده لسه.</p>';
    return out;
  }

  function worksBlock(items) {
    var cols = [[], []];
    items.forEach(function (it, i) { cols[i % 2].push(workFigure(it, i)); });
    var out = '\n';
    cols.forEach(function (col) {
      out += '        <div class="works__col">\n\n        ' + col.join('\n\n        ') + '\n\n        </div>\n';
    });
    return out + '      ';
  }

  function servicesBlock(items) {
    var out = '\n';
    items.forEach(function (s, i) {
      out += '        <article class="svc reveal" data-d="' + Math.min(i + 1, 5) + '">\n' +
             '          <span class="svc__num">' + pad(i + 1) + '</span>\n' +
             '          <h3>' + esc(s.title) + '</h3>\n' +
             '          <p>' + esc(s.body) + '</p>\n' +
             '        </article>\n';
    });
    return out + '      ';
  }

  function parasBlock(items) {
    return items.map(function (p, i) {
      return '<p class="reveal" data-d="' + Math.min(i + 1, 5) + '">' + esc(p) + '</p>';
    }).join('\n          ');
  }

  function toolsBlock(items) {
    var out = '\n';
    items.forEach(function (t) {
      out += '            <li>' + esc(t.name) + ' <span>' + esc(t.tag) + '</span></li>\n';
    });
    return out + '          ';
  }

  function socialBlock(entries, phone) {
    if (!social || !Array.isArray(entries)) return '';
    var temporary = false;
    var allWhatsapp = true;
    var whatsapp = waUrl(phone, '');
    var links = entries.map(function (entry) {
      if (!entry || !social.has(entry.icon)) return '';
      var href = social.href(entry.icon, entry.url);
      if (!href) return '';
      var viaWhatsapp = entry.icon !== 'whatsapp' && href === whatsapp;
      if (viaWhatsapp) temporary = true;
      if (href !== whatsapp) allWhatsapp = false;
      var title = esc(social.label(entry.icon) + (viaWhatsapp ? ' (واتساب مؤقتًا)' : ''));
      return '              <a class="contact-social" href="' + esc(href) +
        '" target="_blank" rel="noopener noreferrer" aria-label="' + title + '" title="' + title + '">' +
        social.svg(entry.icon) + '</a>\n';
    }).join('');
    if (!links) return '';
    return '          <div class="contact-social__group" role="group" aria-labelledby="socialLabel">\n' +
      '            <span class="contact-social__label" id="socialLabel">تواصل كمان على' +
      (temporary ? ' <small>' + (allWhatsapp ? 'الأيقونات بتفتح واتساب مؤقتًا' : 'بعض الروابط بتفتح واتساب مؤقتًا') + '</small>' : '') + '</span>\n' +
      '            <div class="contact-social__links">\n' + links + '            </div>\n          </div>\n';
  }

  function render(content, template) {
    var c = content;
    var works = (c.works && c.works.items) || [];
    var hero = works[0] || {};
    var socialLinks = socialBlock(c.contact.socialLinks, c.contact.phoneDigits);
    var values = {
      TITLE: esc(c.site.title),
      DESCRIPTION: esc(c.site.description),
      KICKER_EN: esc(c.hero.kickerEn),
      KICKER_AR: esc(c.hero.kickerAr),
      NAME_CHARS: '\n        <span class="line"><span class="word">' + nameChars(c.hero.name1) + '</span></span>\n' +
                  '        <span class="line"><span class="word l2">' + nameChars(c.hero.name2) + '</span></span>\n      ',
      HERO_LEAD: esc(c.hero.lead),
      CTA_PRIMARY: esc(c.hero.ctaPrimary),
      CTA_SECONDARY: esc(c.hero.ctaSecondary),
      GHOST: esc(c.hero.ghost),
      HERO_IMG: esc(hero.image || ''),
      HERO_W: hero.w || 1600,
      HERO_H: hero.h || 1600,
      HERO_ALT: esc(hero.alt || ''),
      HERO_IDX: pad(1),
      HERO_LABEL: esc(hero.label || ''),
      MARQUEE: marqueeBlock(c.marquee || []),
      WORKS_EYEBROW: esc(String(c.works.eyebrow).replace('{{count}}', pad(works.length))),
      WORKS_HEADING: esc(c.works.heading),
      WORKS_INTRO: esc(c.works.intro),
      WORKS_FILTERS: worksFilters(c.works.categories, c.works.allLabel),
      WORKS: worksBlock(works),
      SERVICES_EYEBROW: esc(c.services.eyebrow),
      SERVICES_HEADING: esc(c.services.heading),
      SERVICES_INTRO: esc(c.services.intro),
      SERVICES: servicesBlock(c.services.items || []),
      ABOUT_EYEBROW: esc(c.about.eyebrow),
      ABOUT_HEADING: esc(c.about.heading),
      ABOUT_PARAS: parasBlock(c.about.paragraphs || []),
      TOOLS_HEADING: esc(c.about.toolsHeading),
      TOOLS: toolsBlock(c.about.tools || []),
      CONTACT_EYEBROW: esc(c.contact.eyebrow),
      CONTACT_HEADING: esc(c.contact.heading),
      CONTACT_LEAD: esc(c.contact.lead),
      PHONE_DISPLAY: esc(c.contact.phoneDisplay),
      PHONE_DIGITS: String(c.contact.phoneDigits).replace(/\D/g, ''),
      SOCIAL_LINKS: socialLinks,
      SOCIAL_STYLES: socialLinks ? '<link rel="stylesheet" href="admin/social.css">\n' : '',
      WA_URL: esc(waUrl(c.contact.phoneDigits, c.contact.whatsappMessage)),
      FOOTER_NAME: esc(c.footer.name),
      FOOTER_ROLE: esc(c.footer.role)
    };
    return template.replace(/\{\{([A-Z_]+)\}\}/g, function (m, key) {
      return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : m;
    });
  }

  root.SiteRender = { render: render, waUrl: waUrl, esc: esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.SiteRender;
})(typeof window !== 'undefined' ? window : globalThis);
