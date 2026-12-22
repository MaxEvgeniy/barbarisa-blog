// ============================================
// Конфигурация — меняйте параметры здесь
// ============================================
const CONFIG = {
  candyCount: 20,                  // Количество конфет
  rivFile: 'candies.riv',          // Файл с конфетами
  canvasSize: 180,                 // Базовый размер canvas (px)
  minScale: 0.6,                   // Минимальный масштаб
  maxScale: 1.3,                   // Максимальный масштаб
  minHeight: 12,                   // Мин. смещение тени ("высота полёта")
  maxHeight: 45,                   // Макс. смещение тени
  parallaxStrength: 35,            // Сила параллакса (px)
  jitter: 0.25,                    // Случайное смещение внутри ячейки (0-1)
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
    // Случайное смещение внутри ячейки
    const offsetX = rand(-cellW * CONFIG.jitter, cellW * CONFIG.jitter);
    const offsetY = rand(-cellH * CONFIG.jitter, cellH * CONFIG.jitter);
    positions.push({
      x: col * cellW + cellW / 2 + offsetX,
      y: row * cellH + cellH / 2 + offsetY,
    });
  }
  return positions;
}

// Создание одной конфеты
function createCandy(position, index) {
  const scale = rand(CONFIG.minScale, CONFIG.maxScale);
  const height = rand(CONFIG.minHeight, CONFIG.maxHeight);
  const shadowOpacity = 0.35 - (height / CONFIG.maxHeight) * 0.2;
  const size = CONFIG.canvasSize * scale;

  // Обёртка
  const wrapper = document.createElement('div');
  wrapper.className = 'candy-wrapper';
  wrapper.style.left = `${position.x}px`;
  wrapper.style.top = `${position.y}px`;

  const rotation = rand(-45, 45); // случайный поворот от -45 до 45 градусов
  wrapper.dataset.rotation = rotation;
  wrapper.style.transform = `translate(-50%, -50%) rotate(${rotation}deg)`;

  // Canvas для Rive (сама конфета)
  const canvas = document.createElement('canvas');
  canvas.className = 'candy-canvas';
  canvas.width = size;
  canvas.height = size;
  canvas.style.background = 'transparent';
  wrapper.appendChild(canvas);

  // Canvas для тени
  const shadow = document.createElement('canvas');
  shadow.className = 'candy-shadow';
  shadow.width = size;
  shadow.height = size;
  shadow.style.transform = `translateY(${height}px)`;
  shadow.style.opacity = shadowOpacity;
  shadow.style.background = 'transparent';
  wrapper.appendChild(shadow);

  container.appendChild(wrapper);

  // Загружаем Rive (без указания artboard — берётся дефолтный)
  const riveInstance = new rive.Rive({
    src: CONFIG.rivFile,
    canvas: canvas,
    autoplay: true,
    layout: new rive.Layout({
      fit: rive.Fit.Contain,
      alignment: rive.Alignment.Center,
    }),
    onLoad: () => {
      // ждём первый отрисованный кадр, иначе тень скопируется пустой
      setTimeout(() => {
        const ctx = shadow.getContext('2d');
        ctx.drawImage(canvas, 0, 0, size, size);
      }, 200);
    },
    onLoadError: (e) => {
      console.error('Ошибка загрузки Rive:', e);
    },
  });

  candies.push({
    wrapper,
    canvas,
    shadow,
    baseX: position.x,
    baseY: position.y,
    depth: rand(0.3, 1.0),
    size,
    rotation, // тот же угол, что и в исходном transform обёртки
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

if (typeof rive !== 'undefined') {
  init();
} else {
  window.addEventListener('load', init);
}