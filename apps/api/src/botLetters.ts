// Письма бота (docs/REMINDERS.md, «Картинки и письма»): новичку через день после «Старт» или первого входа и утренние письма недели
// (пятница, воскресенье). Письма «возвращение» уходят в обычное время напоминания (reminders.ts, runDueReminders).
// Вызывает таймер (scheduler.ts) раз в 10 минут. Выключатель: панель → «Письма бота» (botLetters).
import {
  DEFAULT_TZ,
  WEEK_LETTER_FROM,
  WEEK_LETTER_TO,
  WELCOME_AFTER_SECONDS,
  WELCOME_FROM,
  WELCOME_LOOKBACK_SECONDS,
  WELCOME_TO,
  dayInWeek,
  featureOn,
  inReminderControl,
  isShabbat,
  localDayMinute,
  popcount,
  returnStep,
  weekLetterFor,
  type AppConfig,
  type BotPicture,
  type FeatureMode,
  type WeekLetter,
} from "@milav/shared";
import { loadConfig, staffOf } from "./admin";
import { botText, cleanName, letterKeyboard, loadBotTexts } from "./botTexts";
import type { Bindings } from "./env";
import { sendLogStatement, sendMarkStatement, sendMarkUpsertStatement } from "./reminderSends";
import { reminderSettings, sendToUser } from "./reminders";
import { logEvent } from "./telemetry";

/** Сколько писем каждого вида отправлять за один запуск таймера. */
export const LETTER_BATCH = 150;

/** Включено ли для этого человека (выключатель «выкл. / команда / все»). */
export async function modeOn(env: Bindings, mode: FeatureMode, userId: number): Promise<boolean> {
  return mode === "team" ? featureOn(mode, await staffOf(env, userId)) : mode === "all";
}

/** Адрес картинки для Telegram или undefined: картинки выключены или приложение не на https (локальный запуск). */
export async function pictureFor(env: Bindings, config: AppConfig, userId: number, picture: BotPicture | null, appUrl: string): Promise<string | undefined> {
  if (!picture || !appUrl.startsWith("https://") || !(await modeOn(env, config.botPictures, userId))) return undefined;
  return `${appUrl}bot/${picture}.jpg`;
}

/** Человек нажал «Старт»: запоминаем первый раз. Повторный /start ничего не меняет. */
export async function noteBotStart(db: D1Database, userId: number, firstName: string | undefined, now: number): Promise<void> {
  await db.prepare("INSERT OR IGNORE INTO bot_starts (user_id, first_name, started_at) VALUES (?, ?, ?)").bind(userId, cleanName(firstName), now).run();
}

export interface LettersSummary {
  sent: number;
  held: number;
  skipped: number;
  blocked: number;
  /** Обращений к Telegram: остаток предела достаётся статьям «Что нового». */
  fetches: number;
  retry: boolean;
}

const emptySummary = (): LettersSummary => ({ sent: 0, held: 0, skipped: 0, blocked: 0, fetches: 0, retry: false });

interface WelcomeRow {
  user_id: number;
  first_name: string | null;
  started_at: number;
  tz: string | null;
  done: number;
  news_off: number | null;
  enabled: number | null;
  blocked: number | null;
  send_at: number | null;
}

/** Письмо новичку: сутки после «Старт» или первого входа в приложение, ни одного слова или буквы, напоминания не включены. Один раз. */
export async function runWelcomeLetters(env: Bindings, nowMs: number, appUrl: string): Promise<LettersSummary> {
  const summary = emptySummary();
  const config = await loadConfig(env);
  if (config.botLetters === "off") return summary;
  const now = Math.floor(nowMs / 1000);
  // Кто открыл приложение, но «Старт» не нажимал: в очередь по дате первого входа (индекс idx_users_created). Писать
  // такому человеку Telegram разрешает не всегда; если нельзя, строка закрывается как blocked и попыток больше нет.
  const sqlTime = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 19).replace("T", " ");
  await env.DB
    .prepare(
      `INSERT OR IGNORE INTO bot_starts (user_id, first_name, started_at)
       SELECT id, substr(first_name, 1, 32), unixepoch(created_at) FROM users WHERE created_at >= ? AND created_at <= ?`,
    )
    .bind(sqlTime(now - WELCOME_LOOKBACK_SECONDS), sqlTime(now - WELCOME_AFTER_SECONDS))
    .run();
  const { results } = await env.DB
    .prepare(
      `SELECT b.user_id, b.first_name, b.started_at, s.tz, COALESCE(s.words_done, 0) + COALESCE(s.letters_done, 0) AS done, s.news_off,
              r.enabled, r.blocked, r.send_at
       FROM bot_starts b LEFT JOIN user_stats s ON s.user_id = b.user_id LEFT JOIN reminders r ON r.user_id = b.user_id
       WHERE b.state = 'wait' AND b.started_at <= ? ORDER BY b.started_at DESC LIMIT ?`,
    )
    .bind(now - WELCOME_AFTER_SECONDS, LETTER_BATCH)
    .all<WelcomeRow>();
  const settings = reminderSettings(config);
  const texts = await loadBotTexts(env.DB);
  const updates: D1PreparedStatement[] = [];
  const close = (userId: number, state: "sent" | "skip" | "blocked") =>
    updates.push(env.DB.prepare("UPDATE bot_starts SET state = ?, first_name = NULL WHERE user_id = ?").bind(state, userId));

  for (const row of results) {
    if (row.done > 0 || row.enabled || row.blocked || row.news_off) {
      summary.skipped++;
      close(row.user_id, "skip");
      continue;
    }
    const local = localDayMinute(row.tz ?? DEFAULT_TZ, nowMs);
    if (local.minute < WELCOME_FROM || local.minute >= WELCOME_TO || isShabbat(local.day, local.minute, settings.shabbatFrom)) continue;
    // Сегодня уже приходила статья «Что нового»: письмо подождёт до завтра.
    if (row.send_at && localDayMinute(row.tz ?? DEFAULT_TZ, row.send_at * 1000).day === local.day) continue;
    if (!(await modeOn(env, config.botLetters, row.user_id))) continue;
    const text = botText(texts, "letter.welcome", { имя: cleanName(row.first_name ?? "") || "Друг" });
    const picture = await pictureFor(env, config, row.user_id, "welcome", appUrl);
    summary.fetches++;
    const result = await sendToUser(env, row.user_id, text, letterKeyboard(texts, appUrl, "welcome"), picture);
    if (result === "sent") {
      summary.sent++;
      close(row.user_id, "sent");
      updates.push(sendLogStatement(env.DB, row.user_id, null, "welcome", now), sendMarkUpsertStatement(env.DB, row.user_id, now, settings.defaultMinute));
      logEvent("letter_sent", { uid: row.user_id, kind: "welcome" });
    } else if (result === "blocked") {
      summary.blocked++;
      close(row.user_id, "blocked");
    } else {
      summary.retry = result === "retry";
      break;
    }
  }
  if (updates.length > 0) await env.DB.batch(updates);
  return summary;
}

interface WeekRow {
  user_id: number;
  first_name: string | null;
  tz: string | null;
  skip_day: number;
  send_at: number;
  letter_day: number;
  return_step: number;
  return_day: number;
  last_day: number | null;
  week_idx: number | null;
  week_days: number | null;
  week_words: number | null;
}

/** Подстановки письма недели. */
export function weekLetterText(texts: Awaited<ReturnType<typeof loadBotTexts>>, letter: WeekLetter, row: Pick<WeekRow, "first_name" | "week_days" | "week_words">): string {
  return botText(texts, `letter.${letter}`, {
    имя: cleanName(row.first_name ?? "") || "Друг",
    слов_за_неделю: String(row.week_words ?? 0),
    дней_на_неделе: String(popcount(row.week_days ?? 0)),
  });
}

/** Утренние письма недели подписчикам напоминаний: пятница и воскресенье, с 10:00 до 13:00 по часам ученика. */
export async function runWeekLetters(env: Bindings, nowMs: number, appUrl: string): Promise<LettersSummary> {
  const summary = emptySummary();
  const config = await loadConfig(env);
  if (config.botLetters === "off" || config.reminders === "off") return summary;
  const now = Math.floor(nowMs / 1000);
  // Сначала часовые пояса, где сейчас утро пятницы или воскресенья: в остальное время учеников не читаем.
  const { results: zones } = await env.DB.prepare(
    "SELECT DISTINCT COALESCE(s.tz, ?) AS tz FROM reminders r JOIN user_stats s ON s.user_id = r.user_id WHERE r.enabled = 1",
  ).bind(DEFAULT_TZ).all<{ tz: string }>();
  const settings = reminderSettings(config);
  const texts = await loadBotTexts(env.DB);
  const updates: D1PreparedStatement[] = [];

  outer: for (const { tz } of zones) {
    const local = localDayMinute(tz, nowMs);
    const weekday = dayInWeek(local.day);
    if ((weekday !== 5 && weekday !== 0) || local.minute < WEEK_LETTER_FROM || local.minute >= WEEK_LETTER_TO) continue;
    if (isShabbat(local.day, local.minute, settings.shabbatFrom)) continue;
    const { results } = await env.DB
      .prepare(
        `SELECT r.user_id, u.first_name, s.tz, r.skip_day, r.send_at, r.letter_day, r.return_step, r.return_day,
                s.last_day, s.week_idx, s.week_days, s.week_words
         FROM reminders r JOIN user_stats s ON s.user_id = r.user_id LEFT JOIN users u ON u.id = r.user_id
         WHERE r.enabled = 1 AND COALESCE(s.tz, ?1) = ?2 AND r.letter_day < ?3 AND r.skip_day <> ?3 AND s.last_day >= ?3 - 13 AND s.last_day < ?3`,
      )
      .bind(DEFAULT_TZ, tz, local.day)
      .all<WeekRow>();
    for (const row of results) {
      const letter = weekLetterFor({ lastDay: row.last_day, weekIdx: row.week_idx, weekDays: row.week_days }, local.day);
      if (!letter || returnStep({ lastDay: row.last_day, step: row.return_step, stepDay: row.return_day }) > 0) continue;
      // Сегодня бот уже писал (напоминание в 8:00, статья «Что нового»): второго сообщения не шлём.
      if (row.send_at && localDayMinute(tz, row.send_at * 1000).day === local.day) continue;
      if (!(await modeOn(env, config.botLetters, row.user_id)) || !(await modeOn(env, config.reminders, row.user_id))) continue;
      const mark = () => updates.push(env.DB.prepare("UPDATE reminders SET letter_day = ? WHERE user_id = ?").bind(local.day, row.user_id));
      if (inReminderControl(row.user_id, local.day, config.reminderControl) && !(await staffOf(env, row.user_id))) {
        summary.held++;
        mark();
        updates.push(sendLogStatement(env.DB, row.user_id, null, "control", now), sendMarkStatement(env.DB, row.user_id, now));
        continue;
      }
      if (summary.fetches >= LETTER_BATCH) break outer;
      const picture = await pictureFor(env, config, row.user_id, letter, appUrl);
      summary.fetches++;
      const result = await sendToUser(env, row.user_id, weekLetterText(texts, letter, row), letterKeyboard(texts, appUrl, letter), picture);
      if (result === "sent") {
        summary.sent++;
        mark();
        updates.push(sendLogStatement(env.DB, row.user_id, null, letter, now), sendMarkStatement(env.DB, row.user_id, now));
        logEvent("letter_sent", { uid: row.user_id, kind: letter });
      } else if (result === "blocked") {
        summary.blocked++;
        updates.push(env.DB.prepare("UPDATE reminders SET enabled = 0, blocked = 1, next_at = NULL WHERE user_id = ?").bind(row.user_id));
        logEvent("reminder_blocked", { uid: row.user_id, where: "letter" });
      } else {
        summary.retry = result === "retry";
        break outer;
      }
    }
  }
  if (updates.length > 0) await env.DB.batch(updates);
  return summary;
}
