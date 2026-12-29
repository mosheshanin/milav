// Бейджи за первые три места недели (29.12.2026, решение владельца; docs/GAMIFICATION.md, 1.2, пункт 22).
import { beforeEach, describe, expect, it } from "vitest";
import { isoToEpochDay, weekIndex } from "@milav/shared";
import { ensureUser } from "./db";
import { ensureStats } from "./stats";
import { createTestDb } from "./test-utils/d1";
import { FIRST_AWARD_WEEK, finalizeWeeks } from "./weekAwards";

const WEEK = weekIndex(isoToEpochDay("2026-12-27"));
const at = (iso: string) => Math.floor(Date.parse(iso) / 1000);
/** Воскресенье следующей недели, 12:00 по Иерусалиму: неделя WEEK закончилась. */
const AFTER = at("2027-01-03T10:00:00Z");
const NEXT_AFTER = at("2027-01-10T10:00:00Z");

let db: D1Database;
beforeEach(() => {
  db = createTestDb();
});

async function player(id: number, points: number, week = WEEK) {
  await ensureUser(db, { id, firstName: `U${id}` });
  await ensureStats(db, id, { now: at("2026-12-28T10:00:00Z") });
  await db.prepare("UPDATE user_stats SET lb_week_idx = ?, lb_week_points = ? WHERE user_id = ?").bind(week, points, id).run();
}
const badges = async (id: number) =>
  (await db.prepare("SELECT badge_id FROM user_badges WHERE user_id = ? ORDER BY badge_id").bind(id).all<{ badge_id: string }>()).results.map((r) => r.badge_id);
const stats = (id: number) =>
  db.prepare("SELECT badge_points, lb_week_points, lb_week_idx, week_gold, week_silver, week_bronze FROM user_stats WHERE user_id = ?").bind(id).first<any>();

describe("призёры недели", () => {
  it("первая награждаемая неделя — с 27 декабря 2026", () => {
    expect(FIRST_AWARD_WEEK).toBe(WEEK);
  });

  it("первые три места получают золото, серебро и бронзу, четвёртый ничего", async () => {
    await player(1, 30);
    await player(2, 20);
    await player(3, 10);
    await player(4, 5);
    await finalizeWeeks(db, AFTER);
    expect(await badges(1)).toEqual(["week-gold"]);
    expect(await badges(2)).toEqual(["week-silver"]);
    expect(await badges(3)).toEqual(["week-bronze"]);
    expect(await badges(4)).toEqual([]);
    expect((await stats(1)).week_gold).toBe(1);
  });

  it("очки идут только в общий зачёт, не в неделю", async () => {
    await player(1, 30);
    await player(2, 20);
    await player(3, 10);
    await finalizeWeeks(db, AFTER);
    expect((await stats(1)).badge_points).toBe(250);
    expect((await stats(2)).badge_points).toBe(100);
    expect((await stats(3)).badge_points).toBe(100);
    expect(await stats(1)).toMatchObject({ lb_week_idx: WEEK, lb_week_points: 30 });
  });

  it("очки новой недели не стирают итог прошлой", async () => {
    await player(1, 30);
    await player(2, 20);
    // Второй уже позанимался на новой неделе до подведения итогов: строка переписана.
    await db.prepare("UPDATE user_stats SET lb_week_idx = ?, lb_week_points = 1 WHERE user_id = 2").bind(WEEK + 1).run();
    await finalizeWeeks(db, AFTER);
    expect(await badges(2)).toEqual(["week-silver"]);
    expect((await stats(2)).lb_week_points).toBe(1);
  });

  it("повторный запуск ничего не добавляет", async () => {
    await player(1, 30);
    await finalizeWeeks(db, AFTER);
    await finalizeWeeks(db, AFTER + 600);
    expect(await stats(1)).toMatchObject({ week_gold: 1, badge_points: 250 });
  });

  it("вторая победа: счётчик растёт, очки нет, поздравление снова", async () => {
    await player(1, 30);
    await finalizeWeeks(db, AFTER);
    await db.prepare("UPDATE user_badges SET seen = 1 WHERE user_id = 1").run();
    await db.prepare("UPDATE user_stats SET lb_week_idx = ?, lb_week_points = 7 WHERE user_id = 1").bind(WEEK + 1).run();
    await finalizeWeeks(db, NEXT_AFTER);
    expect(await stats(1)).toMatchObject({ week_gold: 2, badge_points: 250 });
    expect(await badges(1)).toEqual(["week-gold"]);
    expect((await db.prepare("SELECT seen FROM user_badges WHERE user_id = 1").first<any>()).seen).toBe(0);
  });

  it("ничья: разделившие место получают один и тот же бейдж", async () => {
    await player(1, 30);
    await player(2, 30);
    await player(3, 10);
    await player(4, 5);
    await finalizeWeeks(db, AFTER);
    expect(await badges(1)).toEqual(["week-gold"]);
    expect(await badges(2)).toEqual(["week-gold"]);
    expect(await badges(3)).toEqual(["week-bronze"]);
    expect(await badges(4)).toEqual([]);
  });

  it("вышедшие из таблицы и заблокированные не участвуют", async () => {
    await player(1, 30);
    await player(2, 20);
    await player(3, 10);
    await db.prepare("UPDATE user_stats SET lb_optin = 0 WHERE user_id = 1").run();
    await db.prepare("UPDATE user_stats SET lb_banned = 1 WHERE user_id = 2").run();
    await finalizeWeeks(db, AFTER);
    expect(await badges(1)).toEqual([]);
    expect(await badges(2)).toEqual([]);
    expect(await badges(3)).toEqual(["week-gold"]);
  });

  it("незаконченная неделя и недели до запуска не награждаются", async () => {
    await player(1, 30);
    await player(2, 20, WEEK - 1);
    // Суббота вечером: неделя ещё идёт.
    await finalizeWeeks(db, at("2027-01-02T20:00:00Z"));
    expect(await badges(1)).toEqual([]);
    expect(await badges(2)).toEqual([]);
  });
});
