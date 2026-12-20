import { afterEach, describe, expect, it, vi } from "vitest";
import { HOME_HINT_MAX_POINTS, hintKey, hintSeen, markHintSeen, showHomeHint, showPointsHint, showStagesHint } from "./hints";

describe("подсказки по ходу", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("«как устроен урок»: только ученику без очков, один раз", () => {
    expect(showStagesHint({ points: 0, seen: false })).toBe(true);
    expect(showStagesHint({ points: 1, seen: false })).toBe(false);
    expect(showStagesHint({ points: 0, seen: true })).toBe(false);
  });

  it("«очки и статус»: когда засчитано самое первое слово", () => {
    expect(showPointsHint({ pointsBefore: 0, awarded: true, seen: false })).toBe(true);
    expect(showPointsHint({ pointsBefore: 0, awarded: false, seen: false })).toBe(false);
    expect(showPointsHint({ pointsBefore: 12, awarded: true, seen: false })).toBe(false);
    expect(showPointsHint({ pointsBefore: 0, awarded: true, seen: true })).toBe(false);
  });

  it("главная: не новичку с небольшим числом очков, один раз", () => {
    expect(showHomeHint({ newcomer: false, points: 5, seen: false })).toBe(true);
    expect(showHomeHint({ newcomer: true, points: 0, seen: false })).toBe(false);
    expect(showHomeHint({ newcomer: false, points: HOME_HINT_MAX_POINTS, seen: false })).toBe(false);
    expect(showHomeHint({ newcomer: false, points: 5, seen: true })).toBe(false);
  });

  it("отметка хранится на устройстве отдельно для каждой подсказки", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
    });
    expect(hintSeen("home")).toBe(false);
    markHintSeen("home");
    expect(store.get(hintKey("home"))).toBe("1");
    expect(hintSeen("home")).toBe(true);
    expect(hintSeen("stages")).toBe(false);
  });

  it("без хранилища подсказок нет и ничего не падает", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("нет доступа");
        },
        setItem: () => {
          throw new Error("нет доступа");
        },
      },
    });
    expect(hintSeen("stages")).toBe(true);
    expect(() => markHintSeen("stages")).not.toThrow();
  });
});
