import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOT_PICTURE_KEYS, localEpochDay, weekIndex, type AdminRemindersResponse } from "@milav/shared";
import { runWeekLetters, runWelcomeLetters } from "./botLetters";
import { webhookSecret } from "./bot";
import type { Bindings } from "./env";
import { runDueReminders, setTelegramFetchForTests } from "./reminders";
import { TOKEN, api, ctx, resetHarness } from "./test-utils/harness";

const OWNER = 8101;
const STUDENT = 8102;
const APP = "https://app.example/";
const TZ = "Asia/Jerusalem";

let outbox: { method: string; chat_id: number; text?: string; caption?: string; photo?: string; reply_markup?: any }[] = [];
let reply: (method: string) => { status: number; json: object };
const ok = () => ({ status: 200, json: { ok: true, result: {} } });

const env = (): Bindings => ({ ...ctx.env, ADMIN_IDS: `${OWNER}`, APP_URL: "https://app.example" });
const setConfig = (key: string, value: unknown) =>
  api("/api/admin/config", { method: "PUT", as: OWNER, body: JSON.stringify({ key, value }), headers: { "Content-Type": "application/json" } }, env());
const day = (iso: string) => localEpochDay(TZ, Date.parse(iso));
const row = (id = STUDENT) => ctx.env.DB.prepare("SELECT * FROM reminders WHERE user_id = ?").bind(id).first<any>();
const groups = async () => (await ctx.env.DB.prepare("SELECT grp FROM reminder_sends ORDER BY id").all<{ grp: string }>()).results.map((r) => r.grp);
const start = async (id: number) =>
  api(
    "/api/bot/webhook",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": await webhookSecret(TOKEN) },
      body: JSON.stringify({ message: { text: "/start", chat: { id, type: "private" }, from: { id, first_name: "Анна" } } }),
    },
    env(),
  );

/** Подписчик в 20:00: когда занимался последний раз и что на его неделе. */
async function subscriber(last: string, weekDays: number, words = 18, minute = 1200) {
  await api("/api/me", { as: STUDENT }, env());
  const d = day(last);
  await ctx.env.DB.prepare("UPDATE user_stats SET tz = ?, last_day = ?, week_idx = ?, week_days = ?, week_words = ? WHERE user_id = ?")
    .bind(TZ, d, weekIndex(d), weekDays, words, STUDENT).run();
  await ctx.env.DB.prepare("INSERT OR REPLACE INTO reminders (user_id, enabled, minute, next_at, updated_at) VALUES (?, 1, ?, 1, 0)").bind(STUDENT, minute).run();
}
/** Напоминание в 20:00 по Иерусалиму этого дня (зима: 18:00 UTC). */
async function evening(date: string) {
  const at = Date.parse(`${date}T18:00:00Z`);
  await ctx.env.DB.prepare("UPDATE reminders SET next_at = ? WHERE user_id = ?").bind(at / 1000, STUDENT).run();
  outbox = [];
  return runDueReminders(env(), at, APP, () => 0);
}

beforeEach(async () => {
  resetHarness();
  outbox = [];
  reply = ok;
  setTelegramFetchForTests(async (url, init) => {
    const method = url.split("/").pop()!;
    outbox.push({ method, ...JSON.parse(String(init?.body)) });
    const r = reply(method);
    return new Response(JSON.stringify(r.json), { status: r.status });
  });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-27T07:00:00Z"));
  await setConfig("reminderControl", 0);
  for (const key of ["reminders", "botPictures", "botLetters"]) expect((await setConfig(key, "all")).status).toBe(200);
});
afterEach(() => {
  setTelegramFetchForTests(null);
  vi.useRealTimers();
});

describe("картинки", () => {
  it("файл есть у каждой картинки, и он не больше 200 КБ", () => {
    for (const key of BOT_PICTURE_KEYS) {
      const file = join(process.cwd(), "apps/web/public/bot", `${key}.jpg`);
      expect(existsSync(file), key).toBe(true);
      expect(statSync(file).size, key).toBeLessThan(200 * 1024);
    }
  });

  it("/start: картинка с текстом и кнопкой, ответ на вебхук пустой", async () => {
    const res = await start(STUDENT);
    expect(await res.text()).toBe("");
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ method: "sendPhoto", chat_id: STUDENT, photo: `${APP}bot/start.jpg` });
    expect(outbox[0]!.caption).toContain("Шалом, Анна!");
    expect(outbox[0]!.reply_markup.inline_keyboard[0][0].web_app.url).toBe(APP);
  });

  it("Telegram не принял картинку: приходит тот же текст; ошибка сети повтора не даёт", async () => {
    reply = (m) => (m === "sendPhoto" ? { status: 400, json: { ok: false, error_code: 400, description: "Bad Request: failed to get HTTP URL content" } } : ok());
    await start(STUDENT);
    expect(outbox.map((m) => m.method)).toEqual(["sendPhoto", "sendMessage"]);
    expect(outbox[1]!.text).toContain("Шалом, Анна!");
    outbox = [];
    reply = () => ({ status: 429, json: { ok: false, error_code: 429, description: "Too Many Requests" } });
    // Бот отвечает текстом в теле вебхука.
    expect(((await (await start(STUDENT)).json()) as any).method).toBe("sendMessage");
    expect(outbox.map((m) => m.method)).toEqual(["sendPhoto"]);
  });

  it("«Команда»: ученику приходит текст без картинки", async () => {
    await setConfig("botPictures", "team");
    expect(((await (await start(STUDENT)).json()) as any).method).toBe("sendMessage");
    expect(outbox).toHaveLength(0);
    await start(OWNER);
    expect(outbox[0]!.method).toBe("sendPhoto");
  });

  it("ежедневное напоминание: картинка своего текста, группа в журнале по исходному тексту", async () => {
    await subscriber("2026-12-27T10:00:00Z", 1);
    await ctx.env.DB.prepare("UPDATE reminder_texts SET enabled = 0 WHERE kind = 'daily' AND COALESCE(picture, '') <> 'figure'").run();
    expect(await evening("2026-12-28")).toMatchObject({ sent: 1 });
    expect(outbox[0]).toMatchObject({ method: "sendPhoto", photo: `${APP}bot/figure.jpg` });
    expect(outbox[0]!.caption).toContain("Следующая фигура: Конь");
    expect(await groups()).toEqual(["progress"]);
  });

  it("в панели картинку можно сменить и убрать", async () => {
    const list = (await (await api("/api/admin/reminders", { as: OWNER }, env())).json()) as AdminRemindersResponse;
    const item = list.texts.find((t) => t.picture === "coffee")!;
    expect(item.enabled).toBe(true);
    const put = (picture: unknown) =>
      api(`/api/admin/reminders/${item.id}`, { method: "PUT", as: OWNER, body: JSON.stringify({ picture }), headers: { "Content-Type": "application/json" } }, env());
    expect(((await (await put("window")).json()) as any).item.picture).toBe("window");
    expect(((await (await put(null)).json()) as any).item.picture).toBeNull();
    expect((await put("nope")).status).toBe(400);
  });
});

describe("письмо новичку", () => {
  it("через сутки, один раз, и имя после отправки стирается", async () => {
    await start(STUDENT);
    outbox = [];
    const t0 = Date.now();
    await runWelcomeLetters(env(), t0 + 23 * 3600_000, APP);
    expect(outbox).toHaveLength(0);
    expect(await runWelcomeLetters(env(), t0 + 25 * 3600_000, APP)).toMatchObject({ sent: 1 });
    expect(outbox[0]).toMatchObject({ method: "sendPhoto", photo: `${APP}bot/welcome.jpg` });
    expect(outbox[0]!.caption).toContain("Анна, слово на иврите");
    expect(outbox[0]!.reply_markup.inline_keyboard).toHaveLength(1);
    expect(await ctx.env.DB.prepare("SELECT first_name, state FROM bot_starts").first()).toEqual({ first_name: null, state: "sent" });
    expect(await groups()).toEqual(["welcome"]);
    await start(STUDENT);
    outbox = [];
    await runWelcomeLetters(env(), t0 + 60 * 3600_000, APP);
    expect(outbox).toHaveLength(0);
  });

  it("открыл приложение без «Старт»: письмо тоже приходит; Telegram не разрешил писать, второй попытки нет", async () => {
    const opened = async (id: number) => {
      await api("/api/me", { as: id }, env());
      await ctx.env.DB.prepare("UPDATE users SET created_at = '2026-12-27 07:00:00' WHERE id = ?").bind(id).run();
    };
    await opened(STUDENT);
    outbox = [];
    const at = Date.parse("2026-12-28T08:00:00Z");
    await runWelcomeLetters(env(), Date.parse("2026-12-28T06:30:00Z"), APP);
    expect(outbox).toHaveLength(0);
    expect(await runWelcomeLetters(env(), at, APP)).toMatchObject({ sent: 1 });
    expect(outbox[0]!.caption).toContain("слово на иврите");
    expect(await runWelcomeLetters(env(), at + 600_000, APP)).toMatchObject({ sent: 0, fetches: 0 });

    await opened(STUDENT + 1);
    reply = () => ({ status: 403, json: { ok: false, error_code: 403, description: "Forbidden: bot can't initiate conversation with a user" } });
    expect(await runWelcomeLetters(env(), at, APP)).toMatchObject({ sent: 0, blocked: 1 });
    expect(await runWelcomeLetters(env(), at + 600_000, APP)).toMatchObject({ blocked: 0, fetches: 0 });
  });

  it("давний новичок: ждёт, пока письма «Команда», и получает после «Все»; в день новостей не приходит", async () => {
    await start(STUDENT);
    outbox = [];
    await setConfig("botLetters", "team");
    const at = Date.parse("2027-02-15T10:00:00Z");
    expect(await runWelcomeLetters(env(), at, APP)).toMatchObject({ sent: 0 });
    vi.setSystemTime(at);
    await setConfig("botLetters", "all");
    await ctx.env.DB.prepare("INSERT INTO reminders (user_id, send_at, updated_at) VALUES (?, ?, 0)").bind(STUDENT, at / 1000 - 3600).run();
    expect(await runWelcomeLetters(env(), at, APP)).toMatchObject({ sent: 0 });
    expect(await runWelcomeLetters(env(), at + 86_400_000, APP)).toMatchObject({ sent: 1 });
  });

  it("не приходит ночью, в шаббат, и начавшему заниматься", async () => {
    await start(STUDENT);
    outbox = [];
    await runWelcomeLetters(env(), Date.parse("2026-12-28T20:30:00Z"), APP); // 22:30
    expect(outbox).toHaveLength(0);
    await ctx.env.DB.prepare("DELETE FROM bot_starts").run();

    vi.setSystemTime(new Date("2027-01-01T06:00:00Z")); // пятница
    await start(STUDENT + 1);
    outbox = [];
    await runWelcomeLetters(env(), Date.parse("2027-01-02T10:00:00Z"), APP); // суббота
    expect(outbox).toHaveLength(0);
    await api("/api/me", { as: STUDENT + 1 }, env());
    await ctx.env.DB.prepare("UPDATE user_stats SET words_done = 1 WHERE user_id = ?").bind(STUDENT + 1).run();
    expect(await runWelcomeLetters(env(), Date.parse("2027-01-03T10:00:00Z"), APP)).toMatchObject({ sent: 0, skipped: 1 });
    expect(outbox).toHaveLength(0);
  });
});

describe("письма недели", () => {
  it("пятница: 2 дня из трёх, в 10:00, вечером и повторно не приходит", async () => {
    await subscriber("2026-12-30T10:00:00Z", 0b1001);
    expect(await runWeekLetters(env(), Date.parse("2027-01-01T07:50:00Z"), APP)).toMatchObject({ sent: 0 });
    expect(await runWeekLetters(env(), Date.parse("2027-01-01T08:00:00Z"), APP)).toMatchObject({ sent: 1 });
    expect(outbox[0]).toMatchObject({ method: "sendPhoto", photo: `${APP}bot/friday.jpg` });
    expect(outbox[0]!.reply_markup.inline_keyboard[1][0].callback_data).toBe("rem:off");
    expect(await runWeekLetters(env(), Date.parse("2027-01-01T08:10:00Z"), APP)).toMatchObject({ sent: 0 });
  });

  it("пятница: при одном и при трёх днях письма нет", async () => {
    for (const days of [0b1, 0b111]) {
      await subscriber("2026-12-30T10:00:00Z", days);
      expect(await runWeekLetters(env(), Date.parse("2027-01-01T08:00:00Z"), APP)).toMatchObject({ sent: 0 });
    }
  });

  it("воскресенье: итоги прошлой недели, вечером в этот день тишина", async () => {
    await subscriber("2026-12-31T10:00:00Z", 0b11110, 18);
    expect(await runWeekLetters(env(), Date.parse("2027-01-03T08:00:00Z"), APP)).toMatchObject({ sent: 1 });
    expect(outbox[0]!.caption).toContain("слов: 18, дней занятий: 4");
    expect(await evening("2027-01-03")).toMatchObject({ sent: 0, skipped: 1 });
    expect(await groups()).toEqual(["sunday"]);
  });

  it("напоминание в 8:00: письмо приходит вместо него, а в 10:00 второго нет", async () => {
    await subscriber("2026-12-31T10:00:00Z", 0b11110, 18, 480);
    const at = Date.parse("2027-01-03T06:00:00Z");
    await ctx.env.DB.prepare("UPDATE reminders SET next_at = ? WHERE user_id = ?").bind(at / 1000, STUDENT).run();
    expect(await runDueReminders(env(), at, APP, () => 0)).toMatchObject({ sent: 1 });
    expect(outbox[0]!.photo).toBe(`${APP}bot/sunday.jpg`);
    expect(await runWeekLetters(env(), Date.parse("2027-01-03T08:00:00Z"), APP)).toMatchObject({ sent: 0 });
  });
});

describe("возвращение", () => {
  it("2 дня обычные, на 3-й письмо, потом тишина, на 7-й второе, дальше тишина до занятия", async () => {
    // Последнее занятие в воскресенье 27.12; недели без итогов: письма недели тут не участвуют.
    await subscriber("2026-12-27T10:00:00Z", 0);
    const seen: string[] = [];
    for (const d of ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-03", "2027-01-04", "2027-01-05", "2027-01-12"]) {
      await evening(d);
      const text = outbox[0]?.caption ?? outbox[0]?.text;
      seen.push(!text ? "—" : text.includes("22 буквы") ? "3" : text.includes("געגועים") ? "7" : "day");
    }
    expect(seen).toEqual(["day", "day", "3", "—", "7", "—", "—", "—"]);
    expect(await row()).toMatchObject({ enabled: 1, return_step: 2 });
    // Позанимался: счёт начинается заново.
    await ctx.env.DB.prepare("UPDATE user_stats SET last_day = ? WHERE user_id = ?").bind(day("2027-01-13T10:00:00Z"), STUDENT).run();
    await evening("2027-01-14");
    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.caption ?? outbox[0]!.text).not.toContain("22 буквы");
  });

  it("пропал давно: сначала первое письмо, второе не раньше чем через 4 дня", async () => {
    await subscriber("2026-11-20T10:00:00Z", 0);
    await evening("2026-12-28");
    expect(outbox[0]!.caption).toContain("22 буквы");
    await evening("2026-12-29");
    expect(outbox).toHaveLength(0);
    await evening("2027-01-03");
    expect(outbox[0]!.caption).toContain("געגועים");
  });

  it("письма выключены: ежедневные напоминания, как раньше", async () => {
    await setConfig("botLetters", "off");
    await subscriber("2026-12-01T10:00:00Z", 0);
    await evening("2026-12-28");
    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.caption ?? outbox[0]!.text).not.toContain("22 буквы");
  });
});
