// Печатает миграцию 0022 (очки за урок, викторину и бейджи, решение владельца 16.12.2026): размеры уроков и очки
// бейджей на день выпуска вписаны в SQL, чтобы пересчитать задним числом уже накопленный прогресс.
// Запуск: npx vite-node tools/points-migration.ts > migrations/0022_points_lessons_badges.sql
// Дальше миграцию не перегенерировать: новые уроки и бейджи учитываются живым кодом (db.ts, stats.ts).
import { allLessons, catalog } from "../content/index";
import { BADGE_POINTS, POINTS_PER_LESSON_LEARNED, POINTS_PER_QUIZ_PASSED, lessonItems } from "../packages/shared/src/index";

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const sizes = allLessons.map((l) => `(${q(l.id)}, ${lessonItems(l).length})`);
const badges = catalog.badges.map((b) => `(${q(b.id)}, ${BADGE_POINTS[b.rarity]})`);

console.log(`-- Очки за урок, викторину и бейджи (16.12.2026, решение владельца; docs/GAMIFICATION.md, раздел 6).
-- Сгенерировано tools/points-migration.ts. Очки за всё время:
--   (слова + буквы) + повторение / 10 + ${POINTS_PER_LESSON_LEARNED} × выученные целиком уроки + ${POINTS_PER_QUIZ_PASSED} × сданные уроки + очки бейджей.
-- lessons_learned: уроки, где пройдены все слова или буквы (отметка урока в lesson_learned, один раз на урок).
-- badge_points: сумма очков полученных бейджей (обычный ${BADGE_POINTS.common}, редкий ${BADGE_POINTS.rare}, эпический ${BADGE_POINTS.epic}, легендарный ${BADGE_POINTS.legendary}).
-- Прежний прогресс пересчитывается здесь задним числом (в общий зачёт; недельные очки начисляются с выпуска).
ALTER TABLE user_stats ADD COLUMN lessons_learned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user_stats ADD COLUMN badge_points INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS lesson_learned (
  user_id INTEGER NOT NULL REFERENCES users(id),
  lesson_id TEXT NOT NULL,
  learned_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, lesson_id)
) WITHOUT ROWID;

-- Размеры уроков на день выпуска.
WITH lesson_size (lesson_id, n) AS (VALUES
  ${sizes.join(",\n  ")})
INSERT OR IGNORE INTO lesson_learned (user_id, lesson_id, learned_at)
SELECT wp.user_id, wp.lesson_id, MAX(wp.completed_at)
FROM word_progress wp JOIN lesson_size s ON s.lesson_id = wp.lesson_id
WHERE wp.completed_at IS NOT NULL
GROUP BY wp.user_id, wp.lesson_id
HAVING COUNT(*) >= MAX(s.n);

UPDATE user_stats SET lessons_learned = (SELECT COUNT(*) FROM lesson_learned l WHERE l.user_id = user_stats.user_id);

-- Очки бейджей каталога на день выпуска.
WITH badge_points (badge_id, p) AS (VALUES
  ${badges.join(",\n  ")})
UPDATE user_stats SET badge_points = COALESCE(
  (SELECT SUM(bp.p) FROM user_badges b JOIN badge_points bp ON bp.badge_id = b.badge_id WHERE b.user_id = user_stats.user_id), 0);

-- Таблица «Всё время» сразу пересобирается по новым очкам.
DELETE FROM board_snapshots;`);
