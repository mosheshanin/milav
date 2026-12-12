// Тема оформления: светлая, тёмная или «как в Telegram», и цветовая схема (01.12.2026): «Обычная», «Хром», «Хром 3D»,
// «Иней», «Стикеры», «Зефир». Оба выбора хранятся на этом устройстве (как вибрация).
//
// Как устроено: цвета интерфейса это токены в index.css; тёмная тема переопределяет их под `:root[data-theme="dark"]`,
// схема под `:root[data-palette="…"]` (у каждой схемы светлые и тёмные значения). Вид кнопок и карточек схемы (хромовая
// обводка, объём, стекло) тоже в index.css: компоненты только помечены классами `key`, `skin-card`, `skin-chip`.
// Здесь выбор и применение: атрибуты `data-theme` и `data-palette` на <html>, `color-scheme`, цвет шапки и фона Telegram.
import { getTelegram } from "../telegram";

export type ThemeChoice = "system" | "light" | "dark";
export type Theme = "light" | "dark";

export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark"];

export const THEME_TITLES: Record<ThemeChoice, string> = {
  system: "Как в Telegram",
  light: "Светлая",
  dark: "Тёмная",
};

/** Ключ в localStorage. */
export const THEME_KEY = "milav:theme";

/** Цветовая схема. «Обычная» выглядит как приложение до схем. */
export type Palette = "classic" | "chrome" | "chrome3d" | "frost" | "stickers" | "zefir";

export const PALETTES: readonly Palette[] = ["classic", "chrome", "chrome3d", "frost", "stickers", "zefir"];

export const PALETTE_TITLES: Record<Palette, string> = {
  classic: "Обычная",
  chrome: "Хром",
  chrome3d: "Хром 3D",
  frost: "Иней",
  stickers: "Стикеры",
  zefir: "Зефир",
};

/** Ключ схемы в localStorage. */
export const PALETTE_KEY = "milav:palette";

/** Минимум от Storage, чтобы код проверялся без браузера. */
export interface ThemeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function localStorageOrNull(): ThemeStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadThemeChoice(storage: ThemeStorage | null = localStorageOrNull()): ThemeChoice {
  try {
    const value = storage?.getItem(THEME_KEY);
    return THEME_CHOICES.includes(value as ThemeChoice) ? (value as ThemeChoice) : "system";
  } catch {
    return "system";
  }
}

export function saveThemeChoice(choice: ThemeChoice, storage: ThemeStorage | null = localStorageOrNull()): void {
  try {
    storage?.setItem(THEME_KEY, choice);
  } catch {
    // Хранилище недоступно: выбор не запомнится, но применится до закрытия приложения.
  }
}

export function loadPalette(storage: ThemeStorage | null = localStorageOrNull()): Palette {
  try {
    const value = storage?.getItem(PALETTE_KEY);
    return PALETTES.includes(value as Palette) ? (value as Palette) : "classic";
  } catch {
    return "classic";
  }
}

export function savePalette(palette: Palette, storage: ThemeStorage | null = localStorageOrNull()): void {
  try {
    storage?.setItem(PALETTE_KEY, palette);
  } catch {
    // Хранилище недоступно: схема не запомнится, но применится до закрытия приложения.
  }
}

/**
 * Какая тема получится. «Как в Telegram»: в Telegram берём его схему (`colorScheme`), вне Telegram системную
 * настройку устройства (`prefers-color-scheme`).
 */
export function resolveTheme(choice: ThemeChoice, telegramScheme: string | undefined, prefersDark: boolean): Theme {
  if (choice !== "system") return choice;
  if (telegramScheme === "dark" || telegramScheme === "light") return telegramScheme;
  return prefersDark ? "dark" : "light";
}

function prefersDark(): boolean {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

/** Значение токена из index.css (например, `--color-page`) для текущей темы. */
export function cssToken(name: string, fallback: string): string {
  try {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  } catch {
    return fallback;
  }
}

let current: Theme = "light";
const listeners = new Set<(theme: Theme) => void>();

/** Текущая тема (уже применённая). */
export function currentTheme(): Theme {
  return current;
}

/** Подписка на смену темы (холсту для письма нужно перерисоваться другими цветами). Возвращает отписку. */
export function onThemeChange(listener: (theme: Theme) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const paletteListeners = new Set<() => void>();

/** Подписка на смену цветовой схемы (для `useSyncExternalStore`: объёмные значки берут набор картинок по схеме). */
export function subscribePalette(listener: () => void): () => void {
  paletteListeners.add(listener);
  return () => paletteListeners.delete(listener);
}

/** Цветовая схема, применённая к странице сейчас. */
export function currentPalette(): Palette {
  const value = typeof document === "undefined" ? "" : document.documentElement.dataset.palette;
  return PALETTES.includes(value as Palette) ? (value as Palette) : "classic";
}

/** Применяет тему к странице и красит шапку и фон Telegram в цвета приложения. Старые версии Telegram пропускаются. */
export function applyTheme(choice: ThemeChoice = loadThemeChoice(), palette: Palette = loadPalette()): Theme {
  const tg = getTelegram();
  const theme = resolveTheme(choice, tg?.colorScheme, prefersDark());
  const root = document.documentElement;
  root.dataset.theme = theme;
  const paletteChanged = root.dataset.palette !== palette;
  root.dataset.palette = palette;
  if (paletteChanged) for (const listener of paletteListeners) listener();
  root.style.colorScheme = theme;
  const page = cssToken("--color-page", theme === "dark" ? "#0f172a" : "#f8fafc");
  const surface = cssToken("--color-surface", theme === "dark" ? "#1e293b" : "#ffffff");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", surface);
  if (tg) {
    const supports = (version: string) => {
      try {
        return tg.isVersionAtLeast?.(version) ?? false;
      } catch {
        return false;
      }
    };
    try {
      // Цвет шапки Telegram совпадает с шапкой приложения, фон с фоном страницы (видно при прокрутке за край).
      if (supports("6.9")) tg.setHeaderColor?.(surface);
      if (supports("6.1")) tg.setBackgroundColor?.(page);
      if (supports("7.10")) tg.setBottomBarColor?.(page);
    } catch {
      // Метод не поддерживается этой версией Telegram.
    }
  }
  if (theme !== current) {
    current = theme;
    for (const listener of listeners) listener(theme);
  }
  return theme;
}

/** Сохраняет выбор и сразу применяет его. */
export function setThemeChoice(choice: ThemeChoice): Theme {
  saveThemeChoice(choice);
  return applyTheme(choice);
}

/** Сохраняет цветовую схему и сразу применяет её (цвет шапки Telegram тоже меняется). */
export function setPalette(palette: Palette): void {
  savePalette(palette);
  applyTheme(loadThemeChoice(), palette);
}

/**
 * Применяет тему при запуске (до первого кадра, чтобы не мигало) и следит за сменой темы Telegram или устройства:
 * она важна только при выборе «Как в Telegram».
 */
export function initTheme(): void {
  applyTheme();
  const follow = () => {
    if (loadThemeChoice() === "system") applyTheme("system");
  };
  try {
    getTelegram()?.onEvent?.("themeChanged", follow);
  } catch {
    // Событие не поддерживается этой версией Telegram.
  }
  try {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", follow);
  } catch {
    // Старый браузер без addEventListener у MediaQueryList.
  }
}
