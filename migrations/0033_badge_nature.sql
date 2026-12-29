-- Тема «Природа и погода» доросла до пяти уроков (29.12.2026), её бейдж стал эпическим: 100 очков вместо 30, как в 0026.
UPDATE user_stats SET badge_points = badge_points + 70 * (
  SELECT COUNT(*) FROM user_badges b WHERE b.user_id = user_stats.user_id AND b.badge_id = 'topic-nature'
);

DELETE FROM board_snapshots;
