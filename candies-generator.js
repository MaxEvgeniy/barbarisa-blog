// ============================================
// Конфигурация — меняйте параметры здесь
// ============================================
const CONFIG = {
  candyCount: 20,                  // Количество конфет
  minScale: 0.6,                   // Минимальный масштаб
  maxScale: 1.3,                   // Максимальный масштаб
  minHeight: 12,                   // Мин. смещение тени ("высота полёта")
  maxHeight: 45,                   // Макс. смещение тени
  parallaxStrength: 35,            // Сила параллакса (px)
  jitter: 0.25,                    // Случайное смещение внутри ячейки (0-1)
  baseSize: 120,                   // Базовый размер конфеты (px)
};

const container = document.getElementById('candies-container');
const candies = [];

// Случайное число в диапазоне [min, max)
function rand(min, max) {
  return Math.random() * (max - min) + min;
}

// Равномерное распределение по сетке со случайным смещением
function generatePositions(count) {
  const positions = [];
  const aspect = window.innerWidth / window.innerHeight;
  const cols = Math.ceil(Math.sqrt(count * aspect));
  const rows = Math.ceil(count / cols);
  const cellW = window.innerWidth / cols;
  const cellH = window.innerHeight / rows;

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);

    const offsetX = rand(-cellW * CONFIG.jitter, cellW * CONFIG.jitter);
    const offsetY = rand(-cellH * CONFIG.jitter, cellH * CONFIG.jitter);

    positions.push({
      x: col * cellW + cellW / 2 + offsetX,
      y: row * cellH + cellH / 2 + offsetY,
    });
  }

  return positions;
}

// Создание одной конфеты с тенью по контуру
function createCandy(position, index) {
  // Берём случайную конфету из массива
  const svgCode = window.CANDIES[index % window.CANDIES.length];

  const scale = rand(CONFIG.minScale, CONFIG.maxScale);
  const height = rand(CONFIG.minHeight, CONFIG.maxHeight); // "высота полёта"
  const shadowOpacity = 0.35 - (height / CONFIG.maxHeight) * 0.2; // чем выше — тем светлее
  const size = CONFIG.baseSize * scale;
  const rotation = rand(-45, 45);

  // Обёртка
  const wrapper = document.createElement('div');
  wrapper.className = 'candy-wrapper';
  wrapper.style.left = `${position.x}px`;
  wrapper.style.top = `${position.y}px`;
  wrapper.style.width = `${size}px`;
  wrapper.style.height = `${size}px`;
  wrapper.style.transform = `translate(-50%, -50%) rotate(${rotation}deg)`;

  // Сама конфета (SVG)
  const candyDiv = document.createElement('div');
  candyDiv.className = 'candy-svg';
  candyDiv.innerHTML = svgCode;
  wrapper.appendChild(candyDiv);

  // Тень — ТОЧНЫЙ СИЛУЭТ ПО КОНТУРУ
  // Клонируем тот же SVG и применяем brightness(0) через CSS
  const shadowDiv = document.createElement('div');
  shadowDiv.className = 'candy-shadow';
  shadowDiv.innerHTML = svgCode;
  shadowDiv.style.transform = `translateY(${height}px)`;
  shadowDiv.style.opacity = shadowOpacity;
  wrapper.appendChild(shadowDiv);

  container.appendChild(wrapper);

  candies.push({
    wrapper,
    baseX: position.x,
    baseY: position.y,
    depth: rand(0.3, 1.0), // "глубина" для параллакса
    rotation,
  });
}

// ============================================
// Параллакс на движение мыши
// ============================================
let targetMouseX = 0, targetMouseY = 0;
let currentX = 0, currentY = 0;

document.addEventListener('mousemove', (e) => {
  targetMouseX = (e.clientX / window.innerWidth - 0.5) * 2;
  targetMouseY = (e.clientY / window.innerHeight - 0.5) * 2;
});

// Гироскоп для мобильных
let gyroX = 0, gyroY = 0, gyroEnabled = false;

function handleOrientation(e) {
  gyroX = (e.gamma || 0) / 30;
  gyroY = (e.beta  || 0) / 30;
}

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
if (isIOS && typeof DeviceOrientationEvent !== 'undefined' &&
    typeof DeviceOrientationEvent.requestPermission === 'function') {
  document.addEventListener('click', async () => {
    try {
      const perm = await DeviceOrientationEvent.requestPermission();
      if (perm === 'granted') {
        window.addEventListener('deviceorientation', handleOrientation);
        gyroEnabled = true;
      }
    } catch (err) { console.error(err); }
  }, { once: true });
} else {
  window.addEventListener('deviceorientation', handleOrientation);
  gyroEnabled = true;
}

// Главный цикл анимации
function animate() {
  const useGyro = gyroEnabled && (Math.abs(gyroX) > 0.01 || Math.abs(gyroY) > 0.01);
  const targetX = useGyro ? gyroX : targetMouseX;
  const targetY = useGyro ? gyroY : targetMouseY;

  currentX += (targetX - currentX) * 0.08;
  currentY += (targetY - currentY) * 0.08;

  candies.forEach(c => {
    const moveX = currentX * c.depth * CONFIG.parallaxStrength;
    const moveY = currentY * c.depth * CONFIG.parallaxStrength;

    c.wrapper.style.transform =
      `translate(calc(-50% + ${moveX}px), calc(-50% + ${moveY}px)) rotate(${c.rotation}deg)`;
  });

  requestAnimationFrame(animate);
}

// ============================================
// Запуск
// ============================================
function init() {
  const positions = generatePositions(CONFIG.candyCount);
  positions.forEach((pos, i) => createCandy(pos, i));
  animate();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}