// «Что нового», этап 4 (docs/NEWS.md): рассылка статьи-дайджеста ученикам в личный чат с ботом.
//
// Как устроено:
// - Владелец нажимает в панели «Разослать ученикам»: появляется строка news_broadcasts и очередь news_deliveries —
//   все ученики, кроме выключивших «Новости о приложении». Одновременно идёт одна рассылка.
// - Таймер напоминаний (scheduler.ts) на каждом срабатывании вызывает runNewsBroadcast: она берёт из очереди тех,
//   кому пора, и шлёт статью частями. Пока очередь не пуста, таймер срабатывает раз в минуту.
// - Тариф Workers платный (с 03.12.2026 код рассчитан на него): за один запуск до 10 000 внешних запросов и до 1000
//   запросов к D1 (https://developers.cloudflare.com/workers/platform/limits/, сверено 03.12.2026). Напоминания и
//   статьи вместе укладываются в FETCH_BUDGET, статей за запуск не больше NEWS_SEND_BATCH.
// - Пишем днём (10:00–21:00) и не в шаббат по часам ученика; кому сейчас нельзя, ждёт в очереди своего утра.
// - Контрольная группа (процент как у напоминаний) статью не получает; в журнал рассылок reminder_sends идут строки
//   `news` и `news_control`, чтобы видеть, возвращает ли статья учеников.
// - Когда очередь пуста, новинки отмечаются «Разослали в боте» сами, запись в журнал панели.
import {
  NEWS,
  NEWS_OFF_CALLBACK,
  LAUNCH_FROM_NEWS,
  DEFAULT_TZ,
  buildNewsDigest,
  digestFits,
  inNewsControl,
  localDayMinute,
  newsById,
  newsForBot,
  newsQuietWait,
  parseBroadcastRequest,
  type AdminNewsBroadcastResponse,
  type NewsBroadcastInfo,
  type NewsBroadcastState,
  type NewsMediaIndex,
  type NewsStatus,
  type BotTexts,
  type RichBlock,
} from "@milav/shared";
import mediaIndex from "../../../packages/shared/src/newsMedia.json";
import { adminRoutes, loadConfig, logStatement, staffOf } from "./admin";
import { appOrigin } from "./appUrl";
import { parseJson, readBodyLimited } from "./body";
import { botText, loadBotTexts } from "./botTexts";
import { callTelegram } from "./channelPost";
import type { Bindings } from "./env";
import { reminderSettings, telegramFetchFn, type CallbackQuery } from "./reminders";
import { sendLogStatement, sendMarkUpsertStatement } from "./reminderSends";
import { describeError, logError, logEvent, logWarn } from "./telemetry";

/**
 * Запросов к Telegram за запуск таймера: напоминания (до SEND_BATCH 300) и статьи вместе. 03.12.2026: 45 → 600
 * (предел платного тарифа 10 000; на бесплатном 50, тогда вернуть 45). Чтобы статья дошла и в 20:00, когда уходят
 * напоминания, запас больше SEND_BATCH на NEWS_SEND_BATCH.
 */
export const FETCH_BUDGET = 600;
/**
 * Статей за один запуск (раз в минуту, пока очередь не пуста), даже если напоминаний не было. 03.12.2026: 40 → 200,
 * то есть до 12 000 учеников в час (было 2400). По одной, около 5 в секунду: ниже предела Telegram.
 */
export const NEWS_SEND_BATCH = 200;
/** Сколько строк очереди смотреть за запуск (ночные и выключившие не тратят запросов к Telegram). Было 120. */
export const NEWS_PICK = 600;
/** После стольких временных ошибок у одного ученика он считается «не дошло». */
export const NEWS_MAX_ATTEMPTS = 3;
/** Пауза перед повтором после временной ошибки (сеть, 429, 5xx). */
export const NEWS_RETRY_SECONDS = 5 * 60;
/** Пока очередь не пуста, таймер срабатывает не реже, чем раз в столько. */
export const NEWS_STEP_MS = 60_000;

const MEDIA = mediaIndex as NewsMediaIndex;
const nowSeconds = () => Math.floor(Date.now() / 1000);

// ---- Статья и кнопки ----

/** Статья из новинок `ids` (порядок по каталогу) со снимками с `origin` (без слеша на конце). */
export function broadcastDigest(ids: readonly string[], origin: string) {
  const wanted = new Set(ids);
  return buildNewsDigest(
    NEWS.filter((n) => wanted.has(n.id)).map((n) => ({ ...n, media: MEDIA[n.id] ?? [] })),
    origin,
  );
}

/** Кнопки под статьёй в чате с ботом: «Открыть Milav» (web_app, метка ?from=news) и «Не присылать новости». */
export function newsKeyboard(texts: BotTexts, appUrl: string) {
  return {
    inline_keyboard: [
      [{ text: botText(texts, "news.open"), web_app: { url: `${appUrl}?from=${LAUNCH_FROM_NEWS}` } }],
      [{ text: botText(texts, "news.off"), callback_data: NEWS_OFF_CALLBACK }],
    ],
  };
}

/**
 * sent — дошло; blocked — бот не может написать этому ученику; retry — временная ошибка (сеть, 429, 5xx), повторим
 * позже; fatal — Telegram не принимает саму статью (тогда не примет никому): рассылка останавливается.
 */
export type RichSendResult = { result: "sent" | "blocked" | "retry" | "fatal"; description?: string };

export async function sendRichToUser(token: string, chatId: number, blocks: RichBlock[], keyboard: unknown): Promise<RichSendResult> {
  try {
    const res = await telegramFetchFn()(`https://api.telegram.org/bot${token}/sendRichMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, rich_message: { blocks }, reply_markup: keyboard }),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; error_code?: number; description?: string } | null;
    if (data?.ok) return { result: "sent" };
    const code = data?.error_code ?? res.status;
    const description = (data?.description ?? "").slice(0, 160);
    const d = description.toLowerCase();
    if (code === 403 || (code === 400 && /chat not found|user is deactivated|peer_id_invalid/.test(d))) return { result: "blocked", description };
    logWarn("news_send_error", { code, description });
    if (code === 429 || code >= 500) return { result: "retry", description };
    return { result: "fatal", description: description || `HTTP ${code}` };
  } catch (err) {
    logWarn("news_send_error", describeError(err));
    return { result: "retry", description: "нет связи с Telegram" };
  }
}

// ---- Состояние для панели ----

interface BroadcastRow {
  id: number;
  news_ids: string;
  state: NewsBroadcastState;
  created_by: number;
  created_at: number;
  finished_at: number | null;
  last_error: string | null;
}

const idsOf = (row: BroadcastRow): string[] => {
  const parsed = parseJson<unknown>(new TextEncoder().encode(row.news_ids));
  return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
};

/** Сколько учеников получат статью, если начать сейчас: все, кроме выключивших новости. */
const AUDIENCE_FROM = "FROM users u LEFT JOIN user_stats s ON s.user_id = u.id WHERE COALESCE(s.news_off, 0) = 0";

export async function broadcastInfo(db: D1Database, row: BroadcastRow, now: number): Promise<NewsBroadcastInfo> {
  const { results } = await db
    .prepare(
      `SELECT status, COUNT(*) AS n, SUM(CASE WHEN status = 'pending' AND not_before > ? THEN 1 ELSE 0 END) AS waiting
       FROM news_deliveries WHERE broadcast_id = ? GROUP BY status`,
    )
    .bind(now, row.id)
    .all<{ status: string; n: number; waiting: number | null }>();
  const count = (status: string) => Number(results.find((r) => r.status === status)?.n ?? 0);
  return {
    id: row.id,
    state: row.state,
    ids: idsOf(row),
    createdAt: row.created_at,
    createdBy: row.created_by,
    finishedAt: row.finished_at,
    total: results.reduce((sum, r) => sum + Number(r.n), 0),
    sent: count("sent"),
    blocked: count("blocked"),
    held: count("held"),
    off: count("off"),
    failed: count("failed"),
    pending: count("pending"),
    waiting: Number(results.find((r) => r.status === "pending")?.waiting ?? 0),
    lastError: row.last_error,
  };
}

async function latestBroadcast(db: D1Database): Promise<BroadcastRow | null> {
  return db.prepare("SELECT * FROM news_broadcasts ORDER BY id DESC LIMIT 1").first<BroadcastRow>();
}

async function broadcastState(db: D1Database, now: number): Promise<AdminNewsBroadcastResponse> {
  const [row, audience] = await Promise.all([latestBroadcast(db), db.prepare(`SELECT COUNT(*) AS n ${AUDIENCE_FROM}`).first<{ n: number }>()]);
  return { broadcast: row ? await broadcastInfo(db, row, now) : null, audience: Number(audience?.n ?? 0) };
}

// ---- Отправка частями (таймер) ----

export interface NewsRunSummary {
  /** Есть идущая рассылка (после этого запуска). */
  active: boolean;
  /** Когда запустить снова (мс), если рассылка идёт. */
  nextAt: number | null;
  sent: number;
  blocked: number;
  held: number;
  off: number;
  waiting: number;
  failed: number;
  /** Обращений к Telegram за запуск. */
  fetches: number;
}

interface DueRow {
  user_id: number;
  attempts: number;
  tz: string | null;
  off: number;
}

/** Рассылка закончена: отметки «Разослали в боте» у новинок статьи и строка в журнале панели. */
async function finishBroadcast(env: Bindings, row: BroadcastRow, now: number): Promise<void> {
  const done = await env.DB.prepare("UPDATE news_broadcasts SET state = 'done', finished_at = ? WHERE id = ? AND state = 'running'").bind(now, row.id).run();
  if (!done.meta?.changes) return;
  const info = await broadcastInfo(env.DB, { ...row, state: "done", finished_at: now }, now);
  await env.DB.batch([
    ...info.ids.map((id) =>
      env.DB
        .prepare(
          `INSERT INTO news_status (news_id, channel_at, channel_url, bot_at, skipped, updated_by, updated_at)
           VALUES (?1, NULL, NULL, ?2, 0, ?3, ?2)
           ON CONFLICT (news_id) DO UPDATE SET bot_at = excluded.bot_at, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
        )
        .bind(id, now, row.created_by),
    ),
    logStatement(env.DB, row.created_by, "news.broadcast.done", String(row.id), undefined, countsOf(info), now),
  ]);
  logEvent("news_broadcast_done", { id: row.id, ...countsOf(info) });
}

const countsOf = (i: NewsBroadcastInfo) => ({ total: i.total, sent: i.sent, blocked: i.blocked, held: i.held, off: i.off, failed: i.failed });

/**
 * Шлёт статью тем, кому пора, не больше `budget` обращений к Telegram. Вызывает таймер (scheduler.ts) после напоминаний.
 * `appUrl` — адрес приложения со слешем на конце (кнопка «Открыть Milav» и снимки статьи).
 */
export async function runNewsBroadcast(env: Bindings, nowMs: number, appUrl: string, budget: number): Promise<NewsRunSummary> {
  const summary: NewsRunSummary = { active: false, nextAt: null, sent: 0, blocked: 0, held: 0, off: 0, waiting: 0, failed: 0, fetches: 0 };
  const row = await env.DB.prepare("SELECT * FROM news_broadcasts WHERE state = 'running' ORDER BY id LIMIT 1").first<BroadcastRow>();
  if (!row) return summary;
  const now = Math.floor(nowMs / 1000);
  const token = env.BOT_TOKEN;
  summary.active = true;
  if (!token) {
    summary.nextAt = nowMs + 10 * NEWS_STEP_MS;
    return summary;
  }

  const { results: due } = await env.DB
    .prepare(
      `SELECT d.user_id, d.attempts, s.tz, COALESCE(s.news_off, 0) AS off
       FROM news_deliveries d LEFT JOIN user_stats s ON s.user_id = d.user_id
       WHERE d.broadcast_id = ? AND d.status = 'pending' AND d.not_before <= ?
       ORDER BY d.not_before, d.user_id LIMIT ?`,
    )
    .bind(row.id, now, NEWS_PICK)
    .all<DueRow>();

  const updates: D1PreparedStatement[] = [];
  const setStatus = (userId: number, status: string) =>
    updates.push(env.DB.prepare("UPDATE news_deliveries SET status = ?, done_at = ? WHERE broadcast_id = ? AND user_id = ?").bind(status, now, row.id, userId));
  let lastError: string | null = null;
  let stop = false;

  if (due.length > 0) {
    const config = await loadConfig(env);
    const settings = reminderSettings(config);
    const texts = await loadBotTexts(env.DB);
    const keyboard = newsKeyboard(texts, appUrl);
    const blocks = broadcastDigest(idsOf(row), appUrl.replace(/\/$/, "")).blocks;
    const limit = Math.max(0, Math.min(NEWS_SEND_BATCH, budget));

    for (const d of due) {
      if (stop) break;
      if (d.off) {
        summary.off++;
        setStatus(d.user_id, "off");
        continue;
      }
      const local = localDayMinute(d.tz ?? DEFAULT_TZ, nowMs);
      const wait = newsQuietWait(local.day, local.minute, settings.shabbatFrom);
      if (wait > 0) {
        summary.waiting++;
        updates.push(env.DB.prepare("UPDATE news_deliveries SET not_before = ? WHERE broadcast_id = ? AND user_id = ?").bind(now + wait * 60, row.id, d.user_id));
        continue;
      }
      if (inNewsControl(d.user_id, row.id, config.reminderControl) && !(await staffOf(env, d.user_id))) {
        summary.held++;
        setStatus(d.user_id, "held");
        updates.push(sendLogStatement(env.DB, d.user_id, null, "news_control", now), sendMarkUpsertStatement(env.DB, d.user_id, now, settings.defaultMinute));
        continue;
      }
      if (summary.fetches >= limit) break; // остальных возьмёт следующий запуск через минуту

      summary.fetches++;
      const sent = await sendRichToUser(token, d.user_id, blocks, keyboard);
      if (sent.result === "sent") {
        summary.sent++;
        setStatus(d.user_id, "sent");
        updates.push(sendLogStatement(env.DB, d.user_id, null, "news", now), sendMarkUpsertStatement(env.DB, d.user_id, now, settings.defaultMinute));
      } else if (sent.result === "blocked") {
        summary.blocked++;
        setStatus(d.user_id, "blocked");
      } else if (sent.result === "retry") {
        lastError = sent.description ?? null;
        if (d.attempts + 1 >= NEWS_MAX_ATTEMPTS) {
          summary.failed++;
          updates.push(
            env.DB.prepare("UPDATE news_deliveries SET status = 'failed', attempts = attempts + 1, done_at = ? WHERE broadcast_id = ? AND user_id = ?").bind(now, row.id, d.user_id),
          );
        } else {
          updates.push(
            env.DB
              .prepare("UPDATE news_deliveries SET attempts = attempts + 1, not_before = ? WHERE broadcast_id = ? AND user_id = ?")
              .bind(now + NEWS_RETRY_SECONDS, row.id, d.user_id),
          );
        }
        stop = true; // Telegram просит подождать или недоступен: остальных возьмёт следующий запуск
      } else {
        // Telegram не принимает саму статью: она не дойдёт никому, рассылка останавливается, ошибка видна в панели.
        lastError = sent.description ?? null;
        updates.push(
          env.DB.prepare("UPDATE news_broadcasts SET state = 'stopped', finished_at = ? WHERE id = ? AND state = 'running'").bind(now, row.id),
          logStatement(env.DB, row.created_by, "news.broadcast.error", String(row.id), undefined, { error: lastError }, now),
        );
        logError("news_broadcast_error", { id: row.id, description: lastError ?? "" });
        summary.active = false;
        stop = true;
      }
    }
  }
  if (lastError !== null) updates.push(env.DB.prepare("UPDATE news_broadcasts SET last_error = ? WHERE id = ?").bind(lastError, row.id));
  if (updates.length > 0) await env.DB.batch(updates);
  if (!summary.active) return summary;

  // Когда снова: через минуту, если кому-то уже пора, иначе к самому раннему утру; очередь пуста — рассылка закончена.
  const next = await env.DB
    .prepare("SELECT MIN(not_before) AS at FROM news_deliveries WHERE broadcast_id = ? AND status = 'pending'")
    .bind(row.id)
    .first<{ at: number | null }>();
  if (next?.at === null || next?.at === undefined) {
    await finishBroadcast(env, row, now);
    summary.active = false;
    return summary;
  }
  summary.nextAt = Math.max(next.at * 1000, nowMs + NEWS_STEP_MS);
  return summary;
}

// ---- Таймер ----

/**
 * Будит таймер (scheduler.ts) сразу: рассылка начинается через секунду, а не на следующей десятиминутке.
 * В тестах и без привязки REMINDER_SCHEDULER ничего не делает.
 */
export async function kickScheduler(env: Bindings, origin: string): Promise<void> {
  if (!env.REMINDER_SCHEDULER) return;
  try {
    await env.REMINDER_SCHEDULER.get(env.REMINDER_SCHEDULER.idFromName("main")).kick(origin);
  } catch (err) {
    logError("reminder_scheduler_error", describeError(err));
  }
}

// ---- Кнопка «Не присылать новости» ----

/** Нажали «Не присылать новости» под статьёй: «Новости о приложении» выключаются, ответ всплывающей подсказкой. */
export async function handleNewsCallback(env: Bindings, query: CallbackQuery) {
  const userId = query.from?.id;
  if (typeof query.id !== "string" || typeof userId !== "number") return null;
  await env.DB.prepare("UPDATE user_stats SET news_off = 1 WHERE user_id = ?").bind(userId).run();
  logEvent("news_off", { uid: userId, where: "chat" });
  return { method: "answerCallbackQuery" as const, callback_query_id: query.id, text: botText(await loadBotTexts(env.DB), "news.popupOff") };
}

// ---- Панель ----

const statusOf = (row: { bot_at: number | null; skipped: number } | undefined): NewsStatus => ({
  channelAt: null,
  channelUrl: null,
  botAt: row?.bot_at ?? null,
  skipped: row?.skipped === 1,
  updatedAt: null,
  updatedBy: null,
});

// Идущая или последняя рассылка и сколько учеников её получат.
adminRoutes.get("/api/admin/news/broadcast", async (c) => c.json(await broadcastState(c.env.DB, nowSeconds())));

// Начать рассылку { ids } или только «Прислать мне» { ids, me: true } (статья как в боте, с его кнопками).
adminRoutes.post("/api/admin/news/broadcast", async (c) => {
  const bytes = await readBodyLimited(c.req.raw, 16 * 1024);
  const req = parseBroadcastRequest(bytes ? parseJson<unknown>(bytes) : null);
  if (!req) return c.json({ error: "bad_request" }, 400);
  if (req.ids.some((id) => !newsById(id))) return c.json({ error: "not_found" }, 404);
  const origin = appOrigin(c.env, c.req.url);
  const digest = broadcastDigest(req.ids, origin);
  if (!digestFits(digest)) return c.json({ error: "digest_too_big", length: digest.length, blocks: digest.blockCount, media: digest.media }, 400);
  const token = c.env.BOT_TOKEN;
  if (!token) return c.json({ error: "no_token" }, 503);
  const user = c.get("user");
  const now = nowSeconds();

  if (req.me) {
    const sent = await callTelegram(
      token,
      "sendRichMessage",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: user.id, rich_message: { blocks: digest.blocks }, reply_markup: newsKeyboard(await loadBotTexts(c.env.DB), `${origin}/`) }),
      },
      "me",
    );
    logEvent("admin_news_broadcast_me", { uid: user.id, news: req.ids.length, ok: sent.ok });
    if (!sent.ok) return c.json({ error: sent.error, ...(sent.description ? { detail: sent.description } : {}) }, 502);
    return c.json({ ok: true, ...(await broadcastState(c.env.DB, now)) });
  }

  // В рассылку только новинки, о которых в боте ещё не рассказали: повторное нажатие не разошлёт то же второй раз.
  const placeholders = req.ids.map(() => "?").join(", ");
  const { results: rows } = await c.env.DB
    .prepare(`SELECT news_id, bot_at, skipped FROM news_status WHERE news_id IN (${placeholders})`)
    .bind(...req.ids)
    .all<{ news_id: string; bot_at: number | null; skipped: number }>();
  const byId = new Map(rows.map((r) => [r.news_id, r]));
  const stale = req.ids.filter((id) => !newsForBot(statusOf(byId.get(id))));
  if (stale.length > 0) return c.json({ error: "broadcast_stale", ids: stale }, 409);
  if (await c.env.DB.prepare("SELECT id FROM news_broadcasts WHERE state = 'running' LIMIT 1").first()) return c.json({ error: "broadcast_running" }, 409);

  const ids = NEWS.filter((n) => req.ids.includes(n.id)).map((n) => n.id);
  let created: BroadcastRow | null;
  try {
    created = await c.env.DB
      .prepare("INSERT INTO news_broadcasts (news_ids, state, created_by, created_at) VALUES (?, 'running', ?, ?) RETURNING *")
      .bind(JSON.stringify(ids), user.id, now)
      .first<BroadcastRow>();
  } catch {
    // Уникальный индекс по идущей рассылке: кто-то запустил её одновременно.
    return c.json({ error: "broadcast_running" }, 409);
  }
  const queued = await c.env.DB
    .prepare(`INSERT INTO news_deliveries (broadcast_id, user_id) SELECT ?, u.id ${AUDIENCE_FROM}`)
    .bind(created!.id)
    .run();
  const total = queued.meta?.changes ?? 0;
  await logStatement(c.env.DB, user.id, "news.broadcast", String(created!.id), undefined, { ids, total }, now).run();
  logEvent("admin_news_broadcast", { uid: user.id, id: created!.id, news: ids.length, total, media: digest.media });
  await kickScheduler(c.env, origin);
  return c.json({ ok: true, ...(await broadcastState(c.env.DB, now)) });
});

// Остановить идущую рассылку. Кому уже отправили, у тех статья остаётся; отметки «Разослали в боте» не ставятся.
adminRoutes.post("/api/admin/news/broadcast/stop", async (c) => {
  const now = nowSeconds();
  const row = await c.env.DB
    .prepare("UPDATE news_broadcasts SET state = 'stopped', finished_at = ? WHERE state = 'running' RETURNING *")
    .bind(now)
    .first<BroadcastRow>();
  if (!row) return c.json({ error: "broadcast_not_running" }, 409);
  const info = await broadcastInfo(c.env.DB, row, now);
  const actor = c.get("user").id;
  await logStatement(c.env.DB, actor, "news.broadcast.stop", String(row.id), undefined, countsOf(info), now).run();
  logEvent("admin_news_broadcast_stop", { uid: actor, id: row.id, ...countsOf(info) });
  return c.json({ ok: true, ...(await broadcastState(c.env.DB, now)) });
});
