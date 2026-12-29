import { describe, expect, it } from "vitest";
import { ZERO_METRICS, type AchievementsResponse } from "@milav/shared";
import { catalog } from "@milav/content";
import { badgeTitle, cohortText, groupBadges, nearestBadges, plural, statusPathText, statusRangeText, weekdayLabels } from "./play";

const first = catalog.badges[0]!;

describe("groupBadges", () => {
  it("раскладывает каталог по разделам, ничего не теряя", () => {
    const groups = groupBadges(catalog, null);
    expect(groups.reduce((n, g) => n + g.badges.length, 0)).toBe(catalog.badges.length);
    expect(groups.every((g) => g.badges.every((b) => !b.earned))).toBe(true);
  });

  it("отмечает полученные и показывает прогресс остальных", () => {
    const data: AchievementsResponse = {
      earned: [{ id: first.id, earnedAt: 1_700_000_000, seen: false, retro: true }],
      counters: { ...ZERO_METRICS, words: 7 },
      catalogVersion: catalog.version,
    };
    const all = groupBadges(catalog, data).flatMap((g) => g.badges);
    const got = all.find((b) => b.def.id === first.id)!;
    expect(got).toMatchObject({ earned: true, retro: true, fresh: true, progress: null });
    const words10 = all.find((b) => b.def.id === "words-10");
    expect(words10?.progress).toEqual({ value: 7, target: 10 });
  });

  it("прогресс не превышает порог", () => {
    const data: AchievementsResponse = { earned: [], counters: { ...ZERO_METRICS, words: 99 }, catalogVersion: catalog.version };
    const b = groupBadges(catalog, data).flatMap((g) => g.badges).find((x) => x.def.id === "words-10");
    expect(b?.progress).toEqual({ value: 10, target: 10 });
  });
});

describe("прогресс тем и ближайшие бейджи", () => {
  const data = (patch: Partial<AchievementsResponse>): AchievementsResponse => ({
    earned: [], counters: ZERO_METRICS, topics: {}, catalogVersion: catalog.version, ...patch,
  });
  const nearestIds = (d: AchievementsResponse | null) => nearestBadges(groupBadges(catalog, d)).map((b) => b.def.id);
  const adverbs = catalog.byId.get("topic-adverbs")!;

  it("у незакрытой темы видно, сколько уроков сдано; старый ответ сервера без тем её прогресс не показывает", () => {
    const tile = (d: AchievementsResponse) => groupBadges(catalog, d).flatMap((g) => g.badges).find((b) => b.def.id === adverbs.id)!;
    expect(tile(data({ topics: { adverbs: 1 } })).progress).toEqual({ value: 1, target: adverbs.threshold });
    expect(badgeTitle(tile(data({})))).toBe("Тема «Время, место, количество»");
    expect(badgeTitle(tile(data({ earned: [{ id: adverbs.id, earnedAt: 1, seen: true, retro: false }] })))).toBe(adverbs.title);
    expect(tile(data({})).progress).toEqual({ value: 0, target: adverbs.threshold });
    expect(tile(data({ topics: undefined })).progress).toBeNull();
  });

  it("у новичка и без данных ближайших нет", () => {
    expect(nearestIds(null)).toEqual([]);
    expect(nearestIds(data({}))).toEqual([]);
  });

  it("сначала самые близкие, не больше трёх, от одного счётчика один порог, полученные не входят", () => {
    const got = nearestIds(
      data({
        earned: [{ id: "first-word", earnedAt: 1, seen: true, retro: false }, { id: "words-10", earnedAt: 1, seen: true, retro: false }],
        counters: { ...ZERO_METRICS, words: 45, lessons: 5, activeDays: 6, goalDays: 1 },
        topics: { adverbs: adverbs.threshold - 1 },
      }),
    );
    expect(got[0]).toBe("words-50");
    expect(got).toHaveLength(3);
    expect(got).toContain("topic-adverbs");
    expect(got).toContain("days-7");
    expect(got).not.toContain("words-100");
  });
});

describe("подписи", () => {
  it("склоняет числа", () => {
    expect([1, 2, 5, 11, 21, 22, 25].map((n) => plural(n, "неделя", "недели", "недель"))).toEqual([
      "неделя", "недели", "недель", "недель", "неделя", "недели", "недель",
    ]);
  });

  it("неделя начинается с воскресенья", () => {
    expect(weekdayLabels()).toEqual(["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"]);
  });

  it("путь статуса: следующий и высший", () => {
    const base = { key: "knight", name: "Конь", symbol: "♞", from: 5, passed: 7, fraction: 0.1 };
    expect(statusPathText({ ...base, to: 20, next: { key: "bishop", name: "Слон", symbol: "♝" } })).toEqual({
      title: "Конь → Слон",
      progress: "7 из 20",
    });
    expect(statusPathText({ ...base, name: "Король", to: null, next: null }).title).toContain("высший");
  });

  it("границы статуса для легенды: с правильным склонением и «и больше» у Короля", () => {
    expect(statusRangeText({ from: 0, to: 5 })).toBe("0–5 уроков");
    expect(statusRangeText({ from: 6, to: 20 })).toBe("6–20 уроков");
    expect(statusRangeText({ from: 101, to: 300 })).toBe("101–300 уроков");
    expect(statusRangeText({ from: 301, to: null })).toBe("301 и больше");
  });

  it("сравнение: нет данных, нет текста", () => {
    expect(cohortText({ level: "none", size: 0, mine: 3 })).toBeNull();
    expect(cohortText({ level: "week", size: 25, p25: 2, p50: 5, p75: 9, mine: 4 })).toContain("от 2 до 9");
  });
});

describe("сколько раз получен призовой бейдж", () => {
  const view = (weekGold: number) =>
    groupBadges(catalog, {
      earned: [{ id: "week-gold", earnedAt: 1, seen: true, retro: false }],
      counters: { ...ZERO_METRICS, weekGold },
      topics: {},
      catalogVersion: catalog.version,
    })
      .flatMap((g) => g.badges)
      .find((b) => b.def.id === "week-gold")!;

  it("со второй победы есть «×N», с одной — нет", () => {
    expect(view(3).times).toBe(3);
    expect(view(1).times).toBe(1);
  });
});
