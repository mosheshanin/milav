-- Редкость трудных бейджей (28.12.2026, решение владельца; docs/GAMIFICATION.md, 1.2, пункт 21): «250 слов», «30 дней» и темы
-- из 5–6 уроков стали эпическими, 100 очков вместо 30. Уже выданным добавляется разница (+70 за бейдж) в общий зачёт;
-- неделя таблицы не меняется. Новые ступени (750 и 900 слов, 50 и 75 уроков, 1000 и 2500 повторений) здесь не нужны: их
-- выдаёт проверка каталога при следующем входе ученика.
UPDATE user_stats SET badge_points = badge_points + 70 * (
  SELECT COUNT(*) FROM user_badges b
  WHERE b.user_id = user_stats.user_id
    AND b.badge_id IN ('words-250', 'days-30', 'topic-body', 'topic-family', 'topic-food', 'topic-numbers', 'topic-paal', 'topic-time', 'topic-weak')
);

-- Таблица «Всё время» сразу пересобирается по новым очкам.
DELETE FROM board_snapshots;
