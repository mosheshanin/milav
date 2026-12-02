// «Что нового», этап 3: дайджест-статья Telegram (sendRichMessage). Доступ, проверка запроса, вид статьи, «Прислать мне»,
// публикация в канал с отметками и журналом, защита от повторной публикации, ошибки Telegram.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NEWS, digestDay, type AdminNewsDigestResponse, type AdminNewsResponse, type RichBlock } from "@milav/shared";
import type { Bindings } from "./env";
import { setTelegramFetchForTests } from "./reminders";
import { api, ctx, resetHarness } from "./test-utils/harness";

const OWNER = 8201;
const STUDENT = 8202;
const FIRST = NEWS[0]!;
const LAST = NEWS[NEWS.length - 1]!;

interface Sent {
  method: string;
  body: Record<string, unknown>;
}
let outbox: Sent[] = [];
let reply: { status: number; body: unknown } = { status: 200, body: { ok: true, result: { message_id: 77 } } };

beforeEach(() => {
  resetHarness();
  outbox = [];
  reply = { status: 200, body: { ok: true, result: { message_id: 77 } } };
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T10:00:00Z"));
  setTelegramFetchForTests(async (url, init) => {
    outbox.push({ method: url.split("/").pop()!, body: JSON.parse(String(init?.body)) });
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  });
});
afterEach(() => {
  setTelegramFetchForTests(null);
  vi.useRealTimers();
});

const env = (extra: Partial<Bindings> = {}): Bindings => ({ ...ctx.env, ADMIN_IDS: `${OWNER}`, APP_URL: "https://milav.app", ...extra });
const digest = (body: unknown, as = OWNER, e = env()) =>
  api("/api/admin/news/digest", { method: "POST", as, body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }, e);
const ok = async (body: unknown) => {
  const res = await digest(body);
  expect(res.status).toBe(200);
  return (await res.json()) as AdminNewsDigestResponse;
};
const list = async () => (await (await api("/api/admin/news", { as: OWNER }, env())).json()) as AdminNewsResponse;
const now = () => Math.floor(Date.now() / 1000);

/** Все блоки статьи, с вложенными (слайд-шоу, пункты списка). */
function flat(blocks: RichBlock[]): RichBlock[] {
  return blocks.flatMap((b) => [b, ...(b.type === "slideshow" ? flat(b.blocks) : b.type === "list" ? b.items.flatMap((i) => flat(i.blocks)) : [])]);
}

describe("дайджест: доступ и проверка запроса", () => {
  it("только администраторам", async () => {
    expect((await digest({ target: "me", ids: [FIRST.id] }, STUDENT)).status).toBe(403);
    expect(outbox).toHaveLength(0);
  });

  it("неверное тело — 400, неизвестная новинка — 404, неверный канал — 400", async () => {
    expect((await digest({ target: "all", ids: [FIRST.id] })).status).toBe(400);
    expect((await digest({ target: "me", ids: [] })).status).toBe(400);
    expect((await digest({ target: "me", ids: [FIRST.id, FIRST.id] })).status).toBe(400);
    expect((await digest({ target: "me", ids: [FIRST.id], silent: "да" })).status).toBe(400);
    expect((await digest({ target: "me", ids: ["2026-01-01-nothing"] })).status).toBe(404);
    const bad = await digest({ target: "channel", ids: [FIRST.id], channel: "milavnews" });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "post_bad_channel" });
    expect(outbox).toHaveLength(0);
  });
});

describe("дайджест: «Прислать мне»", () => {
  it("статья уходит администратору sendRichMessage блоками, с кнопкой-ссылкой под статьёй, отметки не меняются", async () => {
    const res = await ok({ target: "me", ids: [LAST.id, FIRST.id] });
    expect(res).toMatchObject({ ok: true, target: "me", messageId: 77, link: null });
    // Порядок по каталогу: старые сверху, как бы их ни передали.
    expect(res.items.map((i) => i.id)).toEqual([FIRST.id, LAST.id]);
    expect(outbox).toHaveLength(1);
    const { method, body } = outbox[0]!;
    expect(method).toBe("sendRichMessage");
    expect(body.chat_id).toBe(OWNER);
    expect(body.reply_markup).toEqual({ inline_keyboard: [[{ text: "Открыть Milav", url: "https://t.me/milavbotbot?startapp=news-20261202" }]] });
    expect(body.disable_notification).toBeUndefined();
    const blocks = (body.rich_message as { blocks: RichBlock[] }).blocks;
    expect(blocks[0]).toEqual({ type: "heading", size: 1, text: "Что нового в Milav" });
    expect(blocks[1]).toEqual({ type: "paragraph", text: `С 24 ноября по ${digestDay(LAST.date)} в Milav появилось 2 новинки. Рассказываем, что изменилось и где это найти.` });
    const headings = blocks.filter((b) => b.type === "heading" && b.size === 2).map((b) => (b as { text: string }).text);
    expect(headings).toEqual([FIRST.title, LAST.title]);
    // Медиа только по ссылке https на сайт приложения.
    const media = flat(blocks).filter((b) => b.type === "photo" || b.type === "video");
    expect(media.length).toBeGreaterThan(0);
    for (const m of media) {
      const url = m.type === "photo" ? m.photo.media : m.type === "video" ? m.video.media : "";
      expect(url).toMatch(/^https:\/\/milav\.app\/news\/\d{4}-\d{2}-\d{2}-[a-z0-9-]+\/\d{2}-[a-z0-9-]+\.(png|mp4)$/);
    }
    // «Прислать мне» не отмечает и в журнал не пишется.
    for (const i of (await list()).items) expect(i.status.channelAt).toBeNull();
    const log = await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM admin_log WHERE action = 'news.digest'").first<{ n: number }>();
    expect(log?.n).toBe(0);
  });

  it("«без звука» уходит как disable_notification; «прислать мне» можно и про уже рассказанное", async () => {
    await ok({ target: "channel", ids: [FIRST.id] });
    outbox = [];
    await ok({ target: "me", ids: [FIRST.id], silent: true });
    expect(outbox[0]!.body.disable_notification).toBe(true);
  });
});

describe("дайджест: публикация в канал", () => {
  it("уходит в @milavnews, новинки отмечены «в канале» со ссылкой, «в боте» не тронуто, запись в журнале", async () => {
    await api(`/api/admin/news/${encodeURIComponent(LAST.id)}`, { method: "PUT", as: OWNER, body: JSON.stringify({ bot: true }), headers: { "Content-Type": "application/json" } }, env());
    const res = await ok({ target: "channel", ids: [FIRST.id, LAST.id] });
    expect(res.link).toBe("https://t.me/milavnews/77");
    expect(outbox[0]!.body.chat_id).toBe("@milavnews");
    for (const i of res.items) expect(i.status).toMatchObject({ channelAt: now(), channelUrl: "https://t.me/milavnews/77", updatedBy: OWNER });
    expect(res.items.find((i) => i.id === LAST.id)!.status.botAt).toBe(now());
    expect(res.items.find((i) => i.id === FIRST.id)!.status.botAt).toBeNull();
    const stored = (await list()).items.find((i) => i.id === FIRST.id)!;
    expect(stored.status).toMatchObject({ channelAt: now(), channelUrl: "https://t.me/milavnews/77", skipped: false });
    const log = await ctx.env.DB.prepare("SELECT target, new_value FROM admin_log WHERE action = 'news.digest'").all<{ target: string; new_value: string }>();
    expect(log.results).toHaveLength(1);
    expect(log.results[0]!.target).toBe("@milavnews");
    expect(JSON.parse(log.results[0]!.new_value)).toMatchObject({ ids: [FIRST.id, LAST.id], messageId: 77, link: "https://t.me/milavnews/77" });
  });

  it("повторная публикация тех же новинок не уходит: 409 digest_stale", async () => {
    await ok({ target: "channel", ids: [FIRST.id] });
    outbox = [];
    const again = await digest({ target: "channel", ids: [FIRST.id, LAST.id] });
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: "digest_stale", ids: [FIRST.id] });
    expect(outbox).toHaveLength(0);
  });

  it("«Не рассказываем» в канал не уходит", async () => {
    await api(`/api/admin/news/${encodeURIComponent(FIRST.id)}`, { method: "PUT", as: OWNER, body: JSON.stringify({ skipped: true }), headers: { "Content-Type": "application/json" } }, env());
    expect((await digest({ target: "channel", ids: [FIRST.id] })).status).toBe(409);
  });

  it("числовой id канала: уходит, но ссылки на статью нет", async () => {
    const res = await ok({ target: "channel", ids: [FIRST.id], channel: "-1001234567890" });
    expect(outbox[0]!.body.chat_id).toBe("-1001234567890");
    expect(res.link).toBeNull();
    expect(res.items[0]!.status.channelAt).toBe(now());
  });

  it("ошибка Telegram: понятный код и текст Telegram, отметок нет", async () => {
    reply = { status: 403, body: { ok: false, error_code: 403, description: "Forbidden: bot is not a member of the channel chat" } };
    const res = await digest({ target: "channel", ids: [FIRST.id] });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "bot_not_admin", detail: "Forbidden: bot is not a member of the channel chat" });
    expect((await list()).items.find((i) => i.id === FIRST.id)!.status.channelAt).toBeNull();
  });

  it("Telegram не знает метода статей: rich_unsupported", async () => {
    reply = { status: 404, body: { ok: false, error_code: 404, description: "Not Found" } };
    const res = await digest({ target: "me", ids: [FIRST.id] });
    expect(res.status).toBe(502);
    expect(((await res.json()) as { error: string }).error).toBe("rich_unsupported");
  });

  it("тело с 200 id длиннее 4 КБ читается (неизвестные id — 404, а не 400)", async () => {
    const ids = Array.from({ length: 200 }, (_, i) => `2026-12-02-some-long-news-name-${i}`);
    expect(JSON.stringify({ target: "me", ids }).length).toBeGreaterThan(4096);
    expect((await digest({ target: "me", ids })).status).toBe(404);
  });

  it("статья со всеми новинками каталога влезает в пределы Telegram", async () => {
    const res = await ok({ target: "me", ids: NEWS.map((n) => n.id) });
    expect(res.items).toHaveLength(NEWS.length);
    expect(JSON.stringify(outbox[0]!.body).length).toBeLessThan(64 * 1024);
  });
});
