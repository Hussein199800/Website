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

  function icon(p, size) {
    return el('img', { class: 'app-icon', src: p.icon, alt: '', width: size, height: size });
  }

  // زر i يفتح التفاصيل، والضغط على أي مكان فارغ من البطاقة يفتحها أيضاً
  function card(p) {
    var dev = p.status === 'dev';
    var info = el('button', { class: 'info-btn', type: 'button', 'aria-haspopup': 'dialog', 'aria-label': 'تفاصيل ' + p.name }, [infoIcon()]);
    var node = el('article', { class: 'card' }, [
      icon(p, 64),
      el('div', { class: 'card-text' }, [
        el('h3', { text: p.name }),
        el('p', { class: 'tagline', text: p.tagline })
      ]),
      info,
      el('div', { class: 'card-foot' }, [
        actionLink(p, 'btn'),
        dev ? el('span', { class: 'tag', text: 'غير مكتمل' }) : null,
        p.version ? el('span', { class: 'ver', text: p.version }) : null
      ])
    ]);
    node.style.setProperty('--c', p.tint || p.color);
    node.addEventListener('click', function (e) {
      if (!e.target.closest('a')) openSheet(p, info);
    });
    return node;
  }

  /* ---------- رصيف الأيقونات: الجاهز أولاً ثم غير المكتمل ---------- */
  function dock() {
    var apps = state.projects.filter(function (p) { return p.type === 'app'; });
    apps.sort(function (a, b) { return (a.status === 'dev') - (b.status === 'dev'); });
    $('#dock').replaceChildren.apply($('#dock'), apps.map(function (p, i) {
      var b = el('button', { type: 'button', 'aria-haspopup': 'dialog', title: p.name, 'aria-label': p.name }, [icon(p, 64)]);
      b.style.setProperty('--i', i);
      b.style.setProperty('--c', p.tint || p.color);
      b.addEventListener('click', function () { openSheet(p, b); });
      return b;
    }));
    magnify($('#dock'));
  }

  /* ---------- الحركة ---------- */
  var calm = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  // الأيقونات تكبر حول الإصبع أو المؤشر مثل رصيف الماك
  function magnify(root) {
    var buttons = Array.prototype.slice.call(root.children);
    function reset() { buttons.forEach(function (b) { b.style.scale = ''; }); }
    root.addEventListener('pointermove', function (e) {
      if (calm.matches) return;
      var box = root.getBoundingClientRect();
      var scales = buttons.map(function (b) {
        var dx = e.clientX - (box.left + root.clientLeft + b.offsetLeft + b.offsetWidth / 2);
        var dy = e.clientY - (box.top + root.clientTop + b.offsetTop + b.offsetHeight / 2);
        return 1 + 0.3 * Math.max(0, 1 - Math.hypot(dx, dy) / 130);
      });
      buttons.forEach(function (b, i) { b.style.scale = scales[i].toFixed(3); });
    });
    ['pointerleave', 'pointerup', 'pointercancel'].forEach(function (n) { root.addEventListener(n, reset); });
  }

  // البطاقة تصعد بنعومة عند وصولها للشاشة
  var observer = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add('in'); observer.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -5% 0px' }) : null;

  function moveThumb() {
    var on = document.querySelector('.chip.is-active');
    $('#thumb').style.width = on.offsetWidth + 'px';
    $('#thumb').style.transform = 'translateX(' + on.offsetLeft + 'px)';
  }

  function greet() {
    var hour = new Date().getHours();
    $('#greet').textContent = hour >= 4 && hour < 12 ? 'صباح الخير' : hour >= 17 || hour < 4 ? 'مساء الخير' : 'أهلاً';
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

  // عند الكتابة في البحث تظهر النتائج فوراً بلا حركة
  function render(still) {
    if (observer) observer.disconnect();
    var q = norm(state.query.trim());
    var shown = 0;
    ['app', 'org', 'web', 'dev'].forEach(function (key) {
      var grid = $('#grid-' + key);
      var section = document.querySelector('[data-section="' + key + '"]');
      var items = state.projects.filter(function (p) {
        return group(p) === key && (!q || searchText(p).indexOf(q) !== -1);
      });
      var cards = items.map(card);
      cards.forEach(function (c, i) {
        c.style.setProperty('--i', i % 3);
        if (still || !observer) c.classList.add('still'); else observer.observe(c);
      });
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
    $('#sheet').style.setProperty('--c', p.tint || p.color);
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
    clearTimeout(closing);
    $('#sheet').classList.remove('is-closing');
    $('#backdrop').classList.remove('is-closing');
    $('#sheet').style.translate = '';
    $('#backdrop').hidden = false;
    $('#sheet').hidden = false;
    document.body.classList.add('no-scroll');
    $('#sheetClose').focus();
  }

  var closing = null;
  function closeSheet() {
    var sheet = $('#sheet');
    if (sheet.hidden || sheet.classList.contains('is-closing')) return;
    sheet.classList.add('is-closing');
    $('#backdrop').classList.add('is-closing');
    document.body.classList.remove('no-scroll');
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    closing = setTimeout(function () {
      sheet.hidden = true;
      $('#backdrop').hidden = true;
      sheet.style.translate = '';
    }, calm.matches ? 0 : 220);
  }

  // على الجوال: اسحب النافذة من رأسها للأسفل لتغلق
  function swipeToClose() {
    var sheet = $('#sheet'), head = document.querySelector('.sheet-head'), from = null, dy = 0;
    head.addEventListener('touchstart', function (e) { from = e.touches[0].clientY; dy = 0; }, { passive: true });
    head.addEventListener('touchmove', function (e) {
      if (from === null) return;
      dy = Math.max(0, e.touches[0].clientY - from);
      sheet.style.translate = '0 ' + dy + 'px';
    }, { passive: true });
    head.addEventListener('touchend', function () {
      from = null;
      if (dy > 90) closeSheet(); else sheet.style.translate = '';
    });
    head.addEventListener('touchcancel', function () { from = null; sheet.style.translate = ''; });
  }

  /* ---------- Theme ---------- */
  function currentTheme() {
    var t = document.documentElement.dataset.theme;
    if (t) return t;
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function toggleTheme() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    function apply() {
      document.documentElement.dataset.theme = next;
      syncThemeColor();
    }
    try { localStorage.setItem('theme', next); } catch (e) {}
    if (document.startViewTransition && !calm.matches) document.startViewTransition(apply); else apply();
  }
  function syncThemeColor() {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = currentTheme() === 'dark' ? '#161618' : '#f5f5f7';
  }

  /* ---------- Wire up ---------- */
  function bind() {
    $('#search').addEventListener('input', function (e) { state.query = e.target.value; render(true); });
    document.querySelectorAll('.chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.filter = chip.dataset.filter;
        document.querySelectorAll('.chip').forEach(function (c) { 
          c.classList.toggle('is-active', c === chip);
          c.setAttribute('aria-pressed', c === chip);
        });
        moveThumb();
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
    swipeToClose();
    greet();
    moveThumb();
    window.addEventListener('resize', moveThumb);
    if (document.fonts) document.fonts.ready.then(moveThumb);
    $('#year').textContent = new Date().getFullYear();
    syncThemeColor();
  }

  function init(data) {
    state.projects = data.projects || [];
    dock();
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
