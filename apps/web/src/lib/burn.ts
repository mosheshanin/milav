import { BURN_FRAG, BURN_VERT } from "./burnShader";

/** Огонь идёт кругом от центра `origin` по всему экрану (холст `canvas` на весь экран, WebGL), `ms` миллисекунд. */
export interface Burn {
  /** Плавно погасить чёрное (за `ms` миллисекунд), чтобы под ним показался интерфейс. */
  fadeOut: (ms: number) => void;
  /** Убрать огонь и очистить холст. */
  stop: () => void;
}

type Rgb = [number, number, number];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const sstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Цвет выжженной области (почти чёрный) и «белого жара» перед огнём. */
const CHAR: Rgb = [0.01, 0.01, 0.012];
const PAPER: Rgb = [1, 0.97, 0.9];

const FIRE: { c0: Rgb; c1: Rgb; c2: Rgb; c3: Rgb; glow: Rgb } = {
  c0: [0.43, 0.06, 0.08],
  c1: [0.93, 0.25, 0.21],
  c2: [1, 0.6, 0.18],
  c3: [1, 0.98, 0.95],
  glow: [0.35, 0.24, 0.95],
};

/**
 * Запускает огонь на холсте поверх `host`. Возвращает null, если WebGL недоступен (тогда вызывающий показывает запасной
 * вид) или пользователь просит поменьше движения.
 */
export function startBurn(
  canvas: HTMLCanvasElement,
  origin: { x: number; y: number },
  ms: number,
  /** Вызывается каждый кадр: радиус выжженного круга в пикселях экрана (по нему прячется сама карточка). */
  onHole?: (radiusPx: number) => void,
): Burn | null {
  if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return null;
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
  } catch {
    gl = null;
  }
  if (!gl) return null;
  const g = gl;
  const make = (type: number, src: string) => {
    const s = g.createShader(type);
    if (!s) return null;
    g.shaderSource(s, src);
    g.compileShader(s);
    return g.getShaderParameter(s, g.COMPILE_STATUS) ? s : null;
  };
  const vs = make(g.VERTEX_SHADER, BURN_VERT);
  const fs = make(g.FRAGMENT_SHADER, BURN_FRAG);
  const prog = g.createProgram();
  if (!vs || !fs || !prog) return null;
  g.attachShader(prog, vs);
  g.attachShader(prog, fs);
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) return null;
  g.useProgram(prog);
  const buf = g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER, buf);
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
  const loc = g.getAttribLocation(prog, "p");
  g.enableVertexAttribArray(loc);
  g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
  const u = (name: string) => g.getUniformLocation(prog, name);

  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  // Как в исходном компоненте: меньше точек на очень больших экранах.
  const dpr = clamp(Math.min(window.devicePixelRatio || 1, Math.sqrt(2.2e6 / (w * h))), 0.75, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.transition = "";
  canvas.style.opacity = "";
  canvas.style.display = "block";
  const ox = origin.x;
  const oy = origin.y;
  const S = Math.max(1, Math.min(w, h));
  let far = 0;
  for (const [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h]] as const) far = Math.max(far, Math.hypot(((cx - ox) / S) * 0.86, (cy - oy) / S));
  const rmax = far * 1.12 + 0.05;
  const seed = 1 + Math.random() * 8;
  const t0 = performance.now();
  let raf = 0;
  let stopped = false;

  const draw = (now: number) => {
    raf = 0;
    if (stopped) return;
    const p = clamp((now - t0) / ms, 0, 1);
    const r = rmax * (0.11 * (1 - Math.pow(1 - Math.min(1, p / 0.12), 2)) + 0.6 * p + 0.29 * Math.pow(p, 8));
    g.viewport(0, 0, canvas.width, canvas.height);
    g.uniform2f(u("u_res"), canvas.width, canvas.height);
    g.uniform2f(u("u_org"), ox * dpr, oy * dpr);
    g.uniform1f(u("u_s"), S * dpr);
    g.uniform1f(u("u_t"), (now - t0) / 1000 + 4);
    g.uniform1f(u("u_r"), r);
    g.uniform1f(u("u_heat"), 1);
    g.uniform1f(u("u_mode"), 0);
    g.uniform1f(u("u_fl"), 1 - sstep(0.86, 1, p));
    g.uniform1f(u("u_smoke"), 0);
    g.uniform1f(u("u_stars"), 1);
    g.uniform1f(u("u_seed"), seed);
    const v3 = (name: string, c: Rgb) => g.uniform3f(u(name), c[0], c[1], c[2]);
    v3("u_c0", FIRE.c0);
    v3("u_c1", FIRE.c1);
    v3("u_c2", FIRE.c2);
    v3("u_c3", FIRE.c3);
    v3("u_glow", FIRE.glow);
    v3("u_dark", CHAR);
    v3("u_paper", PAPER);
    onHole?.(r * S);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    // Когда огонь прошёл всё поле, кадр больше не меняется: можно перестать перерисовывать.
    if (p < 1) raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);

  return {
    fadeOut(fadeMs) {
      if (stopped) return;
      canvas.style.transition = `opacity ${fadeMs}ms ease-out`;
      canvas.style.opacity = "0";
    },
    stop() {
      stopped = true;
      if (raf) cancelAnimationFrame(raf);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
      canvas.style.display = "none";
      canvas.style.transition = "";
      canvas.style.opacity = "";
    },
  };
}
