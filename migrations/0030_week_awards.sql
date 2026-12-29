-- Бейджи за первые три места недели (29.12.2026, решение владельца; docs/GAMIFICATION.md, 1.2, пункт 22).
ALTER TABLE user_stats ADD COLUMN week_gold INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user_stats ADD COLUMN week_silver INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user_stats ADD COLUMN week_bronze INTEGER NOT NULL DEFAULT 0;

-- Очки прошлой недели: строка user_stats переписывается с первым очком новой недели, поэтому прежний итог откладывается сюда.
CREATE TABLE IF NOT EXISTS week_results (
  week_idx INTEGER NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id),
  points INTEGER NOT NULL,
  PRIMARY KEY (week_idx, user_id)
) WITHOUT ROWID;

CREATE TRIGGER IF NOT EXISTS keep_week_result AFTER UPDATE OF lb_week_idx ON user_stats
WHEN OLD.lb_week_idx <> NEW.lb_week_idx AND OLD.lb_week_points > 0
BEGIN
  INSERT OR REPLACE INTO week_results (week_idx, user_id, points) VALUES (OLD.lb_week_idx, OLD.user_id, OLD.lb_week_points);
END;

-- Недели, итоги которых уже подведены.
CREATE TABLE IF NOT EXISTS week_finals (
  week_idx INTEGER PRIMARY KEY,
  done_at INTEGER NOT NULL
);
