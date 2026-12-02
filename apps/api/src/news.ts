// Раздел панели «Что нового» (docs/NEWS.md): каталог новинок из кода (NEWS) с отметками из базы (news_status).
// Этап 1: список и ручные отметки «сообщено в канале», «сообщено в боте», «не сообщаем». Каждое изменение в журнал.
// Этап 2: у новинки её снимки и видео из newsMedia.json.
// Этап 3: дайджест-статья Telegram (sendRichMessage) из выбранных новинок: «Прислать мне» и публикация в канал,
// после публикации новинки отмечаются «в канале» сами (со ссылкой на статью).
import {
  CHANNEL_DEFAULT,
  EMPTY_NEWS_STATUS,
  NEWS,
  buildNewsDigest,
  channelPostLink,
  digestButton,
  digestFits,
  isChannelId,
  newsById,
  newsForChannel,
  parseDigestRequest,
  parseNewsMark,
  type AdminNewsDigestResponse,
  type AdminNewsItem,
  type AdminNewsResponse,
  type AdminNewsSaveResponse,
  type NewsItem,
  type NewsMediaIndex,
  type NewsStatus,
} from "@milav/shared";
import mediaIndex from "../../../packages/shared/src/newsMedia.json";
import { adminRoutes, logStatement, readJson } from "./admin";
import { appOrigin } from "./appUrl";
import { parseJson, readBodyLimited } from "./body";
import { callTelegram } from "./channelPost";
import { logEvent } from "./telemetry";

interface NewsStatusRow {
  news_id: string;
  channel_at: number | null;
  channel_url: string | null;
  bot_at: number | null;
  skipped: number;
  updated_by: number;
  updated_at: number;
}

const toStatus = (row: NewsStatusRow | undefined): NewsStatus =>
  row
    ? {
        channelAt: row.channel_at,
        channelUrl: row.channel_url,
        botAt: row.bot_at,
        skipped: row.skipped === 1,
        updatedAt: row.updated_at,
        updatedBy: row.updated_by,
      }
    : EMPTY_NEWS_STATUS;

/** Снимки и видео новинок (npm run news:shots, docs/NEWS.md, этап 2). */
const MEDIA = mediaIndex as NewsMediaIndex;
const mediaOf = (id: string) => MEDIA[id] ?? [];

const withStatus = (item: NewsItem, row: NewsStatusRow | undefined): AdminNewsItem => ({ ...item, status: toStatus(row), media: mediaOf(item.id) });

/** Коротко для журнала: что отмечено. */
const marks = (s: NewsStatus) => ({ channel: s.channelAt !== null, bot: s.botAt !== null, skipped: s.skipped });

async function statusRows(db: D1Database): Promise<Map<string, NewsStatusRow>> {
  const { results } = await db.prepare("SELECT * FROM news_status").all<NewsStatusRow>();
  return new Map(results.map((r) => [r.news_id, r]));
}

adminRoutes.get("/api/admin/news", async (c) => {
  const rows = await statusRows(c.env.DB);
  const body: AdminNewsResponse = { items: [...NEWS].reverse().map((n) => withStatus(n, rows.get(n.id))) };
  return c.json(body);
});

// Отметить вручную: { channel?, bot?, skipped? } (логические). Снятая отметка стирает время и ссылку.
adminRoutes.put("/api/admin/news/:id", async (c) => {
  const item = newsById(c.req.param("id"));
  if (!item) return c.json({ error: "not_found" }, 404);
  const mark = parseNewsMark(await readJson<unknown>(c.req.raw));
  if (!mark) return c.json({ error: "bad_mark" }, 400);

  const row = await c.env.DB.prepare("SELECT * FROM news_status WHERE news_id = ?").bind(item.id).first<NewsStatusRow>();
  const old = toStatus(row ?? undefined);
  const now = Math.floor(Date.now() / 1000);
  const next: NewsStatus = { ...old };
  if (mark.channel !== undefined && mark.channel !== (old.channelAt !== null)) {
    next.channelAt = mark.channel ? now : null;
    next.channelUrl = null;
  }
  if (mark.bot !== undefined && mark.bot !== (old.botAt !== null)) next.botAt = mark.bot ? now : null;
  if (mark.skipped !== undefined) next.skipped = mark.skipped;

  const before = marks(old);
  const after = marks(next);
  if (before.channel === after.channel && before.bot === after.bot && before.skipped === after.skipped) {
    const same: AdminNewsSaveResponse = { item: withStatus(item, row ?? undefined), changed: false };
    return c.json(same);
  }

  const actor = c.get("user").id;
  await c.env.DB.batch([
    c.env.DB
      .prepare(
        `INSERT INTO news_status (news_id, channel_at, channel_url, bot_at, skipped, updated_by, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT (news_id) DO UPDATE SET channel_at = excluded.channel_at, channel_url = excluded.channel_url,
           bot_at = excluded.bot_at, skipped = excluded.skipped, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
      )
      .bind(item.id, next.channelAt, next.channelUrl, next.botAt, next.skipped ? 1 : 0, actor, now),
    logStatement(c.env.DB, actor, "news.mark", item.id, before, after, now),
  ]);
  logEvent("admin_news_mark", { uid: actor, news: item.id, ...after });
  const res: AdminNewsSaveResponse = { item: { ...item, status: { ...next, updatedAt: now, updatedBy: actor }, media: mediaOf(item.id) }, changed: true };
  return c.json(res);
});

// Дайджест-статья: { target: "me" | "channel", ids, channel?, silent? }. Новинки ставятся по порядку каталога (старые
// сверху). В канал можно только новинки, о которых там ещё не рассказали и которые не отмечены «Не рассказываем»:
// повторное нажатие «Опубликовать» не опубликует ту же статью второй раз (409 digest_stale).
adminRoutes.post("/api/admin/news/digest", async (c) => {
  // До 200 id по ~40 знаков: тело больше обычных 4 КБ панели.
  const bytes = await readBodyLimited(c.req.raw, 16 * 1024);
  const req = parseDigestRequest(bytes ? parseJson<unknown>(bytes) : null);
  if (!req) return c.json({ error: "bad_request" }, 400);
  const wanted = new Set(req.ids);
  const items = NEWS.filter((n) => wanted.has(n.id));
  if (items.length !== wanted.size) return c.json({ error: "not_found" }, 404);
  const channel = req.channel?.trim() || CHANNEL_DEFAULT;
  if (req.target === "channel" && !isChannelId(channel)) return c.json({ error: "post_bad_channel" }, 400);

  const rows = await statusRows(c.env.DB);
  if (req.target === "channel") {
    const stale = items.filter((n) => !newsForChannel(toStatus(rows.get(n.id)))).map((n) => n.id);
    if (stale.length > 0) return c.json({ error: "digest_stale", ids: stale }, 409);
  }
  const digest = buildNewsDigest(
    items.map((n) => ({ ...n, media: mediaOf(n.id) })),
    appOrigin(c.env, c.req.url),
  );
  if (!digestFits(digest)) return c.json({ error: "digest_too_big", length: digest.length, blocks: digest.blockCount, media: digest.media }, 400);

  const token = c.env.BOT_TOKEN;
  if (!token) return c.json({ error: "no_token" }, 503);
  const user = c.get("user");
  const chatId = req.target === "me" ? user.id : channel;
  const now = Math.floor(Date.now() / 1000);
  const button = digestButton(new Date(now * 1000));
  const sent = await callTelegram(
    token,
    "sendRichMessage",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        rich_message: { blocks: digest.blocks },
        reply_markup: { inline_keyboard: [[{ text: button.text, url: button.url }]] },
        ...(req.silent ? { disable_notification: true } : {}),
      }),
    },
    req.target,
  );
  logEvent("admin_news_digest", { uid: user.id, target: req.target, news: items.length, media: digest.media, length: digest.length, ok: sent.ok });
  if (!sent.ok) return c.json({ error: sent.error, ...(sent.description ? { detail: sent.description } : {}) }, 502);

  let saved: AdminNewsItem[] = items.map((n) => withStatus(n, rows.get(n.id)));
  const link = req.target === "channel" ? channelPostLink(channel, sent.messageId) : null;
  if (req.target === "channel") {
    // Отметка «в канале» со ссылкой на статью; «в боте» и «не рассказываем» остаются как были.
    const statements = items.map((n) =>
      c.env.DB
        .prepare(
          `INSERT INTO news_status (news_id, channel_at, channel_url, bot_at, skipped, updated_by, updated_at)
           VALUES (?1, ?2, ?3, NULL, 0, ?4, ?2)
           ON CONFLICT (news_id) DO UPDATE SET channel_at = excluded.channel_at, channel_url = excluded.channel_url,
             updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
        )
        .bind(n.id, now, link, user.id),
    );
    await c.env.DB.batch([
      ...statements,
      logStatement(c.env.DB, user.id, "news.digest", channel, undefined, {
        ids: items.map((n) => n.id),
        messageId: sent.messageId,
        link,
        media: digest.media,
        length: digest.length,
      }, now),
    ]);
    const fresh = await statusRows(c.env.DB);
    saved = items.map((n) => withStatus(n, fresh.get(n.id)));
  }
  const body: AdminNewsDigestResponse = { ok: true, target: req.target, messageId: sent.messageId, link, items: saved };
  return c.json(body);
});
