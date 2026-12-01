import { describe, expect, it } from "vitest";
import {
  PALETTES,
  PALETTE_KEY,
  PALETTE_TITLES,
  THEME_CHOICES,
  THEME_KEY,
  loadPalette,
  loadThemeChoice,
  resolveTheme,
  savePalette,
  saveThemeChoice,
  type ThemeStorage,
} from "./theme";

function memoryStorage(initial: Record<string, string> = {}): ThemeStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe("выбор темы", () => {
  it("по умолчанию «Как в Telegram»", () => {
    expect(loadThemeChoice(memoryStorage())).toBe("system");
    expect(loadThemeChoice(null)).toBe("system");
  });

  it("сохраняется и читается каждый вариант", () => {
    for (const choice of THEME_CHOICES) {
      const storage = memoryStorage();
      saveThemeChoice(choice, storage);
      expect(storage.data[THEME_KEY]).toBe(choice);
      expect(loadThemeChoice(storage)).toBe(choice);
    }
  });

  it("мусор в хранилище и сломанное хранилище дают «Как в Telegram»", () => {
    expect(loadThemeChoice(memoryStorage({ [THEME_KEY]: "purple" }))).toBe("system");
    const broken: ThemeStorage = {
      getItem: () => {
        throw new Error("нет доступа");
      },
      setItem: () => {
        throw new Error("нет доступа");
      },
    };
    expect(loadThemeChoice(broken)).toBe("system");
    expect(() => saveThemeChoice("dark", broken)).not.toThrow();
  });
});

describe("какая тема получится", () => {
  it("явный выбор важнее Telegram и устройства", () => {
    expect(resolveTheme("light", "dark", true)).toBe("light");
    expect(resolveTheme("dark", "light", false)).toBe("dark");
  });

  it("«Как в Telegram» берёт схему Telegram", () => {
    expect(resolveTheme("system", "dark", false)).toBe("dark");
    expect(resolveTheme("system", "light", true)).toBe("light");
  });

  it("вне Telegram (или без схемы) берёт настройку устройства", () => {
    expect(resolveTheme("system", undefined, true)).toBe("dark");
    expect(resolveTheme("system", undefined, false)).toBe("light");
    expect(resolveTheme("system", "unknown", true)).toBe("dark");
  });
});

describe("цветовая схема", () => {
  it("по умолчанию «Обычная»", () => {
    expect(loadPalette(memoryStorage())).toBe("classic");
    expect(loadPalette(null)).toBe("classic");
  });

  it("схемы владельца: Обычная, Хром, Хром 3D, Иней, Стикеры, Зефир", () => {
    expect(PALETTES.map((p) => PALETTE_TITLES[p])).toEqual(["Обычная", "Хром", "Хром 3D", "Иней", "Стикеры", "Зефир"]);
  });

  it("сохраняется и читается каждая схема, хранится отдельно от темы", () => {
    for (const palette of PALETTES) {
      const storage = memoryStorage({ [THEME_KEY]: "dark" });
      savePalette(palette, storage);
      expect(storage.data[PALETTE_KEY]).toBe(palette);
      expect(loadPalette(storage)).toBe(palette);
      expect(loadThemeChoice(storage)).toBe("dark");
    }
  });

  it("мусор и сломанное хранилище дают «Обычную»", () => {
    expect(loadPalette(memoryStorage({ [PALETTE_KEY]: "gold" }))).toBe("classic");
    const broken: ThemeStorage = {
      getItem: () => {
        throw new Error("нет доступа");
      },
      setItem: () => {
        throw new Error("нет доступа");
      },
    };
    expect(loadPalette(broken)).toBe("classic");
    expect(() => savePalette("frost", broken)).not.toThrow();
  });
});
