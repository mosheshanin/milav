// Ответ движением телефона: наклон вправо («верно») и влево («неверно»). Логика без React и без датчика, чтобы
// проверяться тестами (lib/tilt.test.ts). Направление и знак осей не угадываются: перед игрой телефон запоминает
// «покой» и то, как человек наклоняет «вправо», и дальше всё меряется вдоль этого направления, поэтому работает
// при любом угле руки и на iPhone, и на Android. Пороги подобраны на пробе 03.12.2026 (`/sensor-test/tilt/`).

export type Vec = readonly [number, number, number];

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec): number => Math.sqrt(dot(a, a));

/** Сглаживание замеров перед решением: 70% прошлого значения, 30% нового (на 50 замерах в секунду это около 50 мс). */
const SMOOTH = 0.3;

export type TiltLevel = "low" | "normal" | "high";

const HIGH = {
  /** Наклон засчитывается при отклонении от покоя на эту долю наклона из калибровки... */
  trigger: 0.6,
  /** ...если он продержался столько миллисекунд. */
  holdMs: 150,
  /** Следующий ответ возможен, когда телефон вернулся ближе этой доли к покою. */
  rearm: 0.25,
  /** Пауза после ответа, пока показывается разбор и приходит следующая карточка. */
  cooldownMs: 900,
  /** Покой медленно подстраивается под осанку, пока телефон вблизи центра (за 20 секунд сдвиг уходит почти целиком). */
  drift: 0.001,
};

/**
 * Три уровня чуткости (07.12.2026, по отзыву владельца «слишком чутко»). «Обычная» по умолчанию: надо почти полностью
 * повторить наклон из калибровки и подержать его чуть дольше четверти секунды; «Чуткая» это прежние значения.
 */
export const TILT_LEVELS: Record<TiltLevel, typeof HIGH> = {
  low: { ...HIGH, trigger: 1.0, holdMs: 420, rearm: 0.35, cooldownMs: 1100 },
  normal: { ...HIGH, trigger: 0.85, holdMs: 300, rearm: 0.3, cooldownMs: 1000 },
  high: HIGH,
};

export const TILT = TILT_LEVELS.normal;

export interface Calibration {
  neutral: Vec;
  /** Единичное направление «вправо» в пространстве замеров. */
  unit: Vec;
  /** Величина наклона вправо при калибровке (м/с²): единица измерения для порогов. */
  size: number;
}

/** Шаги калибровки: покой, наклон вправо с задержкой, готово. */
export type CalibrationStep = "neutral" | "right" | "done";

export interface CalibrationState {
  step: CalibrationStep;
  /** Отклонение от покоя в м/с² (для живой полоски на экране калибровки). */
  live: number;
  /** Не удалось: показать подсказку и продолжить с этого же шага. */
  retry: boolean;
  result?: Calibration;
}

const NEUTRAL_MS = 1200;
const NEUTRAL_MIN_SAMPLES = 15;
const RIGHT_WINDOW_MS = 600;
const RIGHT_MIN_SAMPLES = 15;
const RIGHT_MIN_SIZE = 2.2;
const RIGHT_STEADY = 0.35;
const RIGHT_TIMEOUT_MS = 12_000;

/** Калибровка: сначала 1,2 секунды покоя, потом наклон вправо, который нужно подержать 0,6 секунды ровно. */
export function createCalibrator() {
  let step: CalibrationStep = "neutral";
  let started = 0;
  let sum: [number, number, number] = [0, 0, 0];
  let count = 0;
  let neutral: Vec = [0, 0, 0];
  let sm: Vec | null = null;
  let buffer: { t: number; v: Vec }[] = [];
  let result: Calibration | undefined;

  return {
    step: () => step,
    feed(v: Vec, t: number): CalibrationState {
      if (step === "done") return { step, live: 0, retry: false, result };
      if (!started) started = t;
      sm = sm ? [sm[0] * (1 - SMOOTH) + v[0] * SMOOTH, sm[1] * (1 - SMOOTH) + v[1] * SMOOTH, sm[2] * (1 - SMOOTH) + v[2] * SMOOTH] : v;

      if (step === "neutral") {
        sum = [sum[0] + v[0], sum[1] + v[1], sum[2] + v[2]];
        count++;
        if (t - started >= NEUTRAL_MS && count >= NEUTRAL_MIN_SAMPLES) {
          neutral = [sum[0] / count, sum[1] / count, sum[2] / count];
          step = "right";
          started = t;
          buffer = [];
        }
        return { step, live: 0, retry: false };
      }

      const d = sub(sm, neutral);
      buffer.push({ t, v: d });
      while (buffer.length > 0 && buffer[0]!.t < t - RIGHT_WINDOW_MS) buffer.shift();
      if (t - started > RIGHT_TIMEOUT_MS) {
        started = t;
        buffer = [];
        return { step, live: len(d), retry: true };
      }
      if (buffer.length >= RIGHT_MIN_SAMPLES && buffer[0]!.t <= t - RIGHT_WINDOW_MS + 50) {
        const mean: Vec = [0, 0, 0].map((_, i) => buffer.reduce((s, b) => s + b.v[i]!, 0) / buffer.length) as unknown as Vec;
        const size = len(mean);
        const steady = buffer.every((b) => len(sub(b.v, mean)) < RIGHT_STEADY * size);
        if (size > RIGHT_MIN_SIZE && steady) {
          step = "done";
          result = { neutral, unit: [mean[0] / size, mean[1] / size, mean[2] / size], size };
          return { step, live: size, retry: false, result };
        }
      }
      return { step, live: len(d), retry: false };
    },
  };
}

export interface TiltFrame {
  /** Положение для решения: 0 покой, +1 наклон вправо из калибровки, −1 влево. */
  position: number;
  /** Ответ: 1 вправо («верно»), −1 влево («неверно»), 0 пока нет. */
  hit: 1 | -1 | 0;
}

/** Следит за наклоном после калибровки и сообщает, когда человек ответил. */
export function createTiltTracker(cal: Calibration, armedAtStart = true, level: TiltLevel = "normal") {
  const P = TILT_LEVELS[level];
  let neutral: Vec = cal.neutral;
  let sm: Vec | null = null;
  let holdStart = 0;
  // После калибровки человек ещё держит телефон наклонённым вправо: первый ответ считаем только после возврата в центр.
  let armed = armedAtStart;
  let cooldownUntil = 0;
  let lastHitDir = 0;

  return {
    /** Не принимать ответы ещё `ms` миллисекунд (ответ дан кнопкой или показывается разбор). */
    holdOff(t: number, ms: number): void {
      armed = false;
      holdStart = 0;
      cooldownUntil = Math.max(cooldownUntil, t + ms);
    },
    feed(v: Vec, t: number): TiltFrame {
      sm = sm ? [sm[0] * (1 - SMOOTH) + v[0] * SMOOTH, sm[1] * (1 - SMOOTH) + v[1] * SMOOTH, sm[2] * (1 - SMOOTH) + v[2] * SMOOTH] : v;
      const position = dot(sub(sm, neutral), cal.unit) / cal.size;

      // Покой подстраивается под осанку, но только пока телефон около центра: сам наклон в покой не превращается.
      if (Math.abs(position) < P.rearm) {
        neutral = [neutral[0] + (sm[0] - neutral[0]) * P.drift, neutral[1] + (sm[1] - neutral[1]) * P.drift, neutral[2] + (sm[2] - neutral[2]) * P.drift];
      }

      if (!armed && Math.abs(position) < P.rearm && t >= cooldownUntil) armed = true;
      let hit: 1 | -1 | 0 = 0;
      if (armed && Math.abs(position) >= P.trigger) {
        if (!holdStart) holdStart = t;
        if (t - holdStart >= P.holdMs) {
          hit = position > 0 ? 1 : -1;
          armed = false;
          holdStart = 0;
          cooldownUntil = t + P.cooldownMs;
          lastHitDir = hit;
        }
      } else if (Math.abs(position) < P.trigger) {
        holdStart = 0;
      }
      return { position, hit };
    },
    /** Для проверок: куда был последний ответ. */
    lastHit: () => lastHitDir,
  };
}
