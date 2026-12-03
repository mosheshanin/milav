// «Что нового», этап 4: рассылка статьи в бот. Доступ, «Прислать мне», запуск и очередь, отправка частями, ночь и шаббат,
// контрольная группа, заблокировавшие, ошибки Telegram, остановка, отметки «в боте», кнопка «Не присылать новости»,
// учёт рассылок.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NEWS, inNewsControl, type AdminNewsBroadcastResponse, type AdminNewsResponse, type ReminderReport } from "@milav/shared";
import { webhookSecret } from "./bot";
import type { Bindings } from "./env";
import { FETCH_BUDGET, NEWS_MAX_ATTEMPTS, NEWS_PICK, NEWS_RETRY_SECONDS, NEWS_SEND_BATCH, NEWS_STEP_MS, runNewsBroadcast } from "./newsBroadcast";
import { SEND_BATCH, setTelegramFetchForTests } from "./reminders";
import { TOKEN, api, ctx, resetHarness } from "./test-utils/harness";

const OWNER = 8301;
const A = 8302;
const B = 8303;
const C = 8304;
const FIRST = NEWS[0]!;
const SECOND = NEWS[1]!;
const APP = "https://milav.app/";

interface Sent {
  method: string;
  body: Record<string, any>;
}
let outbox: Sent[] = [];
let reply: (body: Record<string, any>) => { status: number; json: object } = () => ({ status: 200, json: { ok: true, result: { message_id: 5 } } });

/** Контрольная группа выключена: тесты отправки проверяют отправку, контроль проверяется отдельно. */
const setControl = (percent: number) =>
  ctx.env.DB.prepare("INSERT OR REPLACE INTO app_config (key, value, updated_by, updated_at) VALUES ('reminderControl', ?, 0, 0)").bind(String(percent)).run();

beforeEach(async () => {
  resetHarness();
  await setControl(0);
  outbox = [];
  reply = () => ({ status: 200, json: { ok: true, result: { message_id: 5 } } });
  setTelegramFetchForTests(async (url, init) => {
    const body = JSON.parse(String(init?.body));
    outbox.push({ method: url.split("/").pop()!, body });
    const r = reply(body);
    return new Response(JSON.stringify(r.json), { status: r.status });
  });
  vi.useFakeTimers({ toFake: ["Date"] });
  // Среда 2.12.2026, 12:00 по Иерусалиму.
  vi.setSystemTime(new Date("2026-12-02T10:00:00Z"));
});
afterEach(() => {
  setTelegramFetchForTests(null);
  vi.useRealTimers();
});

const env = (extra: Partial<Bindings> = {}): Bindings => ({ ...ctx.env, ADMIN_IDS: `${OWNER}`, APP_URL: "https://milav.app", ...extra });
const json = (path: string, as: number, body: unknown, method = "POST") =>
  api(path, { method, as, body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }, env());
/** Ученик открыл приложение (появились users и user_stats), часовой пояс как у телефона. */
const open = (id: number, tz = "Asia/Jerusalem", headers: Record<string, string> = {}) =>
  api("/api/me", { as: id, headers: { "X-Timezone": tz, ...headers } }, env());
const state = async (as = OWNER) => (await (await api("/api/admin/news/broadcast", { as }, env())).json()) as AdminNewsBroadcastResponse;
const start = (ids: string[], extra: object = {}) => json("/api/admin/news/broadcast", OWNER, { ids, ...extra });
const run = (budget = 45, at = Date.now()) => runNewsBroadcast(env(), at, APP, budget);
const deliveries = async () =>
  (await ctx.env.DB.prepare("SELECT user_id, status, not_before, attempts FROM news_deliveries ORDER BY user_id").all<any>()).results;
const statusOf = async (userId: number) => (await deliveries()).find((d) => d.user_id === userId)?.status;
const sends = async () => (await ctx.env.DB.prepare("SELECT user_id, grp, text_id FROM reminder_sends ORDER BY user_id").all<any>()).results;
const journal = async () => (await ctx.env.DB.prepare("SELECT action, target, new_value FROM admin_log ORDER BY id").all<any>()).results;
const rich = () => outbox.filter((m) => m.method === "sendRichMessage");

async function students(...ids: number[]) {
  for (const id of [OWNER, ...ids]) expect((await open(id)).status).toBe(200);
}

describe("рассылка: доступ и состояние", () => {
  it("только администраторам", async () => {
    await students(A);
    expect((await api("/api/admin/news/broadcast", { as: A }, env())).status).toBe(403);
    expect((await json("/api/admin/news/broadcast", A, { ids: [FIRST.id] })).status).toBe(403);
    expect((await json("/api/admin/news/broadcast/stop", A, {})).status).toBe(403);
    expect(outbox).toHaveLength(0);
  });

  it("рассылок ещё не было; получат все, кроме выключивших новости", async () => {
    await students(A, B);
    expect(await state()).toEqual({ broadcast: null, audience: 3 });
    await json("/api/settings", B, { news: false }, "PUT");
    expect((await state()).audience).toBe(2);
  });

  it("неверное тело — 400, неизвестная новинка — 404", async () => {
    expect((await start([])).status).toBe(400);
    expect((await json("/api/admin/news/broadcast", OWNER, { ids: [FIRST.id], channel: "@x" })).status).toBe(400);
    expect((await start(["2026-01-01-nothing"])).status).toBe(404);
  });
});

describe("рассылка: «Прислать мне»", () => {
  it("статья приходит администратору с кнопками бота, рассылка не начинается", async () => {
    await students(A);
    const res = await start([SECOND.id, FIRST.id], { me: true });
    expect(res.status).toBe(200);
    expect(rich()).toHaveLength(1);
    const { body } = rich()[0]!;
    expect(body.chat_id).toBe(OWNER);
    expect(body.rich_message.blocks[0]).toEqual({ type: "heading", size: 1, text: "Что нового в Milav" });
    expect(body.reply_markup.inline_keyboard).toEqual([
      [{ text: "📚 Открыть Milav", web_app: { url: "https://milav.app/?from=news" } }],
      [{ text: "Не присылать новости", callback_data: "news:off" }],
    ]);
    expect((await state()).broadcast).toBeNull();
    expect(await deliveries()).toHaveLength(0);
  });

  it("ошибка Telegram с текстом", async () => {
    await students();
    reply = () => ({ status: 403, json: { ok: false, error_code: 403, description: "Forbidden: bot was blocked by the user" } });
    const res = await start([FIRST.id], { me: true });
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ error: "bot_blocked", detail: "Forbidden: bot was blocked by the user" });
  });
});

describe("рассылка: запуск", () => {
  it("очередь из всех, кроме выключивших новости; журнал; вторую сразу не начать", async () => {
    await students(A, B, C);
    await json("/api/settings", C, { news: false }, "PUT");
    const res = await start([SECOND.id, FIRST.id]);
    expect(res.status).toBe(200);
    const body = (await res.json()) as AdminNewsBroadcastResponse;
    expect(body.broadcast).toMatchObject({ id: 1, state: "running", ids: [FIRST.id, SECOND.id], total: 3, pending: 3, sent: 0, createdBy: OWNER });
    expect((await deliveries()).map((d) => d.user_id)).toEqual([OWNER, A, B]);
    expect(rich()).toHaveLength(0); // отправляет таймер, не запрос панели
    expect((await journal()).at(-1)).toMatchObject({ action: "news.broadcast", target: "1" });
    expect(JSON.parse((await journal()).at(-1).new_value)).toEqual({ ids: [FIRST.id, SECOND.id], total: 3 });

    const again = await start([NEWS[2]!.id]);
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: "broadcast_running" });
  });

  it("новинку, уже разосланную в боте, второй раз не разослать", async () => {
    await students(A);
    await json(`/api/admin/news/${FIRST.id}`, OWNER, { bot: true }, "PUT");
    const res = await start([FIRST.id, SECOND.id]);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "broadcast_stale", ids: [FIRST.id] });
    // «В канале» не мешает рассылке в боте.
    await json(`/api/admin/news/${SECOND.id}`, OWNER, { channel: true }, "PUT");
    expect((await start([SECOND.id])).status).toBe(200);
  });
});

describe("рассылка: отправка частями", () => {
  it("всем статья с кнопками; журнал рассылок; очередь кончилась — отметки «в боте» и запись в журнал панели", async () => {
    await students(A, B);
    await start([FIRST.id, SECOND.id]);
    const summary = await run();
    expect(summary).toMatchObject({ sent: 3, fetches: 3, active: false });
    expect(rich().map((m) => m.body.chat_id).sort()).toEqual([OWNER, A, B].sort());
    expect(rich()[0]!.body.reply_markup.inline_keyboard[1]).toEqual([{ text: "Не присылать новости", callback_data: "news:off" }]);
    // Снимки по ссылке с сайта.
    expect(JSON.stringify(rich()[0]!.body.rich_message)).toContain("https://milav.app/news/");
    expect((await deliveries()).every((d) => d.status === "sent")).toBe(true);
    expect(await sends()).toEqual([OWNER, A, B].sort().map((user_id) => ({ user_id, grp: "news", text_id: null })));

    const after = await state();
    expect(after.broadcast).toMatchObject({ state: "done", sent: 3, pending: 0 });
    expect(after.broadcast!.finishedAt).not.toBeNull();
    const list = (await (await api("/api/admin/news", { as: OWNER }, env())).json()) as AdminNewsResponse;
    const byId = new Map(list.items.map((i) => [i.id, i.status]));
    expect(byId.get(FIRST.id)!.botAt).not.toBeNull();
    expect(byId.get(SECOND.id)!.botAt).not.toBeNull();
    expect(byId.get(FIRST.id)!.channelAt).toBeNull();
    expect(byId.get(NEWS[2]!.id)!.botAt).toBeNull();
    const done = (await journal()).at(-1);
    expect(done).toMatchObject({ action: "news.broadcast.done", target: "1" });
    expect(JSON.parse(done.new_value)).toMatchObject({ total: 3, sent: 3, blocked: 0 });

    // Рассылки больше нет: следующий запуск ничего не шлёт.
    outbox = [];
    expect(await run()).toMatchObject({ active: false, fetches: 0 });
    expect(outbox).toHaveLength(0);
  });

  it("не больше остатка предела за запуск; следующий запуск через минуту", async () => {
    await students(A, B);
    await start([FIRST.id]);
    const first = await run(2);
    expect(first).toMatchObject({ sent: 2, fetches: 2, active: true, nextAt: Date.now() + NEWS_STEP_MS });
    expect((await state()).broadcast).toMatchObject({ state: "running", sent: 2, pending: 1 });
    expect(await run(0)).toMatchObject({ sent: 0, active: true });
    expect(await run(5)).toMatchObject({ sent: 1, active: false });
  });

  it(`за запуск не больше ${NEWS_SEND_BATCH} статей, даже при полном пределе (платный тариф, 03.12.2026)`, async () => {
    const many = Array.from({ length: NEWS_SEND_BATCH + 4 }, (_, i) => 60_000 + i);
    await students(...many);
    await start([FIRST.id]);
    expect(await run(FETCH_BUDGET)).toMatchObject({ sent: NEWS_SEND_BATCH, fetches: NEWS_SEND_BATCH, active: true });
    expect(await run(FETCH_BUDGET)).toMatchObject({ sent: 5, active: false });
    expect(new Set(rich().map((m) => m.body.chat_id)).size).toBe(NEWS_SEND_BATCH + 5);
  });

  it("предел запуска: после полной пачки напоминаний статьям остаётся на целую пачку", () => {
    expect(FETCH_BUDGET - SEND_BATCH).toBeGreaterThanOrEqual(NEWS_SEND_BATCH);
    // Внешние запросы и запросы к D1 за запуск далеко от пределов платного тарифа (10 000 и 1000).
    expect(FETCH_BUDGET).toBeLessThan(10_000 / 10);
    expect(NEWS_PICK).toBeGreaterThanOrEqual(NEWS_SEND_BATCH);
  });

  it("ночью по часам ученика ждём утра, днём другого пояса шлём", async () => {
    vi.setSystemTime(new Date("2026-12-02T21:00:00Z")); // 23:00 в Иерусалиме, 06:00 в Токио, 16:00 в Нью-Йорке
    await students();
    await open(A, "America/New_York");
    await open(B, "Asia/Tokyo");
    await start([FIRST.id]);
    const summary = await run();
    expect(summary).toMatchObject({ sent: 1, waiting: 2, active: true });
    expect(rich().map((m) => m.body.chat_id)).toEqual([A]);
    const rows = await deliveries();
    const now = Math.floor(Date.now() / 1000);
    // Токио: 06:00 → 10:00; Иерусалим: 23:00 → 10:00 завтра.
    expect(rows.find((d) => d.user_id === B)!.not_before).toBe(now + 4 * 3600);
    expect(rows.find((d) => d.user_id === OWNER)!.not_before).toBe(now + 11 * 3600);
    // Таймер проснётся к самому раннему утру, а не каждую минуту.
    expect(summary.nextAt).toBe((now + 4 * 3600) * 1000);
    expect((await state()).broadcast).toMatchObject({ pending: 2, waiting: 2 });

    // До утра никого.
    expect(await run(45, Date.now() + 3600_000)).toMatchObject({ sent: 0, waiting: 0, active: true });
    // Утро в Токио.
    vi.setSystemTime(new Date(Date.now() + 4 * 3600_000));
    expect(await run()).toMatchObject({ sent: 1, active: true });
    vi.setSystemTime(new Date(Date.now() + 7 * 3600_000));
    expect(await run()).toMatchObject({ sent: 1, active: false });
  });

  it("в шаббат не пишем: ждём воскресенья", async () => {
    vi.setSystemTime(new Date("2026-12-05T10:00:00Z")); // суббота, 12:00 в Иерусалиме
    await students();
    await start([FIRST.id]);
    expect(await run()).toMatchObject({ sent: 0, waiting: 1 });
    const now = Math.floor(Date.now() / 1000);
    expect((await deliveries())[0]!.not_before).toBe(now + 22 * 3600);
  });

  it("выключил новости, пока шла рассылка: статью не шлём", async () => {
    await students(A);
    await start([FIRST.id]);
    await json("/api/settings", A, { news: false }, "PUT");
    expect(await run()).toMatchObject({ sent: 1, off: 1 });
    expect(await statusOf(A)).toBe("off");
    expect((await state()).broadcast).toMatchObject({ state: "done", off: 1, sent: 1 });
  });

  it("контрольная группа не получает статью, в журнал рассылок строка контроля; команды не касается", async () => {
    await setControl(20);
    const [held, reviewer] = Array.from({ length: 200 }, (_, i) => 9001 + i).filter((id) => inNewsControl(id, 1, 20));
    expect(inNewsControl(OWNER, 1, 20)).toBe(false);
    // Проверяющий в команде: попал бы в контроль по номеру, но команды контроль не касается.
    await ctx.env.DB.prepare("INSERT INTO staff (user_id, role, added_by, added_at) VALUES (?, 'reviewer', ?, 0)").bind(reviewer, OWNER).run();
    await students(held!, reviewer!);
    await start([FIRST.id]);
    const summary = await run();
    expect(summary.held).toBe(1);
    expect(rich().map((m) => m.body.chat_id).sort()).toEqual([OWNER, reviewer].sort());
    expect(await statusOf(held)).toBe("held");
    expect(await sends()).toContainEqual({ user_id: held, grp: "news_control", text_id: null });
    // У ученика без напоминаний появилась выключенная строка с отметкой учёта рассылок.
    const row = await ctx.env.DB.prepare("SELECT enabled, minute, send_at, send_open FROM reminders WHERE user_id = ?").bind(held).first<any>();
    expect(row).toMatchObject({ enabled: 0, minute: 1200, send_open: 0 });
    expect(row.send_at).toBe(Math.floor(Date.now() / 1000));
    expect(await statusOf(reviewer!)).toBe("sent");
  });

  it("заблокировали бота: отмечается, остальным уходит", async () => {
    await students(A, B);
    reply = (body) =>
      body.chat_id === A
        ? { status: 403, json: { ok: false, error_code: 403, description: "Forbidden: bot was blocked by the user" } }
        : { status: 200, json: { ok: true, result: { message_id: 5 } } };
    await start([FIRST.id]);
    expect(await run()).toMatchObject({ sent: 2, blocked: 1, active: false });
    expect(await statusOf(A)).toBe("blocked");
    expect((await state()).broadcast).toMatchObject({ state: "done", blocked: 1 });
  });

  it("временная ошибка: остальных в этот запуск не трогаем, повтор через 5 минут, после трёх попыток — «не дошло»", async () => {
    await students();
    reply = () => ({ status: 429, json: { ok: false, error_code: 429, description: "Too Many Requests: retry after 7" } });
    await start([FIRST.id]);
    expect(await run()).toMatchObject({ sent: 0, active: true });
    const row = (await deliveries())[0]!;
    expect(row).toMatchObject({ status: "pending", attempts: 1, not_before: Math.floor(Date.now() / 1000) + NEWS_RETRY_SECONDS });
    expect((await state()).broadcast!.lastError).toBe("Too Many Requests: retry after 7");
    for (let i = 1; i < NEWS_MAX_ATTEMPTS; i++) {
      vi.setSystemTime(new Date(Date.now() + NEWS_RETRY_SECONDS * 1000));
      await run();
    }
    expect(await statusOf(OWNER)).toBe("failed");
    expect((await state()).broadcast).toMatchObject({ state: "done", failed: 1 });
  });

  it("Telegram не принимает саму статью: рассылка останавливается, ошибка в панели и журнале", async () => {
    await students(A);
    reply = () => ({ status: 400, json: { ok: false, error_code: 400, description: "Bad Request: RICH_MESSAGE_INVALID" } });
    await start([FIRST.id]);
    expect(await run()).toMatchObject({ active: false, fetches: 1 });
    expect(rich()).toHaveLength(1);
    const after = await state();
    expect(after.broadcast).toMatchObject({ state: "stopped", lastError: "Bad Request: RICH_MESSAGE_INVALID", pending: 2 });
    expect((await journal()).at(-1)).toMatchObject({ action: "news.broadcast.error", target: "1" });
    // Новинки не отмечены «в боте»: можно разослать снова после исправления.
    expect((await start([FIRST.id])).status).toBe(200);
  });
});

describe("рассылка: остановка", () => {
  it("останавливает идущую; кому не успели, те не получат; отметок «в боте» нет", async () => {
    await students(A, B);
    expect((await json("/api/admin/news/broadcast/stop", OWNER, {})).status).toBe(409);
    await start([FIRST.id]);
    await run(1);
    const res = await json("/api/admin/news/broadcast/stop", OWNER, {});
    expect(res.status).toBe(200);
    expect(((await res.json()) as AdminNewsBroadcastResponse).broadcast).toMatchObject({ state: "stopped", sent: 1, pending: 2 });
    expect((await journal()).at(-1)).toMatchObject({ action: "news.broadcast.stop", target: "1" });
    outbox = [];
    expect(await run()).toMatchObject({ active: false, fetches: 0 });
    expect(outbox).toHaveLength(0);
    const list = (await (await api("/api/admin/news", { as: OWNER }, env())).json()) as AdminNewsResponse;
    expect(list.items.find((i) => i.id === FIRST.id)!.status.botAt).toBeNull();
  });
});

describe("кнопка «Не присылать новости» и учёт рассылок", () => {
  const press = async (from: number) =>
    api(
      "/api/bot/webhook",
      {
        method: "POST",
        body: JSON.stringify({ update_id: 1, callback_query: { id: "cb7", data: "news:off", from: { id: from, first_name: "A" } } }),
        headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": await webhookSecret(TOKEN) },
      },
      env(),
    );

  it("выключает «Новости о приложении» и отвечает подсказкой", async () => {
    await students(A);
    const res = await press(A);
    expect(await res.json()).toEqual({
      method: "answerCallbackQuery",
      callback_query_id: "cb7",
      text: "Хорошо, новости о приложении больше не пришлю. Включить снова: «Настройки» в приложении.",
    });
    const me = (await (await open(A)).json()) as any;
    expect(me.play.settings.news).toBe(false);
    expect((await state()).audience).toBe(1);
  });

  it("открыл кнопкой «Открыть Milav» — отметка в журнале; в отчёте статьи отдельно от напоминаний", async () => {
    await students(A);
    await start([FIRST.id]);
    await run();
    vi.setSystemTime(new Date(Date.now() + 3600_000));
    await open(A, "Asia/Jerusalem", { "X-Launch-From": "news" });
    const row = await ctx.env.DB.prepare("SELECT clicked_at, opened_at FROM reminder_sends WHERE user_id = ?").bind(A).first<any>();
    expect(row.clicked_at).not.toBeNull();
    expect(row.opened_at).not.toBeNull();

    vi.setSystemTime(new Date(Date.now() + 2 * 86_400_000));
    const report = (await (await api("/api/admin/reminders/report?days=7", { as: OWNER }, env())).json()) as ReminderReport;
    expect(report.sent.sends).toBe(0);
    expect(report.groups).toEqual([]);
    expect(report.news.sent).toEqual({ sends: 2, clicked: 1, opened: 1, studied: 0 });
    expect(report.news.lift).toBeNull();
  });

  it("«Удалить мои данные» удаляет и очередь рассылки", async () => {
    await students(A);
    await start([FIRST.id]);
    expect((await api("/api/me", { method: "DELETE", as: A }, env())).status).toBe(200);
    expect((await deliveries()).map((d) => d.user_id)).toEqual([OWNER]);
  });
});
