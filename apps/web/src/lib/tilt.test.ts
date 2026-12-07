import { describe, expect, it } from "vitest";
import { TILT, createCalibrator, createTiltTracker, type Calibration, type Vec } from "./tilt";

const STEP = 20; // мс между замерами (50 в секунду, как у акселерометра Telegram)
/** Простой повторяемый «шум руки», без Math.random. */
const noise = (i: number, amp: number): number => Math.sin(i * 12.9898) * amp;

/** Прогоняет калибровку: покой, затем наклон вправо на `tilt` (м/с²) по оси x. */
function calibrate(tilt: Vec = [3.4, -0.6, 0], rest: Vec = [0, 9.8, 0]): { cal: Calibration; t: number } {
  const c = createCalibrator();
  let t = 0;
  let state = c.feed(rest, t);
  for (; t < 3000 && state.step === "neutral"; t += STEP) state = c.feed(rest, t);
  expect(state.step).toBe("right");
  for (let i = 0; i < 200 && state.step === "right"; i++, t += STEP) state = c.feed([rest[0] + tilt[0], rest[1] + tilt[1], rest[2] + tilt[2]], t);
  expect(state.step).toBe("done");
  return { cal: state.result!, t };
}

describe("калибровка наклона", () => {
  it("запоминает покой и направление «вправо» при любом положении телефона", () => {
    const { cal } = calibrate();
    expect(cal.neutral[1]).toBeCloseTo(9.8, 1);
    expect(cal.size).toBeGreaterThan(3);
    expect(cal.unit[0]).toBeGreaterThan(0.9);
    // Другая ось и другой знак (телефон держат иначе): единичное направление следует за движением.
    const other = calibrate([0, -1.5, -3.2], [0, 6, 7]);
    expect(Math.hypot(...other.cal.unit)).toBeCloseTo(1, 5);
    expect(other.cal.unit[2]).toBeLessThan(-0.8);
  });

  it("слабый наклон и дрожание без выдержки не считаются", () => {
    const c = createCalibrator();
    let t = 0;
    let state = c.feed([0, 9.8, 0], t);
    for (; t < 2000; t += STEP) state = c.feed([0, 9.8, 0], t);
    expect(state.step).toBe("right");
    for (let i = 0; i < 100; i++, t += STEP) state = c.feed([0.5, 9.8, 0], t); // меньше 1,5 м/с²
    expect(state.step).toBe("right");
    for (let i = 0; i < 100; i++, t += STEP) state = c.feed([i % 2 ? 4 : -4, 9.8, 0], t); // трясётся
    expect(state.step).toBe("right");
  });

  it("если наклон не получился 12 секунд, просит повторить", () => {
    const c = createCalibrator();
    let t = 0;
    let state = c.feed([0, 9.8, 0], t);
    for (; t < 2000; t += STEP) state = c.feed([0, 9.8, 0], t);
    let retried = false;
    for (; t < 16_000; t += STEP) {
      state = c.feed([0, 9.8, 0], t);
      if (state.retry) retried = true;
    }
    expect(retried).toBe(true);
    expect(state.step).toBe("right");
  });
});

describe("наклон во время игры", () => {
  const run = (cal: Calibration, t0: number, seconds: number, at: (i: number) => Vec, tracker = createTiltTracker(cal)) => {
    const hits: { dir: number; at: number }[] = [];
    let last = { position: 0 };
    for (let i = 0; i < (seconds * 1000) / STEP; i++) {
      const frame = tracker.feed(at(i), t0 + i * STEP);
      last = frame;
      if (frame.hit) hits.push({ dir: frame.hit, at: i * STEP });
    }
    return { hits, last, tracker };
  };
  const rest: Vec = [0, 9.8, 0];
  const lean = (cal: Calibration, k: number, i = 0, amp = 0): Vec => [
    cal.neutral[0] + cal.unit[0] * cal.size * k + noise(i, amp),
    cal.neutral[1] + cal.unit[1] * cal.size * k + noise(i + 1, amp),
    cal.neutral[2] + cal.unit[2] * cal.size * k + noise(i + 2, amp),
  ];

  it("наклон вправо даёт «верно», влево «неверно», после выдержки", () => {
    const { cal } = calibrate();
    const right = run(cal, 10_000, 1, (i) => lean(cal, i < 5 ? 0 : 1));
    expect(right.hits.map((h) => h.dir)).toEqual([1]);
    expect(right.hits[0]!.at).toBeGreaterThanOrEqual(TILT.holdMs);
    const left = run(cal, 10_000, 1, (i) => lean(cal, i < 5 ? 0 : -1));
    expect(left.hits.map((h) => h.dir)).toEqual([-1]);
  });

  it("короткий взмах без выдержки и дрожь руки ответа не дают", () => {
    const { cal } = calibrate();
    const twitch = run(cal, 10_000, 1, (i) => lean(cal, i >= 10 && i < 14 ? 1.2 : 0)); // 80 мс
    expect(twitch.hits).toEqual([]);
    const shaky = run(cal, 10_000, 3, (i) => lean(cal, 0, i, 0.4));
    expect(shaky.hits).toEqual([]);
  });

  it("повторный ответ возможен только после возврата в центр и паузы", () => {
    const { cal } = calibrate();
    // Телефон так и остался наклонённым: один ответ, не серия.
    const held = run(cal, 10_000, 4, () => lean(cal, 1));
    expect(held.hits).toHaveLength(1);
    // Вернулся в центр и снова наклонил влево: второй ответ.
    const t = createTiltTracker(cal);
    const phases = (i: number): Vec => (i < 50 ? lean(cal, 1) : i < 150 ? lean(cal, 0) : lean(cal, -1));
    const two = run(cal, 10_000, 4, phases, t);
    expect(two.hits.map((h) => h.dir)).toEqual([1, -1]);
  });

  it("пока идёт пауза после ответа кнопкой, наклон не засчитывается", () => {
    const { cal } = calibrate();
    const t = createTiltTracker(cal);
    t.holdOff(10_000, 900);
    const early = run(cal, 10_000, 0.8, () => lean(cal, 1), t);
    expect(early.hits).toEqual([]);
    // После паузы и возврата в центр работает как обычно.
    const later = run(cal, 11_000, 2, (i) => (i < 30 ? lean(cal, 0) : lean(cal, 1)), t);
    expect(later.hits.map((h) => h.dir)).toEqual([1]);
  });

  it("покой подстраивается под осанку, но наклон в покой не превращается", () => {
    const { cal } = calibrate();
    const t = createTiltTracker(cal);
    // Рука медленно сместилась на 15% наклона (в пределах «около центра»): через минуту это уже новый покой.
    const drifted = run(cal, 10_000, 60, () => lean(cal, 0.15), t);
    expect(drifted.hits).toEqual([]);
    expect(Math.abs(drifted.last.position)).toBeLessThan(0.15);
    // Удержание наклона вправо покой не двигает: ответ один и позиция остаётся около 1.
    const holdingT = createTiltTracker(cal);
    const holding = run(cal, 10_000, 30, () => lean(cal, 1), holdingT);
    expect(holding.hits).toHaveLength(1);
    expect(holding.last.position).toBeGreaterThan(0.9);
  });
});

describe("трекер после калибровки", () => {
  it("не отвечает, пока телефон не вернули в центр", () => {
    const cal: Calibration = { neutral: [0, 9.8, 0], unit: [1, 0, 0], size: 3.4 };
    const tr = createTiltTracker(cal, false);
    let hits = 0;
    let t = 0;
    for (; t < 1500; t += 20) if (tr.feed([3.4, 9.2, 0], t).hit) hits++;
    expect(hits).toBe(0);
    for (; t < 2000; t += 20) tr.feed([0, 9.8, 0], t);
    for (; t < 2800; t += 20) if (tr.feed([3.4, 9.2, 0], t).hit) hits++;
    expect(hits).toBe(1);
  });
});

describe("уровни чуткости", () => {
  const cal: Calibration = { neutral: [0, 9.8, 0], unit: [1, 0, 0], size: 3.4 };
  const hitsAt = (level: "low" | "normal" | "high", k: number) => {
    const tr = createTiltTracker(cal, true, level);
    let hits = 0;
    for (let t = 0; t < 2000; t += 20) if (tr.feed([k * 3.4, 9.8, 0], t).hit) hits++;
    return hits;
  };
  it("неглубокий наклон чуткая настройка считает ответом, обычная и спокойная нет", () => {
    expect(hitsAt("high", 0.7)).toBe(1);
    expect(hitsAt("normal", 0.7)).toBe(0);
    expect(hitsAt("low", 0.9)).toBe(0);
  });
  it("полный наклон из калибровки засчитывается на любом уровне", () => {
    for (const level of ["low", "normal", "high"] as const) expect(hitsAt(level, 1.05)).toBe(1);
  });
});
