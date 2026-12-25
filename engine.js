/* engine.js — Barbarisa engine v12
   Категории = папки (comics/ stories/ gallery/ about/).
   Форматы .html / .svg / .jpg / .png / .webp / .gif / .riv распознаются автоматически.
   .riv играет в изолированном кадре rive-player.html (рантайм только с CDN).
   Приоритет state machine над animation. Артборд задаётся явно в .txt рядом с .riv
   или выбирается из списка над картинкой. Просматриваемый элемент — сверху,
   список категории — под ним.
*/
(() => {
  const REPO = 'MaxEvgeniy/barbarisa-blog';
  const FOLDERS = { comics: 'comics', stories: 'stories', gallery: 'gallery', about: 'about' };
  const PAGE_SIZE = 5, CACHE_KEY = 'barbarisa.items.v12', CACHE_TTL = 60000, ART_KEY = 'barbarisa.art.';
  const HTML = /\.html?$/i, RIV = /\.riv$/i, ASSET = /\.(png|jpe?g|webp|gif|svg|riv)$/i;
  const $ = s => document.querySelector(s);
  const feedEl = $('#feed'), readerEl = $('#reader'), titleEl = $('#feed-title'),
    infoEl = $('#pageinfo'), prevBtn = $('#prev'), nextBtn = $('#next'), searchEl = $('#search'),
    refreshBtn = $('#refresh'), progressEl = $('#progress'), noticeEl = $('#notice');
  const CATS = { all: 'Все истории', comics: 'Комиксы', stories: 'Истории', gallery: 'Галерея', about: 'Обо мне' };
  const enc = p => encodeURI(p);
  const slugHref = s => '#/story/' + encodeURIComponent(s);
  let items = [], state = { cat: 'all', page: 1, query: '', story: null }, nt;
  let frames = [], lbFrame = null, seq = 0, io = null;
  const pending = new Map(), diag = new WeakMap(), artMeta = new Map();

  const SEED = [
    { slug: 'komiks-konfeta-dnya', title: 'Комикс: Конфета дня', date: '2026-12-01', category: 'comics', kind: 'html', tags: ['комикс'], excerpt: 'Три панели о том, как выбрать одну конфету.', thumb: null, rel: null, src: null, body: '<div class="panel"><span class="who">Барбариса</span><div class="bubble">Сегодня я съем ровно одну конфету. Одну!</div></div><div class="panel"><span class="who">Город</span><div class="bubble">*предлагает 4 812 конфет*</div></div><div class="panel"><span class="who">Барбариса</span><div class="bubble">Ладно. Одну. Но большую.</div></div>' },
    { slug: 'marmeladny-kot', title: 'Как я приручила мармеладного кота', date: '2026-12-18', category: 'stories', kind: 'html', tags: ['кот'], excerpt: 'Он был липкий, недоверчивый и пах апельсином.', thumb: null, rel: null, src: null, body: '<p>Он был липкий, недоверчивый и пах апельсином. Теперь он мурчит у меня на коленях.</p>' },
    { slug: 'privet', title: 'Привет! Я — Барбариса!', date: '2026-12-22', category: 'about', kind: 'html', tags: ['знакомство'], excerpt: 'Добро пожаловать в мой сладкий мир!', thumb: null, rel: null, src: null, body: '<p>Добро пожаловать в мой сладкий мир! Конфеты за окном живут своей жизнью.</p>' }
  ];

  const notify = m => { if (!noticeEl) return; noticeEl.textContent = m; noticeEl.classList.add('show'); clearTimeout(nt); nt = setTimeout(() => noticeEl.classList.remove('show'), 3500); };
  const save = l => { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), items: l })); } catch (e) {} };
  const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { return null; } };
  const getArt = s => { try { return localStorage.getItem(ART_KEY + s) || ''; } catch (e) { return ''; } };
  const setArt = (s, v) => { try { localStorage.setItem(ART_KEY + s, v); } catch (e) {} };
  const prettify = s => { const t = s.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/[-_]+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clean = t => t
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<!--\s*Code injected by live-server\s*-->/gi, '')
    .replace(/\/\/\s*<!\[CDATA\[[\s\S]*?\/\/\s*\]\]>/g, '');

  function resolveBody(html, folder) {
    return html.replace(/(\s(?:src|href)\s*=\s*["'])([^"']+)(["'])/gi, (m, a, url, b) => {
      if (/^(https?:|\/\/|#|data:|mailto:|\/)/i.test(url)) return m;
      const c = url.replace(/^\.\//, '');
      return a + enc(folder + '/' + c) + b + ` data-rel="${c}" data-folder="${folder}"`;
    });
  }
  function refsOf(text, folder) {
    const set = new Set(); const re = /(?:src|href)\s*=\s*["']([^"']+)["']/gi; let m;
    while ((m = re.exec(text))) {
      let u = m[1];
      if (/^(https?:|\/\/|#|data:|mailto:)/i.test(u)) continue;
      u = u.replace(/^\.\//, '').replace(/^\//, '');
      if (u.startsWith(folder + '/')) u = u.slice(folder.length + 1);
      set.add(decodeURI(u));
    }
    return set;
  }
  function parseMetaBlock(b) { const o = {}; b.split('\n').forEach(l => { const i = l.indexOf(':'); if (i > 0) o[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); }); return o; }
  function parseHtml(text, slug, folder) {
    const src = clean(text);
    const m = src.match(/<!--\s*story([\s\S]*?)-->/i);
    const meta = m ? parseMetaBlock(m[1]) : {};
    const body = resolveBody((m ? src.slice(m.index + m[0].length) : src).replace(/<!--[\s\S]*?-->/g, '').trim(), folder);
    let excerpt = meta.excerpt || '';
    if (!excerpt) { const p = body.match(/<p[^>]*>([\s\S]*?)<\/p>/i); excerpt = p ? p[1].replace(/<[^>]+>/g, '').trim() : ''; }
    return {
      item: { slug, category: folder, kind: 'html', title: meta.title || prettify(slug), date: meta.date || (slug.match(/^(\d{4}-\d{2}-\d{2})/) || [])[1] || '2026-01-01', tags: (meta.tags || '').split(',').map(t => t.trim()).filter(Boolean), excerpt, body, thumb: null, rel: null, src: null },
      refs: refsOf(src, folder)
    };
  }
  const rivAttrs = o => {
    const art = getArt(o.src) || o.artboard || '';
    return `data-riv="${o.src}"` + (art ? ` data-artboard="${esc(art)}"` : '') +
      (o.sm ? ` data-sm="${esc(o.sm)}"` : (o.animation ? ` data-animation="${esc(o.animation)}"` : ''));
  };
  async function assetItem(name, folder, rel, allNames) {
    const isRiv = RIV.test(name);
    const slug = name.replace(ASSET, '');
    const src = enc(folder + '/' + rel);
    let meta = {};
    const sideRel = rel.replace(ASSET, '') + '.txt';
    if (allNames.has(sideRel)) {
      try { const r = await fetch(enc(folder + '/' + sideRel), { cache: 'no-store' }); if (r.ok) meta = parseMetaBlock(clean(await r.text())); } catch (e) {}
    }
    const title = meta.title || prettify(slug);
    const date = meta.date || (slug.match(/^(\d{4}-\d{2}-\d{2})/) || [])[1] || '2026-01-01';
    const tags = (meta.tags || '').split(',').map(t => t.trim()).filter(Boolean);
    const base = { slug, category: folder, title, date, tags, excerpt: meta.excerpt || '', rel, src,
      artboard: meta.artboard || '', sm: meta.sm || meta.statemachine || '', animation: meta.animation || '' };
    if (isRiv) return Object.assign(base, { kind: 'riv', thumb: 'riv', body: `<figure class="art riv-art"><div class="rive-mount" ${rivAttrs(base)}></div><figcaption>${esc(meta.caption || title)}</figcaption></figure>` + (meta.note ? `<p>${esc(meta.note)}</p>` : '') });
    return Object.assign(base, { kind: 'img', thumb: src, body: `<figure class="art"><img src="${src}" data-rel="${rel}" data-folder="${folder}" alt="${esc(title)}" loading="lazy"><figcaption>${esc(meta.caption || title)}</figcaption></figure>` + (meta.note ? `<p>${esc(meta.note)}</p>` : '') });
  }

  async function listDir(folder, prefer) {
    if (prefer !== 'api') {
      try {
        const r = await fetch(enc(folder + '/'), { cache: 'no-store' });
        if (r.ok && (r.headers.get('content-type') || '').includes('text/html')) {
          const doc = new DOMParser().parseFromString(clean(await r.text()), 'text/html');
          const files = [], dirs = [];
          doc.querySelectorAll('a[href]').forEach(a => {
            const h = a.getAttribute('href') || '';
            if (!h || /^[?#]/.test(h) || h.startsWith('../') || /^(https?:)?\/\//i.test(h)) return;
            const base = decodeURIComponent(h.split('/').filter(Boolean).pop() || '');
            if (!base || base === '..' || base.startsWith('_')) return;
            if (h.endsWith('/') || !/\.[a-z0-9]+$/i.test(base)) dirs.push(base);
            else files.push({ name: base, url: enc(folder + '/' + base) });
          });
          if (files.length || dirs.length) return { files, dirs, src: 'local' };
        }
      } catch (e) {}
    }
    const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${folder}`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error(r.status);
    const list = await r.json();
    if (!Array.isArray(list)) throw new Error('listing');
    return {
      files: list.filter(f => f.type === 'file' && !f.name.startsWith('_')).map(f => ({ name: f.name, url: f.download_url })),
      dirs: list.filter(f => f.type === 'dir').map(f => f.name),
      src: 'api'
    };
  }
  async function loadFolder(folder) {
    let top = { files: [], dirs: [], src: 'none' };
    try { top = await listDir(folder); } catch (e) {}
    let sub = { files: [], dirs: [] };
    if (top.dirs.includes('img')) { try { sub = await listDir(folder + '/img', top.src); } catch (e) {} }
    const allNames = new Set([...top.files.map(f => f.name), ...sub.files.map(f => 'img/' + f.name)]);
    const refs = new Set(), htmlItems = [];
    for (const e of top.files.filter(x => HTML.test(x.name))) {
      try {
        const p = parseHtml(await (await fetch(e.url, { cache: 'no-store' })).text(), e.name.replace(HTML, ''), folder);
        p.refs.forEach(r => refs.add(r)); htmlItems.push(p.item);
      } catch (err) {}
    }
    const assets = top.files.filter(x => ASSET.test(x.name)).map(x => ({ name: x.name, rel: x.name }))
      .concat(sub.files.filter(x => ASSET.test(x.name)).map(x => ({ name: x.name, rel: 'img/' + x.name })));
    const assetItems = [];
    for (const a of assets) {
      if (refs.has(a.rel)) continue;
      try { assetItems.push(await assetItem(a.name, folder, a.rel, allNames)); } catch (err) {}
    }
    return htmlItems.concat(assetItems);
  }
  async function discover(force) {
    if (!force) { const c = readCache(); if (c && Date.now() - c.ts < CACHE_TTL && c.items && c.items.length) return c.items; }
    let all = [];
    for (const f of Object.values(FOLDERS)) all = all.concat(await loadFolder(f));
    if (all.length) { save(all); return all; }
    const c = readCache();
    if (c && c.items && c.items.length) { notify('Сеть недоступна — показываю сохранённую ленту.'); return c.items; }
    notify('Офлайн-режим: встроенные записи. Добавь файлы в папки категорий и запушь.');
    return SEED;
  }

  const PEPPERMINT = `<svg class="peppermint" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="50" cy="50" r="42" fill="#F25075"/>
    <g fill="#FFFDF4"><path id="bl" d="M50 50 C50 22 62 9 79 13 C67 27 62 39 50 50 Z"/>
    <use href="#bl" transform="rotate(60 50 50)"/><use href="#bl" transform="rotate(120 50 50)"/>
    <use href="#bl" transform="rotate(180 50 50)"/><use href="#bl" transform="rotate(240 50 50)"/>
    <use href="#bl" transform="rotate(300 50 50)"/></g>
    <circle cx="50" cy="50" r="42" fill="none" stroke="#FFFDF4" stroke-width="4"/></svg>`;
  const REASON = {
    nosrc: 'не передан путь к файлу', 'too-small': 'файл слишком короткий',
    'not-rive': 'в файле нет сигнатуры RIVE', runtime: 'рантайм Rive не загрузился',
    load: 'рантайм не смог прочитать файл', timeout: 'рантайм не ответил',
    blank: 'артборд пуст — выбери другой артборд выше', fetch: 'файл не скачался'
  };
  const reasonText = c => !c ? 'анимация недоступна' : /^http-/.test(c) ? 'файл не найден на сервере (' + c.slice(5) + ')' : (REASON[c] || 'ошибка: ' + c);
  function poster(mount) {
    const src = mount.dataset.riv || '', d = diag.get(mount) || {}, i = d.info || {};
    const rows = [['Причина', reasonText(d.code)], ['Рантайм', i.runtime || '—'],
      ['Размер', i.bytes ? i.bytes.toLocaleString('ru-RU') + ' байт' : '—'],
      ['Сигнатура', i.magic || '—'], ['Версия формата', i.version || '—'],
      ['Артборды', (i.artboards || []).map(a => a.name).join(' · ') || '—'],
      ['Попытки', (d.tries || []).join(' → ') || '—']];
    mount.innerHTML = `<div class="rive-poster">${PEPPERMINT}
      <span class="rp-note">${esc(reasonText(d.code))}</span>
      <details class="rp-details"><summary>почему?</summary>
        <dl>${rows.map(r => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl>
        ${d.detail ? `<p class="rp-detail">${esc(d.detail)}</p>` : ''}</details>
      <span class="rp-links"><a class="rp-link" href="${inspectorHref(mount)}" target="_blank" rel="noopener">открыть инспектор</a>
      <a class="rp-link" href="${src}" download>скачать .riv</a></span></div>`;
  }
  const inspectorHref = m => 'rive-player.html?rt=cv&src=' + encodeURIComponent(m.dataset.riv) +
    (m.dataset.artboard ? '&artboard=' + encodeURIComponent(m.dataset.artboard) : '');
  function dropFrame(rec) {
    if (!rec) return;
    try { if (io) io.unobserve(rec.mount); } catch (e) {}
    try { rec.f.remove(); } catch (e) {}
    pending.delete(rec.id);
  }
  function killFrames() { frames.forEach(dropFrame); frames = []; }
function tryFrame(mount, order, i, isLb) {
  if (i >= order.length) { poster(mount); return; }
  const prev = diag.get(mount) || { tries: [] };
  prev.tries = (prev.tries || []).concat(order[i]);
  diag.set(mount, prev);
  mount.innerHTML = '';
  const id = 'f' + (++seq);
  const f = document.createElement('iframe');
  f.className = 'rive-frame';
  f.title = 'Rive-анимация';
  f.setAttribute('scrolling', 'no');
  
  // Кодируем параметры правильно
  const params = new URLSearchParams();
  params.set('id', id);
  params.set('rt', order[i]);
  params.set('src', mount.dataset.riv);
  if (mount.dataset.artboard) params.set('artboard', mount.dataset.artboard);
  if (mount.dataset.sm) params.set('sm', mount.dataset.sm);
  else if (mount.dataset.animation) params.set('animation', mount.dataset.animation);
  
  f.src = 'rive-player.html?' + params.toString();
  mount.appendChild(f);
  
  const rec = { mount, f, id, isLb: !!isLb };
  rec.onReady = () => { if (isLb) lbFrame = rec; else { frames.push(rec); if (io) io.observe(mount); } };
  rec.onError = (code, detail, info) => {
    diag.set(mount, { code, detail, info, tries: (diag.get(mount) || {}).tries || [] });
    dropFrame(rec);
    tryFrame(mount, order, i + 1, isLb);
  };
  pending.set(id, rec);
  setTimeout(() => { if (pending.has(id)) { pending.delete(id); rec.onError('timeout', '', {}); } }, 25000);
}
  function mountRive(root) {
    root.querySelectorAll('.rive-mount').forEach(m => {
      if (m.dataset.done) return;
      m.dataset.done = '1';
      tryFrame(m, ['cv'], 0, false);
    });
  }
  function remount(m) {
    const rec = frames.find(x => x.mount === m) || (lbFrame && lbFrame.mount === m ? lbFrame : null);
    if (rec) { dropFrame(rec); frames = frames.filter(x => x !== rec); if (lbFrame === rec) lbFrame = null; }
    delete m.dataset.done;
    diag.delete(m);
    tryFrame(m, ['gl', 'cv'], 0, m.classList.contains('lb-riv'));
  }

function barFor(mount) {
  // В лайтбоксе инспектор не нужен
  if (mount.classList.contains('lb-riv')) return null;
  const bar = document.createElement('div');
  bar.className = 'riv-bar'; bar.dataset.for = mount.dataset.riv;
  bar.innerHTML = `<span class="riv-bar-label">Артборд</span>
    <select class="riv-art-sel" disabled><option>определяется…</option></select>
    <a class="riv-open" href="${inspectorHref(mount)}" target="_blank" rel="noopener">инспектор ↗</a>`;
  // Вставляем ВНУТРЬ mount (а не перед ним), чтобы не сдвигать анимацию
  mount.appendChild(bar);
  bar.querySelector('.riv-art-sel').addEventListener('change', e => {
    const src = bar.dataset.for, val = e.target.value;
    setArt(src, val);
    document.querySelectorAll('.rive-mount').forEach(m => {
      if (m.dataset.riv !== src) return;
      m.dataset.artboard = val; delete m.dataset.animation; delete m.dataset.sm;
      remount(m);
    });
    document.querySelectorAll('.riv-bar').forEach(b => {
      if (b.dataset.for !== src) return;
      const a = b.querySelector('.riv-open');
      a.href = 'rive-player.html?rt=gl&src=' + encodeURIComponent(src) + '&artboard=' + encodeURIComponent(val);
    });
    notify('Артборд «' + val + '» сохранён для этой работы.');
  });
  fillBar(bar);
  return bar;
}
  function fillBar(bar) {
    const src = bar.dataset.for, meta = artMeta.get(src), sel = bar.querySelector('.riv-art-sel');
    if (!meta || !meta.artboards || !meta.artboards.length) return;
    const cur = getArt(src) || meta.artboard || '';
    sel.innerHTML = meta.artboards.map(a => `<option value="${esc(a.name)}">${esc(a.name)}${a.animations.length || a.stateMachines.length ? ' ▶' : ''}</option>`).join('');
    sel.value = meta.artboards.some(a => a.name === cur) ? cur : (meta.artboards[0] || {}).name || '';
    sel.disabled = false;
  }
  const fillBars = src => document.querySelectorAll('.riv-bar').forEach(b => { if (!src || b.dataset.for === src) fillBar(b); });

  addEventListener('message', e => {
    const d = e.data || {};
    if (!d.__rive) return;
    const rec = pending.get(d.__rive);
    if (!rec) return;
    if (d.info && d.info.artboards && d.info.artboards.length) {
      artMeta.set(rec.mount.dataset.riv, d.info);
      fillBars(rec.mount.dataset.riv);
    }
    if (d.type === 'ready') { pending.delete(d.__rive); rec.onReady(); }
    else if (d.type === 'error') { pending.delete(d.__rive); rec.onError(d.code || 'load', d.detail || '', d.info || {}); }
  });
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(es => es.forEach(en => {
      const rec = frames.find(x => x.mount === en.target);
      if (!rec) return;
      try { rec.f.contentWindow.postMessage({ __rive: rec.id, cmd: en.isIntersecting ? 'play' : 'pause' }, '*'); } catch (e) {}
    }), { threshold: 0.05 });
  }

  function missing(img, label) {
    const d = document.createElement('div');
    d.className = 'img-missing';
    d.innerHTML = `<span class="im-emoji">🍬</span><span class="im-alt">${esc(img.alt || 'Картинка')}</span><span class="im-hint">файл не найден: ${esc(label)}</span>`;
    img.replaceWith(d);
  }
  function hydrate(root) {
    root.querySelectorAll('img').forEach(img => {
      const src = img.getAttribute('src') || '';
      if (RIV.test(src)) {
        const mount = document.createElement('div');
        mount.className = 'rive-mount panel-riv';
        mount.dataset.riv = src;
        const a = getArt(src); if (a) mount.dataset.artboard = a;
        img.replaceWith(mount);
        return;
      }
      const folder = img.dataset.folder || 'comics', rel = img.dataset.rel || '';
      const cands = rel ? [enc(rel), enc('./' + folder + '/' + rel), enc('/' + folder + '/' + rel)] : [];
      let i = -1;
      const fail = () => { i++; if (i < cands.length) img.src = cands[i]; else missing(img, rel || src); };
      img.addEventListener('error', fail);
      if (img.complete && img.naturalWidth === 0) fail();
    });
  }

  const fmt = d => new Date(d + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  const sorted = () => items.slice().sort((a, b) => b.date.localeCompare(a.date));
  function filtered() {
    let l = sorted();
    if (state.cat !== 'all') l = l.filter(i => i.category === state.cat);
    if (state.query) { const q = state.query.toLowerCase(); l = l.filter(i => (i.title + ' ' + i.excerpt + ' ' + i.tags.join(' ')).toLowerCase().includes(q)); }
    return l;
  }
  function readHash() {
    const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } });
    if (p[0] === 'story' && p[1]) return { story: p[1] };
    let cat = 'all', page = 1;
    if (p[0] === 'cat' && p[1]) cat = p[1];
    const pi = p.indexOf('page'); if (pi >= 0 && p[pi + 1]) page = Math.max(1, parseInt(p[pi + 1]) || 1);
    return { cat, page };
  }
  const hashFor = (c, p) => '#/cat/' + c + (p > 1 ? '/page/' + p : '');

  const thumbOf = i => i.kind === 'riv'
    ? `<a class="thumb thumb-riv" href="${slugHref(i.slug)}"><div class="rive-mount" ${rivAttrs(i)}></div></a>`
    : i.thumb ? `<a class="thumb" href="${slugHref(i.slug)}"><img src="${i.thumb}" data-rel="${i.rel || ''}" data-folder="${i.category}" alt="${esc(i.title)}" loading="lazy"></a>` : '';
  const card = (i, feat) => `<article class="post card cat-${i.category}">
    ${feat ? '<span class="badge">🍬 Свеженькое!</span>' : ''}
    <span class="badge-cat">${CATS[i.category] || i.category}</span>
    ${thumbOf(i)}
    <h2><a href="${slugHref(i.slug)}">${esc(i.title)}</a></h2>
    <p class="meta">${fmt(i.date)} · Барбариса</p>
    ${i.excerpt ? `<p>${esc(i.excerpt)}</p>` : ''}
    ${i.tags.length ? `<p class="tags">${i.tags.map(t => `<span>#${esc(t)}</span>`).join('')}</p>` : ''}
    <a class="more" href="${slugHref(i.slug)}">${i.category === 'comics' ? 'Читать комикс →' : i.category === 'gallery' ? 'Смотреть →' : 'Читать дальше →'}</a>
  </article>`;

  function render() {
    killFrames();
    document.querySelectorAll('.menu a[data-cat]').forEach(a => {
      const c = a.dataset.cat;
      a.classList.toggle('active', c === state.cat);
      const b = a.querySelector('.count');
      if (b) b.textContent = c === 'all' ? items.length : items.filter(i => i.category === c).length;
    });
    const l = filtered(), pages = Math.max(1, Math.ceil(l.length / PAGE_SIZE));
    state.page = Math.min(state.page, pages);
    const slice = l.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    titleEl.textContent = CATS[state.cat] || 'Истории';
    feedEl.classList.toggle('grid', state.cat === 'gallery');
    feedEl.innerHTML = slice.length ? slice.map((i, k) => card(i, state.cat === 'all' && state.page === 1 && k === 0)).join('')
      : '<p class="coming">Пока пусто. Положи .html, картинку или .riv в папку «' + (FOLDERS[state.cat] || state.cat) + '» 🍭</p>';
    infoEl.textContent = `Страница ${state.page} из ${pages} · ${l.length} шт.`;
    prevBtn.disabled = state.page <= 1; nextBtn.disabled = state.page >= pages;
    hydrate(feedEl); mountRive(feedEl);
    if (state.story) renderReader(l); else { readerEl.hidden = true; readerEl.innerHTML = ''; }
    progressEl.style.width = '0%';
  }
  function renderReader(l) {
    const idx = l.findIndex(i => i.slug === state.story);
    const i = idx >= 0 ? l[idx] : sorted().find(x => x.slug === state.story);
    if (!i) { state.story = null; readerEl.hidden = true; readerEl.innerHTML = ''; return; }
    readerEl.hidden = false;
    const prev = l[idx - 1], next = l[idx + 1];
    readerEl.innerHTML = `
      <a class="back" href="${hashFor(i.category, 1)}">← Все ${CATS[i.category] || ''}</a>
      <article class="post reader cat-${i.category}">
        <span class="badge-cat">${CATS[i.category] || i.category}</span>
        <h1>${esc(i.title)}</h1>
        <p class="meta">${fmt(i.date)} · Барбариса</p>
        <div class="reader-body">${i.body}</div>
        ${i.tags.length ? `<p class="tags">${i.tags.map(t => `<span>#${esc(t)}</span>`).join('')}</p>` : ''}
      </article>
      <nav class="reader-nav">
        ${prev ? `<a class="more" href="${slugHref(prev.slug)}">← ${esc(prev.title)}</a>` : '<span></span>'}
        ${next ? `<a class="more" href="${slugHref(next.slug)}">${esc(next.title)} →</a>` : '<span></span>'}
      </nav>`;
    hydrate(readerEl);
    readerEl.querySelectorAll('.rive-mount').forEach(barFor);
    mountRive(readerEl);
    updateProgress();
  }
  function updateProgress() {
    if (readerEl.hidden) { progressEl.style.width = '0%'; return; }
    const max = document.documentElement.scrollHeight - innerHeight;
    progressEl.style.width = (max > 0 ? (scrollY / max) * 100 : 0) + '%';
  }
  function applyRoute() {
    const r = readHash();
    state.story = r.story || null;
    if (!r.story) { state.cat = CATS[r.cat] ? r.cat : 'all'; state.page = r.page || 1; }
    else { const it = items.find(x => x.slug === r.story); if (it) state.cat = it.category; }
    render();
    window.scrollTo({ top: 0 });
  }

  const lb = document.createElement('div');
  lb.className = 'lightbox'; lb.hidden = true;
  lb.innerHTML = '<button class="lb-close" type="button" aria-label="Закрыть">×</button><figure><div class="lb-body"></div><figcaption></figcaption></figure>';
  document.body.appendChild(lb);
  const lbBody = lb.querySelector('.lb-body'), lbCap = lb.querySelector('figcaption');
  function closeLb() { if (lbFrame) { dropFrame(lbFrame); lbFrame = null; } lb.hidden = true; document.body.style.overflow = ''; }
  function openLb(mount, cap) {
    if (lbFrame) { dropFrame(lbFrame); lbFrame = null; }
    lbCap.textContent = cap || '';
    lbBody.innerHTML = '';
    lb.hidden = false; document.body.style.overflow = 'hidden';
    const m = document.createElement('div');
    m.className = 'rive-mount lb-riv';
    m.dataset.riv = mount.dataset.riv;
    ['artboard', 'animation', 'sm'].forEach(k => { if (mount.dataset[k]) m.dataset[k] = mount.dataset[k]; });
    lbBody.appendChild(m);
    barFor(m);
    tryFrame(m, ['cv'], 0, true);
  }
  function openImg(src, cap) {
    if (lbFrame) { dropFrame(lbFrame); lbFrame = null; }
    lbCap.textContent = cap || '';
    lbBody.innerHTML = `<img src="${src}" alt="${esc(cap || '')}">`;
    lb.hidden = false; document.body.style.overflow = 'hidden';
  }
  lb.addEventListener('click', e => { if (e.target === lb || e.target.classList.contains('lb-close')) closeLb(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !lb.hidden) closeLb(); });
  const guard = e => e.target.closest('.rp-link, .rp-details, summary, .riv-bar');
  readerEl.addEventListener('click', e => {
    if (guard(e)) return;
    const mount = e.target.closest('.rive-mount');
    if (mount) { openLb(mount, mount.closest('figure')?.querySelector('figcaption')?.textContent || ''); return; }
    const img = e.target.closest('.panel-img, .art img');
    if (img) openImg(img.src, img.alt || (img.closest('figure')?.querySelector('figcaption')?.textContent || ''));
  });
  feedEl.addEventListener('click', e => {
    if (guard(e)) return;
    const mount = e.target.closest('.thumb-riv .rive-mount');
    if (mount) { e.preventDefault(); openLb(mount, ''); }
  });

  prevBtn.addEventListener('click', () => { location.hash = hashFor(state.cat, state.page - 1); });
  nextBtn.addEventListener('click', () => { location.hash = hashFor(state.cat, state.page + 1); });
  searchEl.addEventListener('input', () => { state.query = searchEl.value.trim(); state.page = 1; state.story = null; render(); });
  refreshBtn.addEventListener('click', async () => { refreshBtn.disabled = true; items = await discover(true); refreshBtn.disabled = false; render(); notify('Лента обновлена.'); });
  addEventListener('hashchange', applyRoute);
  addEventListener('scroll', updateProgress, { passive: true });
  (async () => { items = await discover(false); applyRoute(); })();
})();