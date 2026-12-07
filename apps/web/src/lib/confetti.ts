// Праздник верного ответа в «Быстром круге» (07.12.2026): конфетти из карточки, расходящиеся кольца света и, когда
// набран очередной балл, пушки конфетти из нижних углов. Холст 2D на весь экран, всё считается по времени, без библиотек.

export interface Celebration {
  stop: () => void;
}

const COLORS = ["#22c55e", "#facc15", "#38bdf8", "#f472b6", "#fb923c", "#a78bfa", "#ffffff"];
const rand = (a: number, b: number) => a + Math.random() * (b - a);

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  spin: number;
  color: string;
  life: number;
  age: number;
}

function burst(into: Piece[], x: number, y: number, count: number, from: number, to: number, speedMin: number, speedMax: number): void {
  for (let i = 0; i < count; i++) {
    const a = rand(from, to);
    const sp = rand(speedMin, speedMax);
    into.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      w: rand(6, 11),
      h: rand(3, 6),
      rot: rand(0, Math.PI * 2),
      spin: rand(-12, 12),
      color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
      life: rand(1.1, 1.9),
      age: 0,
    });
  }
}

/**
 * Запускает праздник. `big` (очередной балл): больше конфетти и пушки из нижних углов. Возвращает null, если
 * пользователь просит поменьше движения или холст не заводится.
 */
export function startCelebration(canvas: HTMLCanvasElement, origin: { x: number; y: number }, big: boolean): Celebration | null {
  if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.display = "block";

  const pieces: Piece[] = [];
  // Из карточки: веером вверх и в стороны.
  burst(pieces, origin.x, origin.y, big ? 90 : 55, -Math.PI * 0.95, -Math.PI * 0.05, 260, big ? 760 : 620);
  if (big) {
    // Пушки из нижних углов навстречу друг другу.
    burst(pieces, 0, h, 70, -Math.PI * 0.42, -Math.PI * 0.2, 700, 1250);
    burst(pieces, w, h, 70, -Math.PI * 0.8, -Math.PI * 0.58, 700, 1250);
  }
  const rings = big ? [0, 0.12, 0.24] : [0, 0.14];
  const GRAVITY = 1100;
  const t0 = performance.now();
  let last = t0;
  let raf = 0;
  let stopped = false;

  const frame = (now: number) => {
    raf = 0;
    if (stopped) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = (now - t0) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Кольца света от карточки.
    ctx.lineWidth = 6;
    for (const delay of rings) {
      const k = (t - delay) / 0.75;
      if (k <= 0 || k >= 1) continue;
      const e = 1 - Math.pow(1 - k, 3);
      ctx.globalAlpha = (1 - k) * 0.8;
      ctx.strokeStyle = "#22c55e";
      ctx.lineWidth = 2 + 8 * (1 - k);
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, 30 + e * (big ? 380 : 260), 0, Math.PI * 2);
      ctx.stroke();
    }

    let alive = 0;
    for (const p of pieces) {
      p.age += dt;
      if (p.age >= p.life) continue;
      alive++;
      p.vy += GRAVITY * dt;
      p.vx *= 1 - 1.2 * dt;
      p.vy *= 1 - 0.6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      const k = p.age / p.life;
      ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      // Кусочек «переворачивается»: ширина меняется по косинусу.
      ctx.scale(Math.cos(p.rot * 1.7), 1);
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (alive > 0 || t < 1) raf = requestAnimationFrame(frame);
    else {
      ctx.clearRect(0, 0, w, h);
      canvas.style.display = "none";
    }
  };
  raf = requestAnimationFrame(frame);

  return {
    stop() {
      stopped = true;
      if (raf) cancelAnimationFrame(raf);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.style.display = "none";
    },
  };
}
