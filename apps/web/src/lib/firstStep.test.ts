import { afterEach, describe, expect, it, vi } from "vitest";
import { FIRST_STEP_KEY, firstStepSeen, firstStepText, markFirstStepSeen, shouldCelebrateFirstStep } from "./firstStep";

describe("похвала за первый шаг", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("только самый первый этап новичка без очков", () => {
    expect(shouldCelebrateFirstStep({ points: 0, stagesBefore: 0, seen: false })).toBe(true);
    expect(shouldCelebrateFirstStep({ points: 0, stagesBefore: 1, seen: false })).toBe(false);
    expect(shouldCelebrateFirstStep({ points: 3, stagesBefore: 0, seen: false })).toBe(false);
    expect(shouldCelebrateFirstStep({ points: 0, stagesBefore: 0, seen: true })).toBe(false);
  });

  it("текст называет, сколько шагов осталось у слова и у буквы", () => {
    expect(firstStepText(false)).toBe("Ещё три шага, и слово ваше");
    expect(firstStepText(true)).toBe("Ещё два шага, и буква ваша");
  });

  it("отметка хранится на устройстве", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
    });
    expect(firstStepSeen()).toBe(false);
    markFirstStepSeen();
    expect(store.get(FIRST_STEP_KEY)).toBe("1");
    expect(firstStepSeen()).toBe(true);
  });

  it("без хранилища похвала не показывается и ничего не падает", () => {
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
    expect(firstStepSeen()).toBe(true);
    expect(() => markFirstStepSeen()).not.toThrow();
  });
});
