// Картинки к сообщениям бота и письма (23.12.2026, docs/REMINDERS.md, «Картинки и письма»): новичку через день после
// «Старт», в пятницу утром, итоги недели в воскресенье, возвращение через 3 и 7 дней. Чистые функции без часов.
import { dayInWeek, popcount, weekIndex } from "./gamification/time";

/**
 * Картинки: файл `apps/web/public/bot/<ключ>.jpg` (1280×720), название для панели. Telegram запоминает картинку по
 * адресу, поэтому новую версию кладите под новым именем.
 */
export const BOT_PICTURES = {
  start: "Рука, שלום",
  help: "Четыре шага, איך",
  enabled: "Будильник, תזכורת",
  repeat: "Повторение, חזרה",
  goal: "Мишень, עוד קצת",
  figure: "Фигуры, קדימה",
  window: "Окно, חלון",
  coffee: "Кофе, קפה",
  welcome: "Росток, מילה",
  friday: "Два дня из трёх, כמעט",
  sunday: "Кубок, כל הכבוד",
  return: "Алфавит, געגועים",
} as const;
export type BotPicture = keyof typeof BOT_PICTURES;
export const BOT_PICTURE_KEYS = Object.keys(BOT_PICTURES) as BotPicture[];

export function isBotPicture(value: unknown): value is BotPicture {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(BOT_PICTURES, value);
}

/** Подпись под фото в Telegram не длиннее 1024 знаков: текст длиннее уходит без картинки. */
export const PHOTO_CAPTION_MAX = 1024;

/** Через сколько дней без занятий приходят письма «возвращение». */
export const RETURN_DAYS = [3, 7] as const;
/** Между первым и вторым письмом не меньше стольких дней (важно для тех, кто пропал задолго до первого письма). */
const RETURN_GAP = RETURN_DAYS[1] - RETURN_DAYS[0];

export interface ReturnState {
  /** Последний день занятий (местный); null или 0: занятий не было. */
  lastDay: number | null;
  /** Сколько писем «возвращение» отправлено и в какой местный день последнее. */
  step: number;
  stepDay: number;
}

/** Сколько писем отправлено с последнего занятия: занятие начинает счёт заново. */
export function returnStep(s: ReturnState): number {
  return s.lastDay && s.lastDay >= s.stepDay ? 0 : s.step;
}

/**
 * Что отправить в обычное время напоминания: ежедневное, письмо «3 дня», письмо «7 дней» или ничего (между письмами
 * и после второго бот молчит до следующего занятия).
 */
export function returnPlan(s: ReturnState, day: number): "daily" | "return3" | "return7" | "silent" {
  if (!s.lastDay || day - s.lastDay < RETURN_DAYS[0]) return "daily";
  const step = returnStep(s);
  if (step === 0) return "return3";
  if (step === 1 && day - s.lastDay >= RETURN_DAYS[1] && day - s.stepDay >= RETURN_GAP) return "return7";
  return "silent";
}

/** Утренние письма недели уходят с 10:00 до 13:00 по часам ученика. */
export const WEEK_LETTER_FROM = 10 * 60;
export const WEEK_LETTER_TO = 13 * 60;
/** Ритм недели: дней занятий, чтобы неделя была ритмичной; письмо в пятницу приходит, когда не хватает одного. */
const FRIDAY_DAYS = 2;

export type WeekLetter = "friday" | "sunday";

/**
 * Положено ли сегодня письмо недели: в пятницу, если на этой неделе 2 дня занятий; в воскресенье, если занятия были
 * на прошлой неделе. Кто сегодня уже занимался, письма не получает.
 */
export function weekLetterFor(s: { lastDay: number | null; weekIdx: number | null; weekDays: number | null }, day: number): WeekLetter | null {
  if (!s.lastDay || s.lastDay === day) return null;
  const days = popcount(s.weekDays ?? 0);
  const weekday = dayInWeek(day);
  if (weekday === 5) return s.weekIdx === weekIndex(day) && days === FRIDAY_DAYS ? "friday" : null;
  if (weekday === 0) return s.weekIdx === weekIndex(day) - 1 && days > 0 ? "sunday" : null;
  return null;
}

/** Письмо новичку: не раньше чем через сутки после «Старт» или первого входа, с 10:00 до 21:00. Давность не ограничена. */
export const WELCOME_AFTER_SECONDS = 86_400;
/** За сколько дней назад искать новых учеников для очереди (давних до 23.12.2026 добавила миграция 0024). */
export const WELCOME_LOOKBACK_SECONDS = 30 * 86_400;
export const WELCOME_FROM = 10 * 60;
export const WELCOME_TO = 21 * 60;
