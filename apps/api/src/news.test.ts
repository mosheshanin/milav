// Раздел панели «Что нового»: каталог новинок с отметками, ручные отметки, журнал.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NEWS, type AdminLogResponse, type AdminNewsResponse, type AdminNewsSaveResponse } from "@milav/shared";
import type { Bindings } from "./env";
import { api, ctx, resetHarness } from "./test-utils/harness";

const OWNER = 8201;
const STUDENT = 8202;
const FIRST = NEWS[0]!.id;
const LAST = NEWS[NEWS.length - 1]!.id;

beforeEach(() => {
  resetHarness();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T10:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

const env = (): Bindings => ({ ...ctx.env, ADMIN_IDS: `${OWNER}` });
const list = async (as = OWNER) => (await (await api("/api/admin/news", { as }, env())).json()) as AdminNewsResponse;
const mark = (id: string, body: unknown, as = OWNER) =>
  api(`/api/admin/news/${encodeURIComponent(id)}`, { method: "PUT", as, body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }, env());
const saved = async (id: string, body: unknown) => {
  const res = await mark(id, body);
  expect(res.status).toBe(200);
  return (await res.json()) as AdminNewsSaveResponse;
};
const now = () => Math.floor(Date.now() / 1000);

describe("«Что нового»: доступ и список", () => {
  it("только администраторам", async () => {
    expect((await api("/api/admin/news", { as: STUDENT }, env())).status).toBe(403);
    expect((await mark(FIRST, { channel: true }, STUDENT)).status).toBe(403);
  });

  it("все новинки каталога, новые сверху, без отметок", async () => {
    const data = await list();
    expect(data.items.map((i) => i.id)).toEqual(NEWS.map((n) => n.id).reverse());
    expect(data.items[0]!.id).toBe(LAST);
    for (const i of data.items) expect(i.status).toMatchObject({ channelAt: null, botAt: null, skipped: false });
  });
});

describe("«Что нового»: ручные отметки", () => {
  it("«в канале» и «в боте» ставятся и снимаются, время ставит сервер", async () => {
    const a = await saved(FIRST, { channel: true });
    expect(a.changed).toBe(true);
    expect(a.item.status).toMatchObject({ channelAt: now(), botAt: null, skipped: false, updatedBy: OWNER });

    const b = await saved(FIRST, { bot: true });
    expect(b.item.status).toMatchObject({ channelAt: now(), botAt: now() });

    const c = await saved(FIRST, { channel: false });
    expect(c.item.status).toMatchObject({ channelAt: null, channelUrl: null, botAt: now() });

    const after = (await list()).items.find((i) => i.id === FIRST)!;
    expect(after.status).toMatchObject({ channelAt: null, botAt: now(), skipped: false, updatedBy: OWNER });
  });

  it("повтор той же отметки ничего не меняет и время не сдвигает", async () => {
    await saved(FIRST, { channel: true });
    const first = (await list()).items.find((i) => i.id === FIRST)!.status.channelAt;
    vi.setSystemTime(new Date("2026-12-02T11:00:00Z"));
    const again = await saved(FIRST, { channel: true });
    expect(again.changed).toBe(false);
    expect(again.item.status.channelAt).toBe(first);
  });

  it("«не сообщаем» ставится вместе с другими отметками и не стирает их", async () => {
    await saved(LAST, { channel: true });
    const s = await saved(LAST, { skipped: true });
    expect(s.item.status).toMatchObject({ skipped: true, channelAt: now() });
  });

  it("неизвестная новинка — 404, неверное тело — 400", async () => {
    expect((await mark("2026-01-01-nothing", { channel: true })).status).toBe(404);
    expect((await mark(FIRST, {})).status).toBe(400);
    expect((await mark(FIRST, { channel: "да" })).status).toBe(400);
  });

  it("каждое изменение в журнале: что было и что стало", async () => {
    await saved(FIRST, { channel: true });
    await saved(FIRST, { channel: true });
    await saved(FIRST, { skipped: true });
    const log = (await (await api("/api/admin/log", { as: OWNER }, env())).json()) as AdminLogResponse;
    const news = log.entries.filter((e) => e.action === "news.mark");
    expect(news).toHaveLength(2);
    expect(news[0]).toMatchObject({ target: FIRST, oldValue: { channel: true, bot: false, skipped: false }, newValue: { channel: true, bot: false, skipped: true } });
    expect(news[1]).toMatchObject({ target: FIRST, oldValue: { channel: false, bot: false, skipped: false }, newValue: { channel: true, bot: false, skipped: false } });
  });
});
