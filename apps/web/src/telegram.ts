// Минимальные типы Telegram WebApp SDK (скрипт подключён в index.html).
import { launchTargetFrom, type LaunchTarget } from "./lib/launch";
import { watchViewport } from "./lib/viewport";

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  /** Может ли бот писать человеку (нажимал «Старт» или разрешил в приложении). */
  allows_write_to_pm?: boolean;
}

/** Кнопка «назад» в шапке Telegram (она же системная кнопка и свайп назад на телефонах). Есть с версии 6.1. */
export interface TelegramBackButton {
  show: () => void;
  hide: () => void;
  onClick: (callback: () => void) => void;
  offClick: (callback: () => void) => void;
}

export interface TelegramWebApp {
  initData: string;
  /** Платформа приложения Telegram: ios, android, tdesktop, macos, weba, webk и т. д. */
  platform?: string;
  /** Версия Telegram WebApp API, например «8.0» (для отчётов об ошибках). */
  version?: string;
  /** Разобранные данные запуска. В настоящем Telegram есть всегда; необязательное поле защищает от упрощённых имитаций. */
  initDataUnsafe?: { user?: TelegramUser; start_param?: string };
  ready: () => void;
  expand: () => void;
  /** Высота видимой части приложения в последнем устойчивом положении (px). Окно может быть выше: низ за краем экрана. */
  viewportStableHeight?: number;
  BackButton?: TelegramBackButton;
  /** Родной диалог подтверждения (с версии 6.2). */
  showConfirm?: (message: string, callback: (confirmed: boolean) => void) => void;
  /** Спрашивать подтверждение, когда человек закрывает приложение (с версии 6.2). */
  enableClosingConfirmation?: () => void;
  disableClosingConfirmation?: () => void;
  /** Свайп вниз сворачивает или закрывает приложение; эти методы его выключают и включают (с версии 7.7). */
  disableVerticalSwipes?: () => void;
  enableVerticalSwipes?: () => void;
  /** Отклик устройства (с версии 6.1). */
  HapticFeedback?: {
    notificationOccurred: (type: "error" | "success" | "warning") => void;
    impactOccurred: (style: "light" | "medium" | "heavy" | "rigid" | "soft") => void;
  };
  /** Просит разрешение «боту можно писать вам» (с версии 6.9): родной диалог Telegram. */
  requestWriteAccess?: (callback?: (granted: boolean) => void) => void;
  /** Закрывает мини-приложение (после удаления данных). */
  close?: () => void;
  /** Открывает ссылку t.me внутри Telegram (например, выбор чата для «Поделиться»). */
  openTelegramLink?: (url: string) => void;
  /** Схема оформления Telegram: светлая или тёмная (для темы «Как в Telegram»). */
  colorScheme?: "light" | "dark";
  /** Проверка версии Telegram WebApp API (с версии 6.0). */
  isVersionAtLeast?: (version: string) => boolean;
  /** Цвет шапки Telegram (произвольный цвет с версии 6.9). */
  setHeaderColor?: (color: string) => void;
  /** Цвет фона окна Telegram (с версии 6.1). */
  setBackgroundColor?: (color: string) => void;
  /** Цвет нижней панели (с версии 7.10). */
  setBottomBarColor?: (color: string) => void;
  /** Акселерометр (с версии 8.0): значения в м/с² вместе с тяжестью; события `accelerometerChanged` и `accelerometerFailed`. */
  Accelerometer?: {
    x: number;
    y: number;
    z: number;
    isStarted: boolean;
    start: (params?: { refresh_rate?: number }, callback?: (started: boolean) => void) => void;
    stop: (callback?: (stopped: boolean) => void) => void;
  };
  /** События Telegram: смена темы (`themeChanged`), безопасной зоны (`safeAreaChanged`, `contentSafeAreaChanged`). */
  onEvent?: (event: string, handler: () => void) => void;
  offEvent?: (event: string, handler: () => void) => void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

/** Возвращает WebApp, если приложение открыто внутри Telegram, иначе null. */
export function getTelegram(): TelegramWebApp | null {
  return window.Telegram?.WebApp ?? null;
}

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

/** Куда открыть приложение при первом запуске (сейчас особая цель одна: скрытый экран записи шаблонов букв). */
export function launchTarget(): LaunchTarget {
  return launchTargetFrom({
    startParam: getTelegram()?.initDataUnsafe?.start_param,
    hash: location.hash,
    search: location.search,
    allowDev: import.meta.env.DEV || LOCAL_HOSTS.includes(location.hostname),
  });
}

/** Telegram id текущего пользователя: нужен экрану записи, чтобы показать, какой id внести в секрет. */
export function currentUserId(): number | null {
  const fromTelegram = getTelegram()?.initDataUnsafe?.user?.id;
  if (fromTelegram) return fromTelegram;
  const match = /^dev (\d{1,15}):/.exec(authHeader() ?? "");
  return match ? Number(match[1]) : null;
}

/** Сообщает Telegram, что приложение загружено, и раскрывает его на весь экран. */
export function initTelegram(): void {
  const tg = getTelegram();
  if (!tg) return;
  tg.ready();
  tg.expand();
  // Низ окна может быть за краем экрана (iPad): отступ под содержимым растёт на спрятанную высоту (lib/viewport.ts).
  watchViewport(tg);
}

/**
 * Заголовок авторизации для API.
 * В Telegram это подписанные данные запуска. На локальной машине (без Telegram) подставляется
 * тестовый пользователь, номер можно задать в адресе: ?dev=1002, имя: &devname=Аня. В остальных случаях null.
 */
export function authHeader(): string | null {
  const initData = getTelegram()?.initData;
  if (initData) return `tma ${initData}`;
  if (import.meta.env.DEV || LOCAL_HOSTS.includes(location.hostname)) {
    const params = new URLSearchParams(location.search);
    const id = params.get("dev") ?? "1001";
    // ?devname=Аня — имя тестового ученика (снимки новинок, tools/news-shots); в заголовке оно закодировано.
    const name = params.get("devname")?.trim().slice(0, 20) || "Tester";
    return `dev ${/^\d{1,15}$/.test(id) ? id : "1001"}:${encodeURIComponent(name)}`;
  }
  return null;
}

/**
 * Спрашивает подтверждение. В Telegram это родной диалог, а если он не поддерживается (старая версия)
 * или приложение открыто вне Telegram, обычный `confirm`.
 */
export function confirmAction(message: string): Promise<boolean> {
  const tg = getTelegram();
  if (tg?.showConfirm) {
    return new Promise((resolve) => {
      try {
        tg.showConfirm?.(message, (confirmed) => resolve(confirmed));
      } catch {
        resolve(window.confirm(message));
      }
    });
  }
  return Promise.resolve(window.confirm(message));
}

/** Сколько экранов сейчас просят выключить свайп вниз (холст «пиши» может смениться новым до ухода старого). */
let swipeLocks = 0;

/**
 * Выключает свайп вниз Telegram, пока на экране холст для рисования: иначе движение пальца вниз по холсту тянет
 * и сворачивает окно приложения. Возвращает функцию, которая снимает запрет. Старые версии молча пропускаются.
 */
export function lockVerticalSwipes(): () => void {
  swipeLocks += 1;
  if (swipeLocks === 1) applyVerticalSwipes(false);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    swipeLocks -= 1;
    if (swipeLocks === 0) applyVerticalSwipes(true);
  };
}

function applyVerticalSwipes(enabled: boolean): void {
  try {
    const tg = getTelegram();
    if (!tg?.isVersionAtLeast?.("7.7")) return;
    if (enabled) tg.enableVerticalSwipes?.();
    else tg.disableVerticalSwipes?.();
  } catch {
    // Метод не поддерживается этой версией Telegram.
  }
}

/** Включает или выключает вопрос «закрыть приложение?» (например, пока идёт викторина). Старые версии молча пропускаются. */
export function setClosingConfirmation(enabled: boolean): void {
  try {
    const tg = getTelegram();
    if (enabled) tg?.enableClosingConfirmation?.();
    else tg?.disableClosingConfirmation?.();
  } catch {
    // Метод не поддерживается этой версией Telegram.
  }
}
