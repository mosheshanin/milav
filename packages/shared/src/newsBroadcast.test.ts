// Рассылка «Что нового» в бот (docs/NEWS.md, этап 4): когда писать, контрольная группа, проверка запроса.
import { describe, expect, it } from "vitest";
import { EMPTY_NEWS_STATUS } from "./news";
import { inNewsControl, newsForBot, newsQuietWait, parseBroadcastRequest } from "./newsBroadcast";
import { inReminderControl, localDayMinute, SHABBAT_FRIDAY_FROM_MINUTE } from "./reminders";

const TZ = "Asia/Jerusalem";
/** Ожидание в минутах для местного времени Иерусалима (2.12.2026 — среда, 4.12 — пятница, 5.12 — суббота). */
const waitAt = (local: string, shabbatFrom = SHABBAT_FRIDAY_FROM_MINUTE) => {
  const { day, minute } = localDayMinute(TZ, Date.parse(`${local}+02:00`));
  return newsQuietWait(day, minute, shabbatFrom);
};

describe("когда писать ученику", () => {
  it("днём в будни можно сразу", () => {
    expect(waitAt("2026-12-02T10:00:00")).toBe(0);
    expect(waitAt("2026-12-02T12:00:00")).toBe(0);
    expect(waitAt("2026-12-02T20:59:00")).toBe(0);
  });

  it("ночью ждём 10:00", () => {
    expect(waitAt("2026-12-02T08:00:00")).toBe(120);
    expect(waitAt("2026-12-02T00:00:00")).toBe(600);
    expect(waitAt("2026-12-02T21:00:00")).toBe(13 * 60);
    expect(waitAt("2026-12-02T21:30:00")).toBe(12 * 60 + 30);
  });

  it("в шаббат ждём воскресенья 10:00", () => {
    expect(waitAt("2026-12-04T14:59:00")).toBe(0);
    // Пятница 15:00 → воскресенье 10:00: 9 ч до полуночи, суббота, 10 ч.
    expect(waitAt("2026-12-04T15:00:00")).toBe(9 * 60 + 1440 + 600);
    expect(waitAt("2026-12-05T12:00:00")).toBe(12 * 60 + 600);
    expect(waitAt("2026-12-05T23:30:00")).toBe(30 + 600);
    // Четверг ночью: утро пятницы ещё не шаббат.
    expect(waitAt("2026-12-03T22:00:00")).toBe(2 * 60 + 600);
    expect(waitAt("2026-12-06T10:00:00")).toBe(0);
  });

  it("пауза на шаббат выключена в панели: суббота как обычный день", () => {
    expect(waitAt("2026-12-04T22:00:00", -1)).toBe(2 * 60 + 600);
    expect(waitAt("2026-12-05T12:00:00", -1)).toBe(0);
  });
});

describe("контрольная группа рассылки", () => {
  it("одно и то же решение для ученика и рассылки; 0% — никого", () => {
    expect(inNewsControl(5, 1, 10)).toBe(inNewsControl(5, 1, 10));
    for (let id = 1; id < 200; id++) expect(inNewsControl(id, 1, 0)).toBe(false);
  });

  it("примерно заданная доля, в разных рассылках разные люди и не те же, что у напоминаний", () => {
    const ids = Array.from({ length: 5000 }, (_, i) => 1000 + i * 7919);
    const first = ids.filter((id) => inNewsControl(id, 1, 10));
    const second = ids.filter((id) => inNewsControl(id, 2, 10));
    expect(first.length).toBeGreaterThan(400);
    expect(first.length).toBeLessThan(600);
    const both = first.filter((id) => second.includes(id)).length;
    expect(both).toBeLessThan(first.length / 3);
    const reminder = ids.filter((id) => inReminderControl(id, 1, 10));
    expect(first.filter((id) => reminder.includes(id)).length).toBeLessThan(first.length / 3);
  });
});

describe("запрос панели", () => {
  it("id новинок и «Прислать мне»", () => {
    expect(parseBroadcastRequest({ ids: ["a"] })).toEqual({ ids: ["a"] });
    expect(parseBroadcastRequest({ ids: ["a", "b"], me: true })).toEqual({ ids: ["a", "b"], me: true });
    expect(parseBroadcastRequest({ ids: ["a"], me: false })).toEqual({ ids: ["a"] });
  });

  it("плохие тела отклоняются", () => {
    for (const bad of [null, [], "x", {}, { ids: [] }, { ids: ["a", "a"] }, { ids: [1] }, { ids: ["a"], me: "да" }, { ids: ["a"], channel: "@x" }]) {
      expect(parseBroadcastRequest(bad)).toBeNull();
    }
    expect(parseBroadcastRequest({ ids: Array.from({ length: 201 }, (_, i) => `n${i}`) })).toBeNull();
  });

  it("в рассылку идут новинки, о которых в боте не рассказали и не отмечены «Не рассказываем»", () => {
    expect(newsForBot(EMPTY_NEWS_STATUS)).toBe(true);
    expect(newsForBot({ ...EMPTY_NEWS_STATUS, channelAt: 1 })).toBe(true);
    expect(newsForBot({ ...EMPTY_NEWS_STATUS, botAt: 1 })).toBe(false);
    expect(newsForBot({ ...EMPTY_NEWS_STATUS, skipped: true })).toBe(false);
  });
});
