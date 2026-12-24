/* Barbarisa engine: папки = категории; html + картинки-файлы; лента по 5; читалка; лайтбокс. */
(() => {
  const REPO = 'MaxEvgeniy/barbarisa-blog';
  const FOLDERS = { comics: 'comics', stories: 'stories', gallery: 'gallery', about: 'about' };
  const PAGE_SIZE = 5, CACHE_KEY = 'barbarisa.items.v3', CACHE_TTL = 300000;
  const IMG = /\.(png|jpe?g|webp|gif|svg)$/i, HTML = /\.html?$/i;
  const $ = s => document.querySelector(s);
  const feedEl = $('#feed'), readerEl = $('#reader'), pagerEl = $('.pager'), titleEl = $('#feed-title'),
    infoEl = $('#pageinfo'), prevBtn = $('#prev'), nextBtn = $('#next'), searchEl = $('#search'),
    refreshBtn = $('#refresh'), progressEl = $('#progress'), noticeEl = $('#notice');
  const CATS = { all: 'Все истории', comics: 'Комиксы', stories: 'Истории', gallery: 'Галерея', about: 'Обо мне' };
  let items = [], state = { cat: 'all', page: 1, query: '', story: null }, nt;

  const SEED = [
    { slug: 'komiks-konfeta-dnya', title: 'Комикс: Конфета дня', date: '2026-12-01', category: 'comics', tags: ['комикс'], excerpt: 'Три панели о том, как выбрать одну конфету.', thumb: null, body: '<div class="panel"><span class="who">Барбариса</span><div class="bubble">Сегодня я съем ровно одну конфету. Одну!</div></div><div class="panel"><span class="who">Город</span><div class="bubble">*предлагает 4 812 конфет*</div></div><div class="panel"><span class="who">Барбариса</span><div class="bubble">Ладно. Одну. Но большую.</div></div>' },
    { slug: 'marmeladny-kot', title: 'Как я приручила мармеладного кота', date: '2026-12-18', category: 'stories', tags: ['кот'], excerpt: 'Он был липкий, недоверчивый и пах апельсином.', thumb: null, body: '<p>Он был липкий, недоверчивый и пах апельсином. Теперь он мурчит у меня на коленях.</p>' },
    { slug: 'privet', title: 'Привет! Я — Барбариса!', date: '2026-12-22', category: 'about', tags: ['знакомство'], excerpt: 'Добро пожаловать в мой сладкий мир!', thumb: null, body: '<p>Добро пожаловать в мой сладкий мир! Конфеты за окном живут своей жизнью.</p>' }
  ];

  const notify = m => { if (!noticeEl) return; noticeEl.textContent = m; noticeEl.classList.add('show'); clearTimeout(nt); nt = setTimeout(() => noticeEl.classList.remove('show'), 3500); };
  const save = l => { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), items: l })); } catch (e) {} };
  const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { return null; } };
  const prettify = s => { const t = s.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/[-_]+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };

  /* относительные src/href внутри файла -> от корня сайта */
  function resolveBody(html, folder) {
    return html.replace(/(\s(?:src|href)\s*=\s*["'])([^"']+)(["'])/gi, (m, a, url, b) => {
      if (/^(https?:|\/\/|#|data:|mailto:|\/)/i.test(url)) return m;
      return a + folder + '/' + url.replace(/^\.\//, '') + b;
    });
  }
  function parseMetaBlock(block) {
    const meta = {};
    block.split('\n').forEach(l => { const i = l.indexOf(':'); if (i > 0) meta[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); });
    return meta;
  }
  function parseHtml(text, slug, folder) {
    const m = text.match(/^\s*(?:\uFEFF)?<!--\s*story([\s\S]*?)-->/i);
    const meta = m ? parseMetaBlock(m[1]) : {};
    const body = resolveBody((m ? text.slice(m.index + m[0].length) : text).trim(), folder);
    let excerpt = meta.excerpt || '';
    if (!excerpt) { const p = body.match(/<p[^>]*>([\s\S]*?)<\/p>/i); excerpt = p ? p[1].replace(/<[^>]+>/g, '').trim() : ''; }
    return { slug, category: folder, title: meta.title || prettify(slug), date: meta.date || (slug.match(/^(\d{4}-\d{2}-\d{2})/) || [])[1] || '2026-01-01', tags: (meta.tags || '').split(',').map(t => t.trim()).filter(Boolean), excerpt, body, thumb: null };
  }
  async function imageItem(name, folder) {
    const slug = name.replace(IMG, '');
    const src = folder + '/' + name;
    let meta = {};
    try { const r = await fetch(folder + '/' + slug + '.txt', { cache: 'no-store' }); if (r.ok) meta = parseMetaBlock(await r.text()); } catch (e) {}
    const title = meta.title || prettify(slug);
    return {
      slug, category: folder, title,
      date: meta.date || (slug.match(/^(\d{4}-\d{2}-\d{2})/) || [])[1] || '2026-01-01',
      tags: (meta.tags || '').split(',').map(t => t.trim()).filter(Boolean),
      excerpt: meta.excerpt || '',
      thumb: src,
      body: `<figure class="art"><img src="${src}" alt="${title}" loading="lazy"><figcaption>${meta.caption || title}</figcaption></figure>` + (meta.note ? `<p>${meta.note}</p>` : '')
    };
  }

  async function listLocal(folder) {
    try {
      const r = await fetch(folder + '/', { cache: 'no-store' });
      if (!r.ok || !(r.headers.get('content-type') || '').includes('text/html')) return null;
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      const names = [...new Set([...doc.querySelectorAll('a[href]')]
        .map(a => decodeURIComponent((a.getAttribute('href') || '').split('/').pop()))
        .filter(n => n && (HTML.test(n) || IMG.test(n)) && !n.startsWith('_')))];
      return names.length ? names.map(n => ({ name: n, url: folder + '/' + n })) : null;
    } catch (e) { return null; }
  }
  async function listRemote(folder) {
    const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${folder}`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error(r.status);
    const list = await r.json();
    if (!Array.isArray(list)) throw new Error('listing');
    const files = list.filter(f => f.type === 'file' && (HTML.test(f.name) || IMG.test(f.name)) && !f.name.startsWith('_'));
    return files.map(f => ({ name: f.name, url: f.download_url }));
  }
  async function loadFolder(folder) {
    let entries = await listLocal(folder);
    if (!entries) { try { entries = await listRemote(folder); } catch (e) { entries = null; } }
    if (!entries) return [];
    return (await Promise.all(entries.map(async ({ name, url }) => {
      try {
        if (IMG.test(name)) return await imageItem(name, folder);
        return parseHtml(await (await fetch(url, { cache: 'no-store' })).text(), name.replace(HTML, ''), folder);
      } catch (e) { return null; }
    }))).filter(Boolean);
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

  const fmt = d => new Date(d + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  const sorted = () => items.slice().sort((a, b) => b.date.localeCompare(a.date));
  function filtered() {
    let l = sorted();
    if (state.cat !== 'all') l = l.filter(i => i.category === state.cat);
    if (state.query) { const q = state.query.toLowerCase(); l = l.filter(i => (i.title + ' ' + i.excerpt + ' ' + i.tags.join(' ')).toLowerCase().includes(q)); }
    return l;
  }
  function readHash() {
    const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    if (p[0] === 'story' && p[1]) return { story: p[1] };
    let cat = 'all', page = 1;
    if (p[0] === 'cat' && p[1]) cat = p[1];
    const pi = p.indexOf('page'); if (pi >= 0 && p[pi + 1]) page = Math.max(1, parseInt(p[pi + 1]) || 1);
    return { cat, page };
  }
  const hashFor = (c, p) => '#/cat/' + c + (p > 1 ? '/page/' + p : '');

  const card = (i, feat) => `<article class="post card cat-${i.category}">
    ${feat ? '<span class="badge">🍬 Свеженькое!</span>' : ''}
    <span class="badge-cat">${CATS[i.category] || i.category}</span>
    ${i.thumb ? `<a class="thumb" href="#/story/${i.slug}"><img src="${i.thumb}" alt="${i.title}" loading="lazy"></a>` : ''}
    <h2><a href="#/story/${i.slug}">${i.title}</a></h2>
    <p class="meta">${fmt(i.date)} · Барбариса</p>
    ${i.excerpt ? `<p>${i.excerpt}</p>` : ''}
    ${i.tags.length ? `<p class="tags">${i.tags.map(t => `<span>#${t}</span>`).join('')}</p>` : ''}
    <a class="more" href="#/story/${i.slug}">${i.category === 'comics' ? 'Читать комикс →' : i.category === 'gallery' ? 'Смотреть →' : 'Читать дальше →'}</a>
  </article>`;

  function render() {
    document.querySelectorAll('.menu a[data-cat]').forEach(a => {
      const c = a.dataset.cat;
      a.classList.toggle('active', !state.story && c === state.cat);
      const b = a.querySelector('.count');
      if (b) b.textContent = c === 'all' ? items.length : items.filter(i => i.category === c).length;
    });
    if (state.story) return renderReader();
    readerEl.hidden = true; feedEl.hidden = false; pagerEl.hidden = false;
    const l = filtered(), pages = Math.max(1, Math.ceil(l.length / PAGE_SIZE));
    state.page = Math.min(state.page, pages);
    const slice = l.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    titleEl.textContent = CATS[state.cat] || 'Истории';
    feedEl.classList.toggle('grid', state.cat === 'gallery');
    feedEl.innerHTML = slice.length ? slice.map((i, k) => card(i, state.cat === 'all' && state.page === 1 && k === 0)).join('')
      : '<p class="coming">Пока пусто. Положи .html или картинку в папку «' + (FOLDERS[state.cat] || state.cat) + '» 🍭</p>';
    infoEl.textContent = `Страница ${state.page} из ${pages} · ${l.length} шт.`;
    prevBtn.disabled = state.page <= 1; nextBtn.disabled = state.page >= pages;
    progressEl.style.width = '0%';
  }
  function renderReader() {
    const l = filtered();
    const idx = l.findIndex(i => i.slug === state.story);
    const i = idx >= 0 ? l[idx] : sorted().find(x => x.slug === state.story);
    if (!i) { state.story = null; return render(); }
    feedEl.hidden = true; pagerEl.hidden = true; readerEl.hidden = false;
    titleEl.textContent = CATS[i.category] || 'Запись';
    const prev = l[idx - 1], next = l[idx + 1];
    readerEl.innerHTML = `
      <a class="back" href="${hashFor(i.category, 1)}">← Все ${CATS[i.category] || ''}</a>
      <article class="post reader cat-${i.category}">
        <span class="badge-cat">${CATS[i.category] || i.category}</span>
        <h1>${i.title}</h1>
        <p class="meta">${fmt(i.date)} · Барбариса</p>
        <div class="reader-body">${i.body}</div>
        ${i.tags.length ? `<p class="tags">${i.tags.map(t => `<span>#${t}</span>`).join('')}</p>` : ''}
      </article>
      <nav class="reader-nav">
        ${prev ? `<a class="more" href="#/story/${prev.slug}">← ${prev.title}</a>` : '<span></span>'}
        ${next ? `<a class="more" href="#/story/${next.slug}">${next.title} →</a>` : '<span></span>'}
      </nav>`;
    window.scrollTo({ top: 0 }); updateProgress();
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
    render();
    if (!r.story) window.scrollTo({ top: 0 });
  }

  /* лайтбокс для картинок в читалке */
  const lb = document.createElement('div');
  lb.className = 'lightbox'; lb.hidden = true;
  lb.innerHTML = '<button class="lb-close" type="button" aria-label="Закрыть">×</button><figure><img alt=""><figcaption></figcaption></figure>';
  document.body.appendChild(lb);
  const lbImg = lb.querySelector('img'), lbCap = lb.querySelector('figcaption');
  const openLb = (src, cap) => { lbImg.src = src; lbImg.alt = cap || ''; lbCap.textContent = cap || ''; lb.hidden = false; document.body.style.overflow = 'hidden'; };
  const closeLb = () => { lb.hidden = true; document.body.style.overflow = ''; };
  lb.addEventListener('click', e => { if (e.target === lb || e.target.classList.contains('lb-close')) closeLb(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !lb.hidden) closeLb(); });
  readerEl.addEventListener('click', e => {
    const img = e.target.closest('.panel-img, .art img');
    if (img) openLb(img.src, img.alt || (img.closest('figure')?.querySelector('figcaption')?.textContent || ''));
  });

  prevBtn.addEventListener('click', () => { location.hash = hashFor(state.cat, state.page - 1); });
  nextBtn.addEventListener('click', () => { location.hash = hashFor(state.cat, state.page + 1); });
  searchEl.addEventListener('input', () => { state.query = searchEl.value.trim(); state.page = 1; state.story = null; render(); });
  refreshBtn.addEventListener('click', async () => { refreshBtn.disabled = true; items = await discover(true); refreshBtn.disabled = false; render(); notify('Лента обновлена.'); });
  addEventListener('hashchange', applyRoute);
  addEventListener('scroll', updateProgress, { passive: true });
  (async () => { items = await discover(false); applyRoute(); })();
})();