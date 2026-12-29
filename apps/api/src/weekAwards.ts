// Бейджи за первые три места по итогам недели таблицы лидеров (29.12.2026, решение владельца).
// Итоги подводит таймер (scheduler.ts) после конца недели по Иерусалиму. Места считаются так же, как в таблице
// (при равных очках место общее), участвуют те, кто виден в таблице. Очки за бейдж идут только в общий зачёт.
import { isoToEpochDay, ranksOf, weekIndex } from "@milav/shared";
import { boardWeekNow } from "./board";
import { badgePointsStatement } from "./stats";

/** Первая награждаемая неделя (с 27.12.2026): итоги более ранних недель не хранились. */
export const FIRST_AWARD_WEEK = weekIndex(isoToEpochDay("2026-12-27"));

/** Пауза после конца недели: успевают записаться очки запросов, начатых до полуночи. */
const GRACE_SECONDS = 5 * 60;

const PLACES = [
  { badge: "week-gold", column: "week_gold" },
  { badge: "week-silver", column: "week_silver" },
  { badge: "week-bronze", column: "week_bronze" },
] as const;

/** Подводит итоги всех законченных и ещё не подведённых недель. Возвращает число выданных наград. */
export async function finalizeWeeks(db: D1Database, now: number): Promise<number> {
  const current = boardWeekNow(now - GRACE_SECONDS);
  const last = await db.prepare("SELECT MAX(week_idx) AS w FROM week_finals").first<{ w: number | null }>();
  let awarded = 0;
  for (let week = Math.max(FIRST_AWARD_WEEK, (last?.w ?? 0) + 1); week < current; week++) {
    awarded += await finalizeWeek(db, week, now);
  }
  return awarded;
}

async function finalizeWeek(db: D1Database, week: number, now: number): Promise<number> {
  // Кто занимался на новой неделе, тот в week_results; остальные ещё в своей строке user_stats.
  const { results } = await db
    .prepare(
      `SELECT r.id AS id, r.points AS points FROM (
         SELECT user_id AS id, points FROM week_results WHERE week_idx = ?1
         UNION ALL
         SELECT user_id AS id, lb_week_points AS points FROM user_stats WHERE lb_week_idx = ?1 AND lb_week_points > 0
       ) r JOIN user_stats s ON s.user_id = r.id
       WHERE s.lb_optin = 1 AND s.lb_banned = 0
       ORDER BY r.points DESC`,
    )
    .bind(week)
    .all<{ id: number; points: number }>();
  const ranks = ranksOf(results.map((r) => r.points));
  const winners = results.flatMap((r, i) => (ranks[i]! <= PLACES.length ? [{ id: r.id, place: PLACES[ranks[i]! - 1]! }] : []));

  // Всё одним пакетом: либо неделя подведена целиком, либо не подведена.
  await db.batch([
    ...winners.flatMap(({ id, place }) => [
      db.prepare(`UPDATE user_stats SET ${place.column} = ${place.column} + 1 WHERE user_id = ?`).bind(id),
      // Повторная победа: бейдж уже есть, поздравление показываем снова.
      db.prepare("UPDATE user_badges SET seen = 0 WHERE user_id = ? AND badge_id = ?").bind(id, place.badge),
      db.prepare("INSERT OR IGNORE INTO user_badges (user_id, badge_id, earned_at, retro, seen) VALUES (?, ?, ?, 0, 0)").bind(id, place.badge, now),
      badgePointsStatement(db, id, place.badge, null),
    ]),
    db.prepare("INSERT INTO week_finals (week_idx, done_at) VALUES (?, ?)").bind(week, now),
  ]);
  return winners.length;
}
