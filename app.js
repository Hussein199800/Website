(function () {
  'use strict';

  var LABELS = {
    app: { type: 'تطبيق', action: 'تحميل' },
    web: { type: 'موقع', action: 'فتح' }
  };

  var state = { filter: 'all', query: '', projects: [] };
  var $ = function (sel) { return document.querySelector(sel); };

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  function openLink(url) { window.open(url, '_blank', 'noopener'); }

  function infoIcon() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>';
    return svg;
  }

  /* ---------- Cards ---------- */
  function isReady(p) { return p.available !== false; }

  function actionLink(p, cls) {
    var label = LABELS[p.type];
    if (p.links && p.links.length && isReady(p)) {
      // مشروع بأكثر من قسم: زر لكل قسم
      return el('div', { class: 'link-group' }, p.links.map(function (l) {
        var a = el('a', { class: cls, href: l.url, target: '_blank', rel: 'noopener', text: l.label });
        a.addEventListener('click', function () { onLaunch(p); });
        return a;
      }));
    }
    if (!isReady(p) && p.beta) {
      var b = el('a', { class: cls, href: p.beta.url, target: '_blank', rel: 'noopener', text: 'حمّل التجريبية' });
      b.addEventListener('click', function () { onLaunch(p); });
      return b;
    }
    if (!isReady(p)) {
      return el('a', { class: cls, 'aria-disabled': 'true', role: 'link', text: 'قريباً' });
    }
    var a = el('a', { class: cls, href: p.url, target: '_blank', rel: 'noopener', text: label.action });
    a.addEventListener('click', function () { onLaunch(p); });
    return a;
  }

  function onLaunch(p) {
    if (p.type === 'app') toast('بدأ تحميل «' + p.name + '». إذا ما بلّش، شغّل VPN وجرّب مرة تانية.');
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 5000);
  }

  // لون التطبيق أرضية للبطاقة، والنص أبيض أو داكن حسب فتاحة اللون
  function isLight(hex) {
    var n = parseInt(String(hex || '#000000').slice(1), 16);
    var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(n >> 16 & 255) + 0.7152 * f(n >> 8 & 255) + 0.0722 * f(n & 255) > 0.2;
  }

  function icon(p, size) {
    return el('img', { class: 'app-icon', src: p.icon, alt: '', width: size, height: size });
  }

  // اسم المشروع زر يغطي البطاقة كلها ويفتح التفاصيل؛ زر التحميل فوقه
  function titleButton(p) {
    var b = el('button', { class: 'cover', type: 'button', 'aria-haspopup': 'dialog', text: p.name });
    b.addEventListener('click', function () { openSheet(p, b); });
    return el('h3', {}, [b]);
  }

  function card(p) {
    var dev = p.status === 'dev';
    var node = el('article', { class: 'card' + (dev ? ' is-dev' : '') + (isLight(p.color) ? ' on-light' : '') }, [
      icon(p, 84),
      el('div', { class: 'card-text' }, [
        titleButton(p),
        el('p', { class: 'tagline', text: p.tagline })
      ]),
      el('div', { class: 'card-foot' }, [
        actionLink(p, 'btn'),
        el('span', { class: 'ver', text: [dev ? 'غير مكتمل' : '', p.version].filter(Boolean).join(' · ') })
      ])
    ]);
    node.style.setProperty('--c', p.color);
    return node;
  }

  function listRow(p) {
    return el('article', { class: 'row' }, [
      icon(p, 60),
      el('div', { class: 'card-text' }, [titleButton(p), el('p', { class: 'tagline', text: p.tagline })]),
      actionLink(p, 'btn')
    ]);
  }

  /* ---------- السوق: كل تطبيق دكان، وغير المكتمل بابه مسكّر ---------- */
  function street() {
    var apps = state.projects.filter(function (p) { return p.type === 'app'; });
    apps.sort(function (a, b) { return (a.status === 'dev') - (b.status === 'dev'); });
    $('#street').replaceChildren.apply($('#street'), apps.map(function (p, i) {
      var dev = p.status === 'dev';
      var b = el('button', { class: 'shop' + (dev ? ' is-shut' : ''), type: 'button', 'aria-haspopup': 'dialog', 'aria-label': p.name + (dev ? '، غير مكتمل' : '') }, [
        el('span', { class: 'upper' }, [el('i'), el('i')]),
        el('span', { class: 'sign', text: p.name }),
        el('span', { class: 'awning' }),
        el('span', { class: 'door' }, [
          el('span', { class: 'shutter' }),
          icon(p, 76),
          dev ? el('span', { class: 'tag', text: 'غير مكتمل' }) : null
        ])
      ]);
      b.style.setProperty('--c', p.color);
      b.style.setProperty('--i', i);
      b.addEventListener('click', function () { openSheet(p, b); });
      return b;
    }));
  }

  // البحث في الاسم والوصف والميزات، مع تجاهل الفرق بين الهمزات والتاء المربوطة والألف المقصورة
  function norm(s) {
    return String(s).toLowerCase().replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  }
  function searchText(p) {
    return norm([p.name, p.tagline, p.what].concat(p.features || []).join(' '));
  }

  // "section": "org" يضع الموقع في «مواقع المؤسسات» بدل «مواقع أخرى»
  function group(p) { return p.status === 'dev' ? 'dev' : (p.section || p.type); }

  function render() {
    var q = norm(state.query.trim());
    var shown = 0;
    ['app', 'org', 'web', 'dev'].forEach(function (key) {
      var grid = $('#grid-' + key);
      var section = document.querySelector('[data-section="' + key + '"]');
      var items = state.projects.filter(function (p) {
        return group(p) === key && (!q || searchText(p).indexOf(q) !== -1);
      });
      var cards = items.map(key === 'app' || key === 'dev' ? card : listRow);
      grid.replaceChildren.apply(grid, cards);
      var visible = items.length > 0 && (state.filter === 'all' || state.filter === key);
      section.hidden = !visible;
      if (visible) shown += items.length;
    });
    $('#empty').hidden = shown > 0;
  }

  function formatDate(iso) {
    try {
      return new Date(iso).toLocaleDateString('ar-SY-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
    } catch (e) { return String(iso).slice(0, 10); }
  }

  /* ---------- Details sheet ---------- */
  var lastFocus = null;

  function row(title, content) {
    var body;
    if (Array.isArray(content)) {
      body = el('ul', {}, content.map(function (t) { return el('li', { text: t }); }));
    } else {
      body = el('p', { text: content });
    }
    return el('div', { class: 'info-row' }, [el('h4', { text: title }), body]);
  }

  function openSheet(p, opener) {
    lastFocus = opener || document.activeElement;
    var label = LABELS[p.type];
    $('#sheetIcon').src = p.icon;
    $('#sheetTitle').textContent = p.name;
    $('#sheetMeta').textContent = label.type + (p.version ? ' · v' + p.version : '') + (p.status === 'dev' ? ' · غير مكتمل' : '') + (p.updated ? ' · آخر تحديث ' + formatDate(p.updated) : '');
    var body = $('#sheetBody');
    body.replaceChildren(
      p.note ? el('p', { class: 'note', text: p.note }) : el('span'),
      row('شو هو', p.what),
      row('المواصفات', p.features || []),
      row('لمين', p.audience),
      row('الغاية', p.goal),
      (p.whatsNew && p.whatsNew.length) ? row('شو الجديد', p.whatsNew) : el('span')
    );
    body.scrollTop = 0;
    var old = $('#sheetAction');
    var action = actionLink(p, 'btn btn-wide');
    action.id = 'sheetAction';
    old.replaceWith(action);
    $('#sheetHint').hidden = !(p.type === 'app' && (isReady(p) || p.beta));
    $('#backdrop').hidden = false;
    $('#sheet').hidden = false;
    document.body.classList.add('no-scroll');
    $('#sheetClose').focus();
  }

  function closeSheet() {
    if ($('#sheet').hidden) return;
    $('#sheet').hidden = true;
    $('#backdrop').hidden = true;
    document.body.classList.remove('no-scroll');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ---------- Theme ---------- */
  function currentTheme() {
    var t = document.documentElement.dataset.theme;
    if (t) return t;
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function toggleTheme() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch (e) {}
    syncThemeColor();
  }
  function syncThemeColor() {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = currentTheme() === 'dark' ? '#1d1b45' : '#ffc531';
  }

  /* ---------- Wire up ---------- */
  function bind() {
    $('#search').addEventListener('input', function (e) { state.query = e.target.value; render(); });
    document.querySelectorAll('.chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.filter = chip.dataset.filter;
        document.querySelectorAll('.chip').forEach(function (c) { 
          c.classList.toggle('is-active', c === chip);
          c.setAttribute('aria-pressed', c === chip);
        });
        render();
      });
    });
    $('#themeBtn').addEventListener('click', toggleTheme);
    $('#sheetClose').addEventListener('click', closeSheet);
    $('#backdrop').addEventListener('click', closeSheet);
    document.addEventListener('keydown', function (e) { 
      if ($('#sheet').hidden) return;
      if (e.key === 'Escape') closeSheet();
      if (e.key === 'Tab') {
        // التنقل يبقى داخل النافذة المفتوحة
        var f = $('#sheet').querySelectorAll('button, a[href]');
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    $('#year').textContent = new Date().getFullYear();
    syncThemeColor();
  }

  function init(data) {
    state.projects = data.projects || [];
    street();
    if (data.contact) {
      $('#tg').href = data.contact.telegram;
      $('#wa').href = data.contact.whatsapp;
      if (data.contact.channel) $('#channel').href = data.contact.channel;
    }
    render();
  }

  bind();
  fetch('projects.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(init)
    .catch(function () {
      $('#empty').textContent = 'تعذّر تحميل المشاريع، حدّث الصفحة.';
      $('#empty').hidden = false;
    });
})();
