// Раздел панели «Что нового» (docs/NEWS.md): каталог новинок из кода (NEWS) с отметками из базы (news_status).
// Этап 1: список и ручные отметки «сообщено в канале», «сообщено в боте», «не сообщаем». Каждое изменение в журнал.
// Этап 2: у новинки её снимки и видео из newsMedia.json.
import {
  EMPTY_NEWS_STATUS,
  NEWS,
  newsById,
  parseNewsMark,
  type AdminNewsItem,
  type AdminNewsResponse,
  type AdminNewsSaveResponse,
  type NewsItem,
  type NewsMediaIndex,
  type NewsStatus,
} from "@milav/shared";
import mediaIndex from "../../../packages/shared/src/newsMedia.json";
import { adminRoutes, logStatement, readJson } from "./admin";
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
