/* Барбариса: оживляем SVG без Rive, пока риг не готов */
(() => {
  const slot = document.getElementById('barbarisa');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  fetch('Barbarisa-rive.svg')
    .then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then(txt => {
      slot.innerHTML = txt
        .replace(/<\?xml[\s\S]*?\?>/, '')
        .replace(/<!--[\s\S]*?-->/g, '');
      const svg = slot.querySelector('svg');
      if (!svg) return;
      svg.removeAttribute('width');            // размер задаёт CSS
      svg.removeAttribute('height');
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', 'Барбариса машет рукой');
      svg.querySelectorAll('[id]').forEach(el => { el.id = el.id.trim(); });
      if (!reduced) { blink(svg); pupils(svg); }
    })
    .catch(() => {
      slot.innerHTML = '<img src="Barbarisa-rive.svg" alt="Барбариса">';
    });

  /* моргание: группы глаз сплющиваются на 140 мс каждые 2.5–6 с */
  function blink(svg) {
    const eyes = ['#eye_l', '#eye_r'].map(s => svg.querySelector(s)).filter(Boolean);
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

  /* зрачки чуть тянутся к курсору (смещение в единицах SVG) */
  function pupils(svg) {
    const parts = ['#iris_l', '#pupil_l', '#iris_r', '#pupil_r']
      .map(s => svg.querySelector(s)).filter(Boolean);
    addEventListener('pointermove', ev => {
      const r = svg.getBoundingClientRect();
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const dx = clamp((ev.clientX - (r.left + r.width / 2)) / innerWidth * 2.4, -1, 1);
      const dy = clamp((ev.clientY - (r.top + r.height * .3)) / innerHeight * 2.4, -1, 1);
      parts.forEach(p => p.setAttribute('transform', `translate(${dx * 80} ${dy * 55})`));
    }, { passive: true });
  }

  /* виджет «Конфета дня» */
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