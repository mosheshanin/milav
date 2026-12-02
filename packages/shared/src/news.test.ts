// Каталог новинок «Что нового» (docs/NEWS.md): правила записи и статусы.
import { describe, expect, it } from "vitest";
import {
  EMPTY_NEWS_STATUS,
  NEWS,
  NEWS_ID_RE,
  NEWS_TEXT_MAX,
  NEWS_TITLE_MAX,
  newsById,
  newsPending,
  newsState,
  parseNewsMark,
} from "./news";

describe("каталог новинок", () => {
  it("id постоянные, уникальные, начинаются с даты новинки", () => {
    expect(new Set(NEWS.map((n) => n.id)).size).toBe(NEWS.length);
    for (const n of NEWS) {
      expect(n.id, n.id).toMatch(NEWS_ID_RE);
      expect(n.id.startsWith(`${n.date}-`), n.id).toBe(true);
    }
  });

  it("даты настоящие и идут по порядку (новые дописываются в конец)", () => {
    for (const n of NEWS) {
      expect(n.date, n.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Date(`${n.date}T00:00:00Z`).toISOString().slice(0, 10), n.id).toBe(n.date);
    }
    const dates = NEWS.map((n) => n.date);
    expect(dates).toEqual([...dates].sort());
  });

  it("заголовок, текст и что снимать заполнены и в пределах", () => {
    for (const n of NEWS) {
      expect(n.title.trim().length, n.id).toBeGreaterThan(0);
      expect(n.title.length, n.id).toBeLessThanOrEqual(NEWS_TITLE_MAX);
      expect(n.text.trim().length, n.id).toBeGreaterThan(20);
      expect(n.text.length, n.id).toBeLessThanOrEqual(NEWS_TEXT_MAX);
      expect(n.shots.length, n.id).toBeGreaterThan(0);
      for (const s of n.shots) expect(s.trim().length, n.id).toBeGreaterThan(0);
      if (n.where !== undefined) expect(n.where.trim().length, n.id).toBeGreaterThan(0);
    }
  });

  it("тексты для учеников без технических слов", () => {
    const tech = /(^|[^\p{L}])(api|ci|d1|worker|whisper|e2e|бэкенд|сервер|миграци|деплой|выкладк)/iu;
    expect("проверка на сервере").toMatch(tech);
    for (const n of NEWS) expect(`${n.title} ${n.text}`, n.id).not.toMatch(tech);
  });

  it("поиск по id", () => {
    expect(newsById(NEWS[0]!.id)).toBe(NEWS[0]);
    expect(newsById("нет-такой")).toBeUndefined();
    expect(newsById(undefined)).toBeUndefined();
  });
});

describe("статус новинки", () => {
  const at = 1_764_600_000;
  it("ни там, ни там — ещё не сообщено; одно место — частично; оба — сообщено", () => {
    expect(newsState(EMPTY_NEWS_STATUS)).toBe("new");
    expect(newsState({ ...EMPTY_NEWS_STATUS, channelAt: at })).toBe("partial");
    expect(newsState({ ...EMPTY_NEWS_STATUS, botAt: at })).toBe("partial");
    expect(newsState({ ...EMPTY_NEWS_STATUS, channelAt: at, botAt: at })).toBe("done");
  });

  it("«не сообщаем» главнее отметок", () => {
    expect(newsState({ ...EMPTY_NEWS_STATUS, skipped: true })).toBe("skipped");
    expect(newsState({ ...EMPTY_NEWS_STATUS, skipped: true, channelAt: at })).toBe("skipped");
  });

  it("ещё ждут рассказа: новые и частично сообщённые", () => {
    expect(newsPending(EMPTY_NEWS_STATUS)).toBe(true);
    expect(newsPending({ ...EMPTY_NEWS_STATUS, channelAt: at })).toBe(true);
    expect(newsPending({ ...EMPTY_NEWS_STATUS, channelAt: at, botAt: at })).toBe(false);
    expect(newsPending({ ...EMPTY_NEWS_STATUS, skipped: true })).toBe(false);
  });
});

describe("ручная отметка", () => {
  it("принимает логические поля channel, bot, skipped", () => {
    expect(parseNewsMark({ channel: true })).toEqual({ channel: true });
    expect(parseNewsMark({ bot: false, skipped: true })).toEqual({ bot: false, skipped: true });
  });

  it("пустое, чужие типы и не объект — отказ", () => {
    expect(parseNewsMark({})).toBeNull();
    expect(parseNewsMark({ other: true })).toBeNull();
    expect(parseNewsMark({ channel: "yes" })).toBeNull();
    expect(parseNewsMark(null)).toBeNull();
    expect(parseNewsMark([true])).toBeNull();
    expect(parseNewsMark("channel")).toBeNull();
  });
});
