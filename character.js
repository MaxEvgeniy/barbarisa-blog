/* Барбариса: оживляет девочку. Corel-экспорт (Barbarisa-1.1.svg), rive-версия или инлайн. */
(() => {
  const slot = document.getElementById('barbarisa');
  if (!slot) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';

  const IDLE = { float: true, wave: true };

  const CANDIDATES = [
    'Barbarisa-1.1.svg',
    'Barbarisa-rive.svg',
    'barbarisa-1.1.svg',
    'barbarisa-rive.svg',
    'Barbarisa.svg',
    'assets/Barbarisa-1.1.svg',
  ];

  const FILL = {
    fil0: '#D2AE6D', fil1: '#F58634', fil2: '#FFFBD6', fil3: '#FFF212',
    fil4: '#FEFEFE', fil5: '#00A859', fil6: '#373435', fil7: '#8A728E',
    fil8: '#EC268F', fil9: '#A53692',
  };
  const STROKE = { str0: '#373435', str1: '#A53692' };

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

  function inlinePaints(svg) {
    svg.querySelectorAll('style, metadata').forEach(n => n.remove());
    svg.querySelectorAll('[class]').forEach(el => {
      el.getAttribute('class').split(/\s+/).forEach(tok => {
        if (FILL[tok]) el.setAttribute('fill', FILL[tok]);
        if (STROKE[tok]) {
          el.setAttribute('stroke', STROKE[tok]);
          el.setAttribute('stroke-width', '2.07');
          el.setAttribute('stroke-miterlimit', '22.9256');
        }
      });
      el.removeAttribute('class');
    });
  }

  function tag(svg) {
    if (svg.querySelector('#eye_l')) return;
    const vb = svg.viewBox && svg.viewBox.baseVal;
    const W = (vb && vb.width) || 11822, H = (vb && vb.height) || 22364;

    const isGreen = n => n.tagName === 'circle' && n.getAttribute('fill') === '#00A859';
    const eyeGs = [...svg.querySelectorAll('g')]
      .filter(g => [...g.children].some(isGreen));

    /* ресничная кайма: тёмные пути в зоне глаз (выше рта) */
    const lashes = [...svg.querySelectorAll('path[fill="#373435"]')].filter(p => {
      const b = p.getBBox();
      return (b.y + b.height / 2) / H < 0.25 && b.width < 0.4 * W;
    });

    eyeGs.slice(0, 2).forEach((g, i) => {
      let white = g.previousElementSibling;
      if (!(white && white.tagName === 'path' && white.getAttribute('fill') === '#FEFEFE')) white = null;
      const eye = document.createElementNS(NS, 'g');
      eye.id = i ? 'eye_r' : 'eye_l';
      g.parentNode.insertBefore(eye, white || g);
      if (white) eye.append(white);
      eye.append(g);
      g.id = i ? 'pupils_r' : 'pupils_l';

      /* ближайшая кайма -> этому глазу, чтобы моргала вместе с ним */
      const eb = eye.getBBox(), ecx = eb.x + eb.width / 2;
      let best = null, bd = Infinity;
      lashes.forEach(p => {
        const b = p.getBBox();
        const d = Math.abs((b.x + b.width / 2) - ecx);
        if (d < bd) { bd = d; best = p; }
      });
      if (best) best.id = i ? 'lash_r' : 'lash_l';
    });

    let hand = null;
    for (const p of svg.querySelectorAll('path[fill="#FFFBD6"]')) {
      const b = p.getBBox();
      const cx = (b.x + b.width / 2) / W, cy = (b.y + b.height / 2) / H;
      if (cx > 0.6 && cy < 0.45) { hand = p; break; }
    }
    if (hand) hand.id = 'hand_r';
  }

  function adopt(svg) {
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Барбариса машет рукой');
    svg.querySelectorAll('[id]').forEach(el => { el.id = el.id.trim(); });
    inlinePaints(svg);
    tag(svg);
    /* силуэтная тень позади девочки, чтобы не терялась на светлой панели */
    svg.style.filter =
      'drop-shadow(0 0 6px rgba(165,54,146,.30)) drop-shadow(0 6px 16px rgba(165,54,146,.22))';
    if (!IDLE.float) slot.style.animation = 'none';
    const hand = svg.querySelector('#hand_r');
    if (hand && !IDLE.wave) hand.style.animation = 'none';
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
            .replace(/<!DOCTYPE[^>]*>/i, '')
            .replace(/<!--[\s\S]*?-->/g, '');
          const svg = slot.querySelector('svg');
          if (svg) { adopt(svg); return; }
        } catch (e) { /* следующий путь */ }
      }
      slot.innerHTML = FALLBACK_GIRL;
      const svg = slot.querySelector('svg');
      if (svg) adopt(svg);
      console.warn('[Барбариса] Barbarisa-1.1.svg не найден рядом с index.html — показываю запасную девочку.');
    })();
  }

  /* Моргание: сжимаются белок+радужка И ресничная кайма -> глаз закрывается целиком */
  function blink(svg) {
    const parts = [];
    ['l', 'r'].forEach(side => {
      const e = svg.querySelector('#eye_' + side);
      if (e) parts.push(e);
      const l = svg.querySelector('#lash_' + side);
      if (l) parts.push(l);
    });
    if (!parts.length) return;
    parts.forEach(e => {
      e.style.transformBox = 'fill-box';
      e.style.transformOrigin = 'center';
      e.style.transition = 'transform 90ms ease-in';
    });
    (function next() {
      setTimeout(() => {
        parts.forEach(e => e.style.transform = 'scaleY(.06)');
        setTimeout(() => { parts.forEach(e => e.style.transform = 'scaleY(1)'); next(); }, 140);
      }, 2500 + Math.random() * 3500);
    })();
  }

  /* Зрачки тянутся к курсору; двигаем только группы iris+pupil */
  function pupils(svg) {
    const eyes = ['l', 'r'].map(side => {
      const eyeG = svg.querySelector('#eye_' + side);
      if (!eyeG) return null;
      let moves = [svg.querySelector('#pupils_' + side)].filter(Boolean);
      if (!moves.length) {
        const i = svg.querySelector('#iris_' + side), p = svg.querySelector('#pupil_' + side);
        if (i && p) moves = [i, p];
      }
      if (!moves.length) {
        const g = eyeG.querySelector('g');
        if (g) moves = [g];
      }
      if (!moves.length) return null;
      return { moves, rad: moves[0].getBBox().width / 2 };
    }).filter(Boolean);
    if (!eyes.length) return;

    addEventListener('pointermove', ev => {
      const r = svg.getBoundingClientRect();
      if (!r.width) return;
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const dx = clamp((ev.clientX - (r.left + r.width / 2)) / innerWidth * 2.4, -1, 1);
      const dy = clamp((ev.clientY - (r.top + r.height * 0.3)) / innerHeight * 2.4, -1, 1);
      eyes.forEach(({ moves, rad }) => {
        const mx = dx * rad * 0.32, my = dy * rad * 0.26;
        moves.forEach(m => m.setAttribute('transform', `translate(${mx} ${my})`));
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