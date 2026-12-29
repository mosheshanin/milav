// Таймер напоминаний: один Durable Object с будильником (alarm) раз в 10 минут вызывает runDueReminders.
//
// Почему не cron: на бесплатном тарифе расписаний 5 на весь аккаунт Cloudflare, а в аккаунте есть и другие проекты.
// Будильник Durable Object бесплатен (SQLite-хранилище, лимиты docs/DEPLOY.md), каждый setAlarm это одна запись строки.
// Заводит таймер ensure(): его вызывает Worker при включении напоминаний и когда приложение открывает владелец.
// Он же рассылает статью «Что нового» частями (newsBroadcast.ts): пока очередь не пуста, срабатывает раз в минуту;
// kick() будит его сразу после запуска рассылки в панели.
import { DurableObject } from "cloudflare:workers";
import { runWeekLetters, runWelcomeLetters } from "./botLetters";
import type { Bindings } from "./env";
import { FETCH_BUDGET, runNewsBroadcast } from "./newsBroadcast";
import { runDueReminders } from "./reminders";
import { describeError, logError, logEvent } from "./telemetry";
import { finalizeWeeks } from "./weekAwards";

/** Шаг таймера. Время напоминаний кратно 5 минутам, так что опоздание не больше 10 минут. */
export const TICK_MS = 10 * 60_000;

/** Следующее срабатывание: ближайшая граница 10 минут (в 20:00, 20:10, ...), строго позже `nowMs`. */
export const nextTick = (nowMs: number) => (Math.floor(nowMs / TICK_MS) + 1) * TICK_MS;

export class ReminderScheduler extends DurableObject<Bindings> {
  /** Заводит будильник, если его нет, и запоминает адрес приложения для кнопки «Продолжить». */
  async ensure(origin: string): Promise<void> {
    if ((await this.ctx.storage.get<string>("origin")) !== origin) await this.ctx.storage.put("origin", origin);
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(nextTick(Date.now()));
  }

  /** Срабатывает через секунду (если раньше не заведён): так рассылка, начатая в панели, не ждёт десятиминутки. */
  async kick(origin: string): Promise<void> {
    if ((await this.ctx.storage.get<string>("origin")) !== origin) await this.ctx.storage.put("origin", origin);
    const soon = Date.now() + 1000;
    const alarm = await this.ctx.storage.getAlarm();
    if (alarm === null || alarm > soon) await this.ctx.storage.setAlarm(soon);
  }

  async alarm(): Promise<void> {
    const origin = (await this.ctx.storage.get<string>("origin")) ?? "";
    let fetches = 0;
    let newsAt: number | null = null;
    try {
      // Призёры прошлой недели таблицы: раз в неделю, в остальные запуски ничего не делает.
      const awarded = await finalizeWeeks(this.env.DB, Math.floor(Date.now() / 1000));
      if (awarded > 0) logEvent("week_awards", { awarded });
    } catch (err) {
      logError("week_awards_error", describeError(err));
    }
    try {
      const summary = await runDueReminders(this.env, Date.now(), `${origin}/`);
      if (summary.due > 0) logEvent("reminder_run", { ...summary });
      fetches = summary.sent + summary.blocked + summary.retry;
      // Telegram попросил подождать: письма уйдут следующим запуском.
      if (summary.retry === 0) {
        for (const run of [runWeekLetters, runWelcomeLetters]) {
          const letters = await run(this.env, Date.now(), `${origin}/`);
          if (letters.sent + letters.held + letters.blocked + letters.skipped > 0 || letters.retry) logEvent("letters_run", { kind: run === runWeekLetters ? "week" : "welcome", ...letters });
          fetches += letters.fetches;
          if (letters.retry) break;
        }
      }
    } catch (err) {
      logError("reminder_run_error", describeError(err));
      fetches = FETCH_BUDGET; // неизвестно, сколько запросов ушло: статьи подождут следующего запуска
    }
    try {
      // Статья «Что нового»: остаток предела внешних запросов после напоминаний.
      const news = await runNewsBroadcast(this.env, Date.now(), `${origin}/`, FETCH_BUDGET - fetches);
      if (news.fetches + news.held + news.off + news.waiting > 0) logEvent("news_run", { ...news });
      newsAt = news.active ? news.nextAt : null;
    } catch (err) {
      logError("news_run_error", describeError(err));
      newsAt = Date.now() + 60_000;
    } finally {
      // Следующий запуск заводится всегда, даже после ошибки: иначе напоминания остановились бы навсегда.
      const tick = nextTick(Date.now());
      await this.ctx.storage.setAlarm(newsAt !== null && newsAt < tick ? newsAt : tick);
    }
  }
}
