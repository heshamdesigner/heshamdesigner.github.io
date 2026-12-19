/* لوحة التحكم — Hesham Designer
   Static page: signs in with GitHub device flow, edits content.json,
   and publishes one commit (content.json + index.html + new images). */
(function () {
  'use strict';

  var cfg = Object.assign({}, window.ADMIN_CONFIG);
  var q = new URLSearchParams(location.search);
  var isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (isLocal) {
    if (q.get('api')) cfg.apiBase = q.get('api');
    if (q.get('oauth')) cfg.oauthBase = q.get('oauth');
    if (q.get('client')) cfg.clientId = q.get('client');
  }

  var TOKEN_KEY = 'hd_admin_token';
  var REPO = '/repos/' + cfg.owner + '/' + cfg.repo;

  var state = {
    token: null,
    content: null,
    template: null,
    snapshot: '',
    uploads: {},     // repo path -> { base64, mime }
    previews: {},    // repo path -> dataURL for instant preview
    contentSha: null,
    busy: false,
    flow: { device: null, timer: null, cancelled: false }
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return [].slice.call((root || document).querySelectorAll(sel)); };

  /* ---------------- messages ---------------- */
  function msg(node, kind, text) {
    if (!node) return;
    node.hidden = false;
    node.className = 'msg is-' + kind;
    node.innerHTML = text;
  }
  function clearMsg(node) { if (node) { node.hidden = true; node.innerHTML = ''; } }

  /* ---------------- errors in plain Arabic ---------------- */
  function arabicError(e) {
    if (e && e.deviceError) {
      switch (e.deviceError) {
        case 'expired_token': return 'الكود انتهت مدته. دوس دخول تاني وهتلاقي كود جديد.';
        case 'access_denied': return 'الموافقة اتلغت من جت هاب. لو غيرت رأيك دوس دخول تاني.';
        case 'authorization_pending': return 'لسه مستني الموافقة من جت هاب.';
        case 'slow_down': return 'جت هاب طلب مننا نهدي شوية، بنكمل دلوقتي.';
        default: return 'جت هاب رفض الطلب (' + e.deviceError + '). جرب تاني.';
      }
    }
    var s = e && e.status;
    if (s === 401) return 'الدخول انتهى أو مش مقبول. دوس خروج وادخل تاني بجت هاب.';
    if (s === 403) return 'الحساب مش عنده صلاحية يعدّل في الريبو. راجع إنك عامل حساب جت هاب اللي عليه الموقع.';
    if (s === 404) return 'مش لاقي الملف أو الريبو. ممكن المحتوى اتشال من الريبو، أو الحساب مش متاح له.';
    if (s === 409 || s === 422) return 'في تعديل تاني اتحفظ على الموقع بعد ما فتحت الصفحة. دوس «رجّع آخر نسخة» وجرب تاني.';
    if (s === 429) return 'جت هاب بيقول استنى شوية قبل ما نعيد المحاولة.';
    if (e && e.name === 'TypeError') return 'مفيش اتصال بجت هاب. اتأكد من النت وجرب تاني.';
    if (e && /Unexpected token|JSON|SyntaxError/.test(String(e.message))) {
      return 'الرد اللي رجع من السيرفر مش مفهوم. اعمل ريفريش للصفحة وجرب تاني.';
    }
    return 'حصلت مشكلة: ' + ((e && e.message) || 'حاجة مش معروفة') + '. جرب تاني، ولو كررت نفس المشكلة قوللي.';
  }

  /* ---------------- tiny fetch wrapper ---------------- */
  function gh(path, opts) {
    opts = opts || {};
    var headers = {
      'Authorization': 'Bearer ' + state.token,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (opts.body) headers['Content-Type'] = 'application/json';
    return fetch(cfg.apiBase + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store'
    }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (err) { data = null; }
        if (!res.ok) {
          var e = new Error((data && data.message) || ('HTTP ' + res.status));
          e.status = res.status; e.data = data;
          throw e;
        }
        return data;
      });
    });
  }

  function b64ToText(b64) {
    var clean = String(b64).replace(/\s/g, '');
    var bin = atob(clean);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }

  /* ---------------- device flow ---------------- */
  function startDeviceFlow() {
    var gateMsg = $('#gateMsg');
    clearMsg(gateMsg);
    if (!cfg.clientId) {
      msg(gateMsg, 'err', 'الإعداد لسه ناقص: مفتاح التطبيق (Client ID) مش متسجل. قوللي وأنا أظبطه.');
      return;
    }
    var btn = $('#startFlow');
    btn.disabled = true;
    state.flow.cancelled = false;

    fetch(cfg.oauthBase + '/login/device/code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
      body: new URLSearchParams({ client_id: cfg.clientId, scope: cfg.scope || 'public_repo' }).toString()
    }).then(function (res) {
      return res.json();
    }).then(function (d) {
      if (!d || !d.device_code) {
        var e = new Error('device code failed');
        e.deviceError = (d && d.error) || 'unknown';
        throw e;
      }
      state.flow.device = d;
      $('#deviceCode').textContent = d.user_code;
      $('#openDevice').href = d.verification_uri || 'https://github.com/login/device';
      $('#device').hidden = false;
      $('#deviceState').textContent = 'مستني موافقتك…';
      btn.hidden = true;
      pollToken(d, Number(d.interval || 5) * 1000);
    }).catch(function (e) {
      btn.disabled = false;
      msg(gateMsg, 'err', arabicError(e));
    });
  }

  function pollToken(d, wait) {
    if (state.flow.cancelled) return;
    var expiresAt = Date.now() + Number(d.expires_in || 900) * 1000;
    function tick() {
      if (state.flow.cancelled) return;
      if (Date.now() > expiresAt) {
        state.flow.device = null;
        $('#device').hidden = true;
        $('#startFlow').hidden = false; $('#startFlow').disabled = false;
        msg($('#gateMsg'), 'err', 'الكود انتهت مدته. دوس دخول تاني.');
        return;
      }
      fetch(cfg.oauthBase + '/login/oauth/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
        body: new URLSearchParams({
          client_id: cfg.clientId,
          device_code: d.device_code,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code'
        }).toString()
      }).then(function (r) { return r.json(); }).then(function (t) {
        if (state.flow.cancelled) return;
        if (t && t.access_token) {
          $('#deviceState').textContent = 'تم الدخول، بنحمّل المحتوى…';
          connectWithToken(t.access_token, true);
          return;
        }
        var err = (t && t.error) || 'unknown';
        if (err === 'authorization_pending') { setTimeout(tick, wait); return; }
        if (err === 'slow_down') { wait += 5000; setTimeout(tick, wait); return; }
        var e = new Error(err); e.deviceError = err;
        $('#device').hidden = true;
        $('#startFlow').hidden = false; $('#startFlow').disabled = false;
        msg($('#gateMsg'), 'err', arabicError(e));
      }).catch(function (e) {
        $('#deviceState').textContent = 'مفيش اتصال، بجرب تاني…';
        setTimeout(tick, Math.max(wait, 5000));
      });
    }
    setTimeout(tick, wait);
  }

  /* ---------------- connect + load ---------------- */
  function connectWithToken(token, fromFlow) {
    state.token = token;
    return gh(REPO).then(function (repo) {
      if (!repo || !repo.permissions || !repo.permissions.push) {
        var e = new Error('no push'); e.status = 403; throw e;
      }
      return loadAll();
    }).then(function () {
      localStorage.setItem(TOKEN_KEY, token);
      showApp();
    }).catch(function (e) {
      state.token = null;
      localStorage.removeItem(TOKEN_KEY);
      if (fromFlow) {
        $('#device').hidden = true;
        $('#startFlow').hidden = false; $('#startFlow').disabled = false;
        msg($('#gateMsg'), 'err', arabicError(e));
      }
    });
  }

  function loadAll() {
    return Promise.all([
      fetch('template.html', { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('template');
        return r.text();
      }),
      gh(REPO + '/contents/content.json?ref=' + cfg.branch)
    ]).then(function (out) {
      state.template = out[0];
      state.contentSha = out[1].sha;
      state.content = JSON.parse(b64ToText(out[1].content));
      state.snapshot = JSON.stringify(state.content);
      state.uploads = {}; state.previews = {};
    });
  }

  /* ---------------- show app ---------------- */
  function showApp() {
    $('#gate').hidden = true;
    $('#app').hidden = false;
    $('#signOut').hidden = false;
    $('#viewSite').href = cfg.siteUrl;
    renderForm();
  }

  function signOut() {
    localStorage.removeItem(TOKEN_KEY);
    state.token = null; state.content = null;
    location.reload();
  }

  /* ---------------- form ---------------- */
  function get(path) {
    return path.split('.').reduce(function (o, k) { return o ? o[k] : undefined; }, state.content);
  }
  function set(path, value) {
    var parts = path.split('.');
    var last = parts.pop();
    var obj = parts.reduce(function (o, k) { return o[k]; }, state.content);
    obj[last] = value;
  }

  function renderForm() {
    $$('[data-k]').forEach(function (input) {
      var v = get(input.getAttribute('data-k'));
      input.value = v == null ? '' : v;
      input.oninput = function () {
        set(input.getAttribute('data-k'), input.value);
        touch();
      };
    });
    renderMarquee();
    renderCats();
    renderWorks();
    renderServices();
    renderParas();
    renderTools();
    renderSocial();
    touch();
  }

  function touch() {
    var dirty = JSON.stringify(state.content) !== state.snapshot || Object.keys(state.uploads).length > 0;
    var el = $('#saveState');
    el.textContent = dirty ? 'في تغييرات لسه متحفظتش' : 'كله متحفظ';
    el.classList.toggle('is-dirty', dirty);
  }

  /* ---------------- marquee ---------------- */
  function renderMarquee() {
    var box = $('#marqueeList');
    box.innerHTML = '';
    state.content.marquee.forEach(function (word, i) {
      var chip = document.createElement('span');
      chip.className = 'chip';
      var input = document.createElement('input');
      input.value = word;
      input.oninput = function () { state.content.marquee[i] = input.value; touch(); };
      var del = document.createElement('button');
      del.type = 'button'; del.textContent = '×'; del.title = 'امسح';
      del.onclick = function () { state.content.marquee.splice(i, 1); renderMarquee(); touch(); };
      chip.appendChild(input); chip.appendChild(del);
      box.appendChild(chip);
    });
  }

  /* ---------------- categories ---------------- */
  function catList() {
    var w = state.content.works;
    return w && Array.isArray(w.categories) ? w.categories : [];
  }

  function worksIn(catId) {
    return (state.content.works.items || []).filter(function (w) { return w.cat === catId; }).length;
  }

  function renderCats() {
    var box = $('#catList');
    box.innerHTML = '';
    var list = catList();
    if (!list.length) {
      var none = document.createElement('p');
      none.className = 'card__hint';
      none.textContent = 'مفيش تصنيفات دلوقتي. ضيف تصنيف، وهيبقى زرار فوق الأعمال في الموقع.';
      box.appendChild(none);
      return;
    }
    list.forEach(function (cat, i) {
      var row = document.createElement('div');
      row.className = 'work';
      row.style.gridTemplateColumns = '1fr auto';

      var main = document.createElement('div');
      main.className = 'work__main';
      var l = document.createElement('label');
      l.className = 'field';
      var s = document.createElement('span'); s.textContent = 'اسم التصنيف زي ما بيظهر للزائر';
      var inp = document.createElement('input');
      inp.value = cat.name || '';
      inp.oninput = function () { cat.name = inp.value; touch(); };
      inp.onchange = function () { renderWorks(); };  /* أسماء التصنيفات في قوائم الأعمال */
      var used = worksIn(cat.id);
      var hint = document.createElement('em');
      hint.textContent = used
        ? (used === 1 ? 'عمل واحد في التصنيف ده' : used + ' أعمال في التصنيف ده')
        : 'مفيش أعمال في التصنيف ده لسه — الزرار هيظهر في الموقع وفاضي';
      l.appendChild(s); l.appendChild(inp); l.appendChild(hint);
      main.appendChild(l);

      var side = document.createElement('div');
      side.className = 'work__side';
      var num = document.createElement('div');
      num.className = 'work__num';
      num.textContent = (i < 9 ? '0' : '') + (i + 1);
      side.appendChild(num);
      side.appendChild(iconBtn('↑', 'طلّعه فوق', function () { swapCat(i, -1); }, i === 0));
      side.appendChild(iconBtn('↓', 'نزّله تحت', function () { swapCat(i, 1); }, i === list.length - 1));
      side.appendChild(iconBtn('🗑', 'امسح', function () {
        var q = used
          ? 'التصنيف «' + (cat.name || '') + '» فيه ' + used + ' عمل. لو مسحته، الأعمال دي تبقى «بدون تصنيف» وبتظهر في «الكل» بس. تمام؟'
          : 'تحذف التصنيف «' + (cat.name || '') + '»؟';
        if (!confirm(q)) return;
        (state.content.works.items || []).forEach(function (w) {
          if (w.cat === cat.id) delete w.cat;
        });
        list.splice(i, 1);
        renderCats(); renderWorks(); touch();
      }, false, true));

      row.appendChild(main); row.appendChild(side);
      box.appendChild(row);
    });

    function swapCat(from, dir) {
      var to = from + dir;
      if (to < 0 || to >= list.length) return;
      var t = list[from]; list[from] = list[to]; list[to] = t;
      renderCats(); renderWorks(); touch();
    }
  }

  function catField(item) {
    var list = catList();
    var l = document.createElement('label');
    l.className = 'field';
    var s = document.createElement('span'); s.textContent = 'التصنيف — الزرار اللي العمل بيظهر تحته';
    var sel = document.createElement('select');
    var none = document.createElement('option');
    none.value = '';
    none.textContent = list.length ? 'بدون تصنيف — بيظهر في «الكل» بس' : 'بدون تصنيف (مفيش تصنيفات لسه) — بيظهر في «الكل»';
    sel.appendChild(none);
    var known = false;
    list.forEach(function (cat) {
      var o = document.createElement('option');
      o.value = cat.id;
      o.textContent = cat.name || cat.id;
      sel.appendChild(o);
      if (item.cat === cat.id) known = true;
    });
    sel.value = known ? item.cat : '';
    sel.onchange = function () {
      if (sel.value) item.cat = sel.value; else delete item.cat;
      touch();
      renderCats();          /* عدد الأعمال اللي جنب اسم التصنيف */
    };
    l.appendChild(s); l.appendChild(sel);
    return l;
  }

  /* ---------------- works ---------------- */
  function renderWorks() {
    var box = $('#worksList');
    box.innerHTML = '';
    var items = state.content.works.items;
    items.forEach(function (item, i) {
      box.appendChild(workRow(item, i));
    });
  }

  function workRow(item, i) {
    var items = state.content.works.items;
    var wrap = document.createElement('div');
    wrap.className = 'work';

    var thumb = document.createElement('div');
    thumb.className = 'work__thumb';
    var img = document.createElement('img');
    img.alt = '';
    img.src = state.previews[item.image] || ('../' + item.image);
    var lab = document.createElement('label');
    lab.textContent = 'غيّر الصورة';
    var file = document.createElement('input');
    file.type = 'file'; file.accept = 'image/*';
    file.onchange = function () { onPickImage(file.files[0], item, i); };
    lab.appendChild(file);
    thumb.appendChild(img); thumb.appendChild(lab);

    var main = document.createElement('div');
    main.className = 'work__main';

    main.appendChild(field('العنوان', item.title, function (v) { item.title = v; touch(); }));
    main.appendChild(catField(item));
    main.appendChild(field('الوصف تحت الصورة', item.caption, function (v) { item.caption = v; touch(); }));
    main.appendChild(field('الوصف للي مش شايف الصورة (alt)', item.alt, function (v) { item.alt = v; touch(); }));

    /* --- صفحة المشروع --- */
    var ideaLabel = document.createElement('label');
    ideaLabel.className = 'field';
    var ideaSpan = document.createElement('span');
    ideaSpan.textContent = 'الفكرة — الكلام اللي بيظهر في صفحة المشروع';
    var ideaTa = document.createElement('textarea');
    ideaTa.rows = 3;
    ideaTa.placeholder = 'إيه فكرة البوستر، وإيه اللي عملته فيه. سطرين كفاية.';
    ideaTa.value = item.idea || '';
    ideaTa.oninput = function () { item.idea = ideaTa.value; touch(); };
    ideaLabel.appendChild(ideaSpan); ideaLabel.appendChild(ideaTa);
    main.appendChild(ideaLabel);

    main.appendChild(beforeSlot(item));

    var details = document.createElement('div');
    details.className = 'fieldrow';
    details.appendChild(field('العميل (اختياري)', item.client || '', function (v) { item.client = v; touch(); }));
    details.appendChild(field('السنة (اختياري)', item.year || '', function (v) { item.year = v; touch(); }));
    details.appendChild(field('الأدوات (اختياري)', item.tools || '', function (v) { item.tools = v; touch(); }));
    main.appendChild(details);

    if (i === 0) {
      main.appendChild(field('التسمية الإنجليزية (بتظهر تحت صورة أول الصفحة)', item.label || '', function (v) { item.label = v; touch(); }));
    }

    var side = document.createElement('div');
    side.className = 'work__side';
    var num = document.createElement('div');
    num.className = 'work__num';
    num.textContent = (i < 9 ? '0' : '') + (i + 1);
    side.appendChild(num);
    side.appendChild(iconBtn('↑', 'طلّعه فوق', function () { move(i, -1); }, i === 0));
    side.appendChild(iconBtn('↓', 'نزّله تحت', function () { move(i, 1); }, i === items.length - 1));
    side.appendChild(iconBtn('🗑', 'امسح', function () {
      if (!confirm('تحذف «' + item.title + '» من الموقع؟')) return;
      items.splice(i, 1); renderWorks(); touch();
    }, false, true));

    wrap.appendChild(thumb); wrap.appendChild(main); wrap.appendChild(side);
    return wrap;

    function move(from, dir) {
      var to = from + dir;
      if (to < 0 || to >= items.length) return;
      var tmp = items[from]; items[from] = items[to]; items[to] = tmp;
      renderWorks(); touch();
    }
  }

  function field(label, value, onInput) {
    var l = document.createElement('label');
    l.className = 'field';
    var s = document.createElement('span'); s.textContent = label;
    var inp = document.createElement('input');
    inp.value = value == null ? '' : value;
    inp.oninput = function () { onInput(inp.value); };
    l.appendChild(s); l.appendChild(inp);
    return l;
  }

  function iconBtn(txt, title, fn, disabled, danger) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'iconbtn' + (danger ? ' iconbtn--danger' : '');
    b.textContent = txt; b.title = title;
    b.disabled = !!disabled;
    b.onclick = fn;
    return b;
  }

  function onPickImage(file, item, index) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { alert('الملف لازم يكون صورة.'); return; }
    if (file.size > 8 * 1024 * 1024) { alert('الصورة كبيرة (أكتر من 8 ميجا). صغّرها شوية وجرب تاني.'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var dataUrl = reader.result;
      var probe = new Image();
      probe.onload = function () {
        var ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        var path = 'assets/img/uploads/img-' + Date.now() + '-' + Math.floor(Math.random() * 1000) + '.' + ext;
        state.uploads[path] = { base64: String(dataUrl).split(',')[1], mime: file.type };
        state.previews[path] = dataUrl;
        item.image = path;
        item.w = probe.naturalWidth;
        item.h = probe.naturalHeight;
        renderWorks();
        touch();
      };
      probe.onerror = function () { alert('مش قادر أقرا الصورة دي. جرب صورة تانية.'); };
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  function beforeSlot(item) {
    var wrap = document.createElement('div');
    wrap.className = 'work__before';

    var thumb = document.createElement('div');
    thumb.className = 'work__beforeThumb';
    if (item.before) {
      var im = document.createElement('img');
      im.alt = '';
      im.src = state.previews[item.before] || ('../' + item.before);
      thumb.appendChild(im);
    } else {
      thumb.textContent = 'مفيش';
    }

    var meta = document.createElement('div');
    meta.className = 'work__beforeMeta';
    var tip = document.createElement('em');
    tip.textContent = 'صورة قبل التصميم (اختياري) — بتظهر جنب البوستر في صفحة المشروع';
    meta.appendChild(tip);

    var row = document.createElement('div');
    row.className = 'work__beforeBtns';

    var lab = document.createElement('label');
    lab.className = 'btn btn--ghost btn--sm';
    lab.textContent = item.before ? 'غيّر صورة قبل' : 'ارفع صورة قبل';
    var file = document.createElement('input');
    file.type = 'file'; file.accept = 'image/*'; file.style.display = 'none';
    file.onchange = function () { onPickBefore(file.files[0], item); };
    lab.appendChild(file);
    row.appendChild(lab);

    if (item.before) {
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn--ghost btn--sm';
      del.textContent = 'امسحها';
      del.onclick = function () {
        delete item.before;
        renderWorks(); touch();
      };
      row.appendChild(del);
    }

    meta.appendChild(row);
    wrap.appendChild(thumb); wrap.appendChild(meta);
    return wrap;
  }

  function onPickBefore(file, item) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { alert('الملف لازم يكون صورة.'); return; }
    if (file.size > 8 * 1024 * 1024) { alert('الصورة كبيرة (أكتر من 8 ميجا). صغّرها شوية وجرب تاني.'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var dataUrl = reader.result;
      var probe = new Image();
      probe.onload = function () {
        var ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        var path = 'assets/img/uploads/before-' + Date.now() + '-' + Math.floor(Math.random() * 1000) + '.' + ext;
        state.uploads[path] = { base64: String(dataUrl).split(',')[1], mime: file.type };
        state.previews[path] = dataUrl;
        item.before = path;
        renderWorks(); touch();
      };
      probe.onerror = function () { alert('مش قادر أقرا الصورة دي. جرب صورة تانية.'); };
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  /* ---------------- services ---------------- */
  function renderServices() {
    var box = $('#servicesList');
    box.innerHTML = '';
    state.content.services.items.forEach(function (item, i) {
      var wrap = document.createElement('div');
      wrap.className = 'work';
      var main = document.createElement('div');
      main.className = 'work__main';
      main.appendChild(field('اسم الخدمة', item.title, function (v) { item.title = v; touch(); }));
      var l = document.createElement('label');
      l.className = 'field';
      var s = document.createElement('span'); s.textContent = 'الوصف';
      var ta = document.createElement('textarea'); ta.rows = 2; ta.value = item.body;
      ta.oninput = function () { item.body = ta.value; touch(); };
      l.appendChild(s); l.appendChild(ta);
      main.appendChild(l);
      var side = document.createElement('div');
      side.className = 'work__side';
      var num = document.createElement('div');
      num.className = 'work__num';
      num.textContent = (i < 9 ? '0' : '') + (i + 1);
      side.appendChild(num);
      side.appendChild(iconBtn('↑', 'طلّعه فوق', function () { swap(i, -1); }, i === 0));
      side.appendChild(iconBtn('↓', 'نزّله تحت', function () { swap(i, 1); }, i === state.content.services.items.length - 1));
      side.appendChild(iconBtn('🗑', 'امسح', function () {
        state.content.services.items.splice(i, 1); renderServices(); touch();
      }, false, true));
      wrap.appendChild(main); wrap.appendChild(side);
      box.appendChild(wrap);
      function swap(from, dir) {
        var to = from + dir; var arr = state.content.services.items;
        if (to < 0 || to >= arr.length) return;
        var t = arr[from]; arr[from] = arr[to]; arr[to] = t;
        renderServices(); touch();
      }
    });
  }

  /* ---------------- about ---------------- */
  function renderParas() {
    var box = $('#aboutParas');
    box.innerHTML = '';
    state.content.about.paragraphs.forEach(function (p, i) {
      var l = document.createElement('label');
      l.className = 'field';
      var s = document.createElement('span'); s.textContent = 'فقرة ' + (i + 1);
      var ta = document.createElement('textarea'); ta.rows = 3; ta.value = p;
      ta.oninput = function () { state.content.about.paragraphs[i] = ta.value; touch(); };
      var del = document.createElement('button');
      del.type = 'button'; del.className = 'btn btn--ghost btn--sm';
      del.textContent = 'امسح الفقرة';
      del.onclick = function () {
        state.content.about.paragraphs.splice(i, 1); renderParas(); touch();
      };
      l.appendChild(s); l.appendChild(ta); l.appendChild(del);
      box.appendChild(l);
    });
  }

  function renderTools() {
    var box = $('#toolsList');
    box.innerHTML = '';
    state.content.about.tools.forEach(function (t, i) {
      var row = document.createElement('div');
      row.className = 'work';
      row.style.gridTemplateColumns = '1fr 140px auto';
      var main = document.createElement('div');
      main.className = 'work__main';
      main.appendChild(field('الأداة', t.name, function (v) { t.name = v; touch(); }));
      var l = document.createElement('label');
      l.className = 'field';
      var s = document.createElement('span'); s.textContent = 'التاج';
      var inp = document.createElement('input'); inp.value = t.tag; inp.dir = 'ltr';
      inp.oninput = function () { t.tag = inp.value; touch(); };
      l.appendChild(s); l.appendChild(inp);
      var side = document.createElement('div');
      side.className = 'work__side';
      side.appendChild(iconBtn('🗑', 'امسح', function () {
        state.content.about.tools.splice(i, 1); renderTools(); touch();
      }, false, true));
      row.appendChild(main); row.appendChild(l); row.appendChild(side);
      box.appendChild(row);
    });
  }

  /* ---------------- contact links ---------------- */
  function socialList() {
    return Array.isArray(state.content.contact.socialLinks) ? state.content.contact.socialLinks : [];
  }

  function renderSocial() {
    var list = socialList();
    var box = $('#socialList');
    var catalog = window.SiteSocial;
    box.replaceChildren();
    if (!list.length) {
      var empty = document.createElement('p');
      empty.className = 'card__hint social-admin__empty';
      empty.textContent = 'مفيش روابط إضافية لسه. دوس «ضيف لينك» عشان تبدأ.';
      box.appendChild(empty);
      return;
    }
    list.forEach(function (entry, i) {
      var row = document.createElement('div');
      row.className = 'social-admin__row';
      var preview = document.createElement('span');
      preview.className = 'social-admin__preview';
      preview.setAttribute('aria-hidden', 'true');

      var fields = document.createElement('div'); fields.className = 'social-admin__fields';
      var iconField = document.createElement('label'); iconField.className = 'field';
      var iconLabel = document.createElement('span'); iconLabel.textContent = 'الأيقونة';
      var select = document.createElement('select');
      catalog.keys.forEach(function (key) {
        var option = document.createElement('option');
        option.value = key; option.textContent = catalog.label(key); select.appendChild(option);
      });
      select.value = catalog.has(entry.icon) ? entry.icon : '';
      iconField.append(iconLabel, select);

      var urlField = document.createElement('label'); urlField.className = 'field';
      var urlLabel = document.createElement('span'); urlLabel.textContent = 'الرابط';
      var url = document.createElement('input');
      url.type = 'text'; url.dir = 'ltr'; url.autocomplete = 'off';
      url.autocapitalize = 'none'; url.spellcheck = false;
      url.value = entry.url || '';
      urlField.append(urlLabel, url);
      fields.append(iconField, urlField);

      function refreshPreview() {
        var email = entry.icon === 'email' || entry.icon === 'gmail';
        url.placeholder = email ? 'name@example.com' : 'https://example.com/profile';
        url.inputMode = email ? 'email' : 'url';
        if (preview.dataset.icon !== entry.icon) {
          preview.innerHTML = catalog.svg(entry.icon); preview.dataset.icon = entry.icon;
        }
        var invalid = !!url.value && !catalog.href(entry.icon, url.value);
        url.setAttribute('aria-invalid', String(invalid));
        url.setCustomValidity(invalid ? 'اكتب رابط يبدأ بـ https:// أو http://، أو عنوان بريد لو مختار أيقونة بريد.' : '');
        var name = catalog.label(entry.icon) || String(i + 1);
        select.setAttribute('aria-label', 'الأيقونة: ' + name);
        url.setAttribute('aria-label', 'الرابط: ' + name);
        actions.querySelectorAll('button').forEach(function (btn) {
          btn.setAttribute('aria-label', btn.title + ': ' + name);
        });
      }
      url.oninput = function () { entry.url = url.value; refreshPreview(); touch(); };
      select.onchange = function () { entry.icon = select.value; refreshPreview(); touch(); };

      var actions = document.createElement('div'); actions.className = 'social-admin__actions';
      var name = catalog.label(entry.icon) || String(i + 1);
      function button(text, label, handler, disabled, danger) {
        var btn = iconBtn(text, label, handler, disabled, danger);
        btn.setAttribute('aria-label', label + ': ' + name);
        return btn;
      }
      function move(dir) {
        var target = i + dir;
        if (target < 0 || target >= list.length) return;
        list.splice(i, 1); list.splice(target, 0, entry);
        renderSocial(); touch();
        var targetRow = box.children[target];
        var nextButton = targetRow.querySelectorAll('button')[dir < 0 ? 0 : 1];
        (nextButton.disabled ? targetRow.querySelector('select') : nextButton).focus();
      }
      actions.append(
        button('↑', 'طلّع اللينك فوق', function () { move(-1); }, i === 0),
        button('↓', 'نزّل اللينك تحت', function () { move(1); }, i === list.length - 1),
        button('🗑', 'احذف اللينك', function () {
          var selected = catalog.label(entry.icon) || String(i + 1);
          if (entry.url && !confirm('تحذف لينك «' + selected + '»؟')) return;
          list.splice(i, 1);
          renderSocial(); touch();
          var nextRow = box.children[Math.min(i, list.length - 1)];
          (nextRow ? nextRow.querySelector('select') : $('#addSocial')).focus();
        }, false, true)
      );
      refreshPreview();
      row.append(preview, fields, actions);
      box.appendChild(row);
    });
  }

  /* ---------------- save ---------------- */
  function validate() {
    var c = state.content;
    if (!c.works.items.length) return 'لازم يكون فيه عمل واحد على الأقل، أول عمل هو اللي بيظهر في أول الصفحة.';
    var bad = c.works.items.filter(function (w) { return !w.title || !w.image; });
    if (bad.length) return 'فيه عمل من غير عنوان أو صورة. كمّل بياناته الأول.';
    var cats = catList();
    var noName = cats.filter(function (x) { return !String(x.name || '').trim(); });
    if (noName.length) return 'فيه تصنيف من غير اسم. اكتب اسمه أو امسحه الأول.';
    if (!/^\d{8,15}$/.test(String(c.contact.phoneDigits).replace(/\D/g, ''))) return 'رقم التليفون لازم يكون أرقام بس بالكود الدولي، مثال 201121210304.';
    var links = socialList();
    var catalog = window.SiteSocial;
    for (var i = 0; i < links.length; i++) {
      if (!catalog.href(links[i].icon, links[i].url)) {
        var row = $('#socialList').children[i];
        if (row) {
          var field = row.querySelector(catalog.has(links[i].icon) ? 'input' : 'select');
          field.setAttribute('aria-invalid', 'true');
          field.focus();
        }
        return 'راجع رابط التواصل رقم ' + (i + 1) + ': اختار أيقونة واكتب رابط كامل يبدأ بـ https://، أو عنوان بريد لأيقونة البريد.';
      }
    }
    return null;
  }

  /* البيانات تفضل مظبوطة: تصنيفات من غير تكرار، وكل عمل مربوط بتصنيف موجود */
  function normalizeCats() {
    var w = state.content.works;
    var seen = {};
    var clean = [];
    (Array.isArray(w.categories) ? w.categories : []).forEach(function (x) {
      if (!x || !x.id || seen[x.id]) return;
      seen[x.id] = 1;
      if (!String(x.name || '').trim()) x.name = x.id;
      clean.push(x);
    });
    w.categories = clean;
    (w.items || []).forEach(function (it) {
      if (it.cat && !seen[it.cat]) delete it.cat;
    });
    if (!String(w.allLabel || '').trim()) w.allLabel = 'الكل';
  }

  function save() {
    if (state.busy) return;
    var problem = validate();
    if (problem) { msg($('#appMsg'), 'err', problem); return; }
    normalizeCats();

    state.busy = true;
    var btn = $('#save');
    btn.disabled = true; btn.textContent = 'بنشر…';
    var appMsg = $('#appMsg');
    clearMsg(appMsg);

    var html;
    try {
      html = window.SiteRender.render(state.content, state.template);
    } catch (e) {
      state.busy = false; btn.disabled = false; btn.textContent = 'حفظ ونشر';
      msg(appMsg, 'err', 'مش قادر أبني الصفحة من المحتوى ده. راجع الحقول وجرب تاني.');
      return;
    }

    var files = [
      { path: 'content.json', text: JSON.stringify(state.content, null, 2) + '\n' },
      { path: 'index.html', text: html }
    ];
    Object.keys(state.uploads).forEach(function (p) {
      files.push({ path: p, base64: state.uploads[p].base64 });
    });

    var parentSha, baseTree;
    gh(REPO + '/git/ref/heads/' + cfg.branch)
      .then(function (ref) { parentSha = ref.object.sha; return gh(REPO + '/git/commits/' + parentSha); })
      .then(function (commit) {
        baseTree = commit.tree.sha;
        return Promise.all(files.map(function (f) {
          var body = f.base64
            ? { content: f.base64, encoding: 'base64' }
            : { content: f.text, encoding: 'utf-8' };
          return gh(REPO + '/git/blobs', { method: 'POST', body: body })
            .then(function (b) { return { path: f.path, mode: '100644', type: 'blob', sha: b.sha }; });
        }));
      })
      .then(function (entries) {
        return gh(REPO + '/git/trees', { method: 'POST', body: { base_tree: baseTree, tree: entries } });
      })
      .then(function (tree) {
        var msgText = 'لوحة التحكم: تحديث المحتوى';
        var imgs = Object.keys(state.uploads).length;
        if (imgs) msgText += ' + ' + imgs + (imgs === 1 ? ' صورة جديدة' : ' صور جديدة');
        return gh(REPO + '/git/commits', {
          method: 'POST',
          body: { message: msgText, tree: tree.sha, parents: [parentSha] }
        });
      })
      .then(function (commit) {
        return gh(REPO + '/git/refs/heads/' + cfg.branch, {
          method: 'PATCH',
          body: { sha: commit.sha, force: false }
        });
      })
      .then(function () {
        state.snapshot = JSON.stringify(state.content);
        state.uploads = {};
        touch();
        msg(appMsg, 'ok',
          'اتحفظ واتنشر. الموقع بيتحدث في خلال دقيقة تقريبًا: ' +
          '<a href="' + cfg.siteUrl + '" target="_blank" rel="noopener">' + cfg.siteUrl + '</a>' +
          '<br>لو فتحته ولسه زي ما هو، اعمل ريفريش بعد شوية.');
      })
      .catch(function (e) {
        msg(appMsg, 'err', arabicError(e));
      })
      .then(function () {
        state.busy = false;
        btn.disabled = false; btn.textContent = 'حفظ ونشر';
      });
  }

  /* ---------------- boot ---------------- */
  function boot() {
    $('#viewSite').href = cfg.siteUrl;
    $('#startFlow').onclick = startDeviceFlow;
    $('#signOut').onclick = signOut;
    $('#cancelFlow').onclick = function () {
      state.flow.cancelled = true;
      $('#device').hidden = true;
      $('#startFlow').hidden = false; $('#startFlow').disabled = false;
      clearMsg($('#gateMsg'));
    };
    $('#copyCode').onclick = function () {
      var code = $('#deviceCode').textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(code);
      this.textContent = 'اتنسخ';
    };
    $('#save').onclick = save;
    $('#reload').onclick = function () {
      if (JSON.stringify(state.content) !== state.snapshot && !confirm('هترجع لآخر نسخة محفوظة وتضيع التعديلات اللي معملتهاش. تمام؟')) return;
      loadAll().then(function () { renderForm(); clearMsg($('#appMsg')); });
    };
    $('#addSocial').onclick = function () {
      if (!Array.isArray(state.content.contact.socialLinks)) state.content.contact.socialLinks = [];
      state.content.contact.socialLinks.push({ icon: 'facebook', url: '' });
      renderSocial(); touch();
      $('#socialList').lastElementChild.querySelector('select').focus();
    };
    $('#addMarquee').onclick = function () { state.content.marquee.push('كلمة جديدة'); renderMarquee(); touch(); };
    $('#addWork').onclick = function () {
      state.content.works.items.push({
        id: 'work-' + Date.now().toString(36),
        image: '', w: 1600, h: 1600, alt: '', title: 'عمل جديد', caption: '', label: '',
        idea: '', before: '', client: '', year: '', tools: '', cat: ''
      });
      renderWorks(); touch();
    };
    $('#addCat').onclick = function () {
      var w = state.content.works;
      if (!Array.isArray(w.categories)) w.categories = [];
      w.categories.push({ id: 'cat-' + Date.now().toString(36), name: 'تصنيف جديد' });
      renderCats(); renderWorks(); touch();
    };
    $('#addService').onclick = function () {
      state.content.services.items.push({ title: 'خدمة جديدة', body: '' });
      renderServices(); touch();
    };
    $('#addPara').onclick = function () { state.content.about.paragraphs.push(''); renderParas(); touch(); };
    $('#addTool').onclick = function () { state.content.about.tools.push({ name: 'أداة', tag: '' }); renderTools(); touch(); };

    window.addEventListener('beforeunload', function (e) {
      if (state.content && JSON.stringify(state.content) !== state.snapshot) {
        e.preventDefault(); e.returnValue = '';
      }
    });

    var saved = localStorage.getItem(TOKEN_KEY);
    if (saved) connectWithToken(saved, false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
