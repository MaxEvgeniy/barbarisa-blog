/* Барбариса: оживляет девочку. SVG — инлайном или файлом; битых картинок не бывает. */
(() => {
  const slot = document.getElementById('barbarisa');
  if (!slot) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const CANDIDATES = [
    'Barbarisa-rive.svg',
    'barbarisa-rive.svg',
    'Barbarisa-Rive.svg',
    'barbarisa.svg',
    'assets/Barbarisa-rive.svg',
    'img/Barbarisa-rive.svg',
  ];

  /* Запасная девочка (чистая геометрия, та же палитра) — только если файла нет */
  const FALLBACK_GIRL = `
<svg viewBox="0 0 200 320" xmlns="http://www.w3.org/2000/svg">
  <g id="hair_back"><ellipse cx="100" cy="120" rx="70" ry="80" fill="#D2AE6D"/></g>
  <g id="hand_r"><path d="M150 150 q40 -30 34 -60 q-4 -18 -18 -10 q-10 6 -12 22 q-2 16 -14 30z" fill="#FFFBD6"/></g>
  <g id="torso">
    <path d="M60 190 q40 -18 80 0 l10 90 q-50 16 -100 0z" fill="#FFF212"/>
    <path id="heart" d="M100 230 c-14 -16 -34 -6 -30 10 c3 12 18 22 30 30 c12 -8 27 -18 30 -30 c4 -16 -16 -26 -30 -10z" fill="#EC268F"/>
  </g>
  <g id="head">
    <circle cx="100" cy="110" r="58" fill="#FFFBD6"/>
    <g id="eye_l"><ellipse cx="78" cy="105" rx="14" ry="16" fill="#FEFEFE"/><circle id="iris_l" cx="78" cy="105" r="8" fill="#00A859"/><circle id="pupil_l" cx="78" cy="105" r="3.5" fill="#373435"/></g>
    <g id="eye_r"><ellipse cx="122" cy="105" rx="14" ry="16" fill="#FEFEFE"/><circle id="iris_r" cx="122" cy="105" r="8" fill="#00A859"/><circle id="pupil_r" cx="122" cy="105" r="3.5" fill="#373435"/></g>
    <path d="M88 138 q12 10 24 0 q-4 14 -12 14 q-8 0 -12 -14z" fill="#373435"/>
    <path id="bangs" d="M42 96 q10 -50 58 -50 q48 0 58 50 q-20 -22 -58 -22 q-38 0 -58 22z" fill="#D2AE6D"/>
    <g id="bow">
      <path d="M140 52 q26 -18 34 2 q6 16 -14 20 q-14 3 -20 -8z" fill="#EC268F"/>
      <path d="M140 52 q-2 -22 14 -24 q16 -2 16 14 q0 12 -14 14z" fill="#EC268F"/>
      <circle cx="142" cy="54" r="7" fill="#F58634"/>
    </g>
  </g>
  <g id="shoes"><ellipse cx="80" cy="292" rx="18" ry="9" fill="#373435"/><ellipse cx="120" cy="292" rx="18" ry="9" fill="#373435"/></g>
</svg>`;

  function adopt(svg) {
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Барбариса машет рукой');
    svg.querySelectorAll('[id]').forEach(el => { el.id = el.id.trim(); });
    if (!reduced) { blink(svg); pupils(svg); }
  }

  const inline = slot.querySelector('svg');
  if (inline) {
    adopt(inline);
  } else {
    (async () => {
      for (const url of CANDIDATES) {
        try {
          const r = await fetch(url, { cache: 'no-cache' });
          if (!r.ok) continue;
          const txt = await r.text();
          if (!/<svg/i.test(txt)) continue;
          slot.innerHTML = txt
            .replace(/<\?xml[\s\S]*?\?>/, '')
            .replace(/<!--[\s\S]*?-->/g, '');
          const svg = slot.querySelector('svg');
          if (svg) { adopt(svg); return; }
        } catch (e) { /* пробуем следующий путь */ }
      }
      slot.innerHTML = FALLBACK_GIRL;
      const svg = slot.querySelector('svg');
      if (svg) adopt(svg);
      console.warn('[Барбариса] Barbarisa-rive.svg не найден. Положи файл рядом с index.html и закоммить его — тогда появится настоящая девочка. Пока показываю запасную.');
    })();
  }

  /* Моргание: группы глаз сплющиваются на 140 мс каждые 2.5–6 с */
  function blink(svg) {
    const eyes = ['#eye_l', '#eye_r'].map(s => svg.querySelector(s)).filter(Boolean);
    if (!eyes.length) return;
    eyes.forEach(e => {
      e.style.transformBox = 'fill-box';
      e.style.transformOrigin = 'center';
      e.style.transition = 'transform 90ms ease-in';
    });
    (function next() {
      setTimeout(() => {
        eyes.forEach(e => e.style.transform = 'scaleY(.06)');
        setTimeout(() => { eyes.forEach(e => e.style.transform = 'scaleY(1)'); next(); }, 140);
      }, 2500 + Math.random() * 3500);
    })();
  }

  /* Зрачки тянутся к курсору; смещение масштабируется от радиуса радужки */
  function pupils(svg) {
    const pairs = [['#iris_l', '#pupil_l'], ['#iris_r', '#pupil_r']]
      .map(([a, b]) => [svg.querySelector(a), svg.querySelector(b)])
      .filter(([a, b]) => a && b);
    if (!pairs.length) return;
    addEventListener('pointermove', ev => {
      const r = svg.getBoundingClientRect();
      if (!r.width) return;
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const dx = clamp((ev.clientX - (r.left + r.width / 2)) / innerWidth * 2.4, -1, 1);
      const dy = clamp((ev.clientY - (r.top + r.height * 0.3)) / innerHeight * 2.4, -1, 1);
      pairs.forEach(([iris, pupil]) => {
        const rad = parseFloat(iris.getAttribute('r')) || 10;
        const mx = dx * rad * 0.32, my = dy * rad * 0.26;
        iris.setAttribute('transform', `translate(${mx} ${my})`);
        pupil.setAttribute('transform', `translate(${mx} ${my})`);
      });
    }, { passive: true });
  }

  /* Виджет «Конфета дня» */
  const facts = [
    'Барбарис растёт на колючих кустах, а конфеты — на добрых страницах!',
    'Если долго смотреть на леденец, он начинает смотреть на тебя. Проверено!',
    'Мармеладные коты мурчат на вкус «апельсин».',
    'В моём городе дождь сладкий. Зонтики липнут, но все счастливы.',
    'Бант набекрень — это не мода, это направление ветра.',
    'Лучший друг — тот, кто делит с тобой последний леденец. Пополам. Честно.'
  ];
  const factEl = document.getElementById('candy-fact');
  const btn = document.getElementById('candy-more');
  if (factEl && btn) {
    let i = 0;
    btn.addEventListener('click', () => {
      i = (i + 1) % facts.length;
      factEl.textContent = facts[i];
    });
  }
})();