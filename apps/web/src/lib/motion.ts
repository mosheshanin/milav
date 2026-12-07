// Датчик движения для ответов наклоном («Быстрый круг», 07.12.2026). Только акселерометр Telegram (WebApp API 8.0+):
// у него не нужно спрашивать разрешение, как у браузерного датчика на iPhone. Нет датчика (компьютер, старый Telegram)
// или он молчит: экран остаётся с кнопками. Настройка «Отвечать движением телефона» хранится только на этом устройстве.
import { getTelegram } from "../telegram";
import type { TiltLevel, Vec } from "./tilt";

const KEY = "milav:blitz-motion";

/** Включено ли управление движением (по умолчанию включено). */
export function motionEnabled(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setMotionEnabled(on: boolean): void {
  try {
    window.localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Хранилище недоступно: выбор не запомнится.
  }
}

const LEVEL_KEY = "milav:blitz-sensitivity";
export const TILT_LEVEL_TITLES: Record<TiltLevel, string> = { low: "Спокойная", normal: "Обычная", high: "Чуткая" };
export const TILT_LEVELS_ORDER: TiltLevel[] = ["low", "normal", "high"];

/** Чуткость наклона на этом устройстве (по умолчанию «Обычная»). */
export function loadTiltLevel(): TiltLevel {
  try {
    const v = window.localStorage.getItem(LEVEL_KEY);
    return v === "low" || v === "high" ? v : "normal";
  } catch {
    return "normal";
  }
}

export function setTiltLevel(level: TiltLevel): void {
  try {
    window.localStorage.setItem(LEVEL_KEY, level);
  } catch {
    // Хранилище недоступно: выбор не запомнится.
  }
}

/** Может ли это устройство дать движение: Telegram 8.0+ с акселерометром. Есть ли датчик на самом деле, выяснится при запуске. */
export function motionSupported(): boolean {
  const tg = getTelegram();
  return !!tg?.Accelerometer && !!tg.isVersionAtLeast?.("8.0") && !!tg.onEvent;
}

/** Через сколько мс без единого замера считаем, что датчика нет. */
export const MOTION_SILENCE_MS = 2500;

/**
 * Запускает акселерометр (20 мс между замерами, около 50 в секунду). `onSample` получает вектор в м/с² с тяжестью
 * и время в мс; `onSilent` вызывается один раз, если датчик не запустился или молчит. Возвращает функцию остановки.
 */
export function startMotion(onSample: (v: Vec, t: number) => void, onSilent: () => void, silenceMs = MOTION_SILENCE_MS): () => void {
  const tg = getTelegram();
  if (!tg?.Accelerometer || !tg.onEvent) {
    onSilent();
    return () => {};
  }
  let stopped = false;
  let heard = false;
  const changed = () => {
    const a = tg.Accelerometer;
    if (!a || typeof a.x !== "number" || typeof a.y !== "number" || typeof a.z !== "number") return;
    heard = true;
    onSample([a.x, a.y, a.z], performance.now());
  };
  const failed = () => {
    if (!stopped && !heard) onSilent();
  };
  tg.onEvent("accelerometerChanged", changed);
  tg.onEvent("accelerometerFailed", failed);
  try {
    tg.Accelerometer.start({ refresh_rate: 20 }, (started) => {
      if (!started) failed();
    });
  } catch {
    failed();
  }
  const timer = window.setTimeout(() => {
    if (!stopped && !heard) onSilent();
  }, silenceMs);
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    try {
      tg.offEvent?.("accelerometerChanged", changed);
      tg.offEvent?.("accelerometerFailed", failed);
      tg.Accelerometer?.stop();
    } catch {
      // Остановить не удалось: датчик остановится вместе с приложением.
    }
  };
}
