-- Картинки к сообщениям бота и письма (23.12.2026, docs/REMINDERS.md, «Картинки и письма»).

-- Картинка к тексту напоминания: ключ из BOT_PICTURES (packages/shared/src/botLetters.ts) или NULL.
ALTER TABLE reminder_texts ADD COLUMN picture TEXT;

-- Письма: сколько «возвращений» отправлено с последнего занятия, в какой местный день последнее,
-- и в какой местный день ушло письмо недели (в этот день ежедневного напоминания нет).
ALTER TABLE reminders ADD COLUMN return_step INTEGER NOT NULL DEFAULT 0;
ALTER TABLE reminders ADD COLUMN return_day INTEGER NOT NULL DEFAULT 0;
ALTER TABLE reminders ADD COLUMN letter_day INTEGER NOT NULL DEFAULT 0;

-- Кто нажал «Старт» или впервые открыл приложение: письмо новичку уходит один раз. Имя стирается, как только письмо отправлено или не понадобилось.
CREATE TABLE bot_starts (
  user_id INTEGER PRIMARY KEY,
  first_name TEXT,
  started_at INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'wait' CHECK (state IN ('wait', 'sent', 'skip', 'blocked'))
) WITHOUT ROWID;
CREATE INDEX idx_bot_starts_wait ON bot_starts (started_at) WHERE state = 'wait';
-- Давние новички (решение владельца 23.12.2026): все, кто уже открывал приложение и не прошёл ни слова, ни буквы.
INSERT INTO bot_starts (user_id, first_name, started_at)
  SELECT u.id, substr(u.first_name, 1, 32), unixepoch(u.created_at)
  FROM users u LEFT JOIN user_stats s ON s.user_id = u.id
  WHERE COALESCE(s.words_done, 0) + COALESCE(s.letters_done, 0) = 0;

-- Журнал рассылок: новые группы писем. CHECK в SQLite на месте не меняется, таблица пересобирается.
-- Заодно исправляются группы: до этой миграции все напоминания записывались как 'joke' (группа определялась по
-- тексту, где подстановки уже заполнены). Удалённые тексты остаются как были.
CREATE TABLE reminder_sends_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  text_id INTEGER,
  grp TEXT NOT NULL CHECK (grp IN ('joke', 'progress', 'repeat', 'control', 'news', 'news_control', 'return', 'friday', 'sunday', 'welcome')),
  sent_at INTEGER NOT NULL,
  clicked_at INTEGER,
  opened_at INTEGER,
  studied_at INTEGER
);
INSERT INTO reminder_sends_new (id, user_id, text_id, grp, sent_at, clicked_at, opened_at, studied_at)
  SELECT s.id, s.user_id, s.text_id,
         CASE
           WHEN s.grp <> 'joke' OR t.text IS NULL THEN s.grp
           WHEN instr(t.text, '{к_повторению}') > 0 THEN 'repeat'
           WHEN instr(t.text, '{осталось_слов}') > 0 OR instr(t.text, '{дней_на_неделе}') > 0 OR instr(t.text, '{слов_за_неделю}') > 0
             OR instr(t.text, '{статус}') > 0 OR instr(t.text, '{до_статуса}') > 0 THEN 'progress'
           ELSE 'joke'
         END,
         s.sent_at, s.clicked_at, s.opened_at, s.studied_at
  FROM reminder_sends s LEFT JOIN reminder_texts t ON t.id = s.text_id;
DROP TABLE reminder_sends;
ALTER TABLE reminder_sends_new RENAME TO reminder_sends;
CREATE INDEX idx_reminder_sends_user ON reminder_sends (user_id, sent_at);
CREATE INDEX idx_reminder_sends_sent ON reminder_sends (sent_at);

-- instr, а не LIKE: D1 не принимает шаблоны LIKE длиннее 50 байт (кириллица по 2 байта на букву).
-- Новые тексты с картинками (решение владельца 23.12.2026). Прежние выключаются, а не меняются: у них своя статистика,
-- вернуть их можно в панели.
UPDATE reminder_texts SET enabled = 0 WHERE kind = 'daily' AND (
  instr(text, 'заскучал и смотрит в окно') > 0 OR instr(text, 'Кофе ✔') = 1 OR instr(text, '(од кцат)') > 0
  OR instr(text, '{статус} уже собирает чемодан') > 0 OR instr(text, 'начинают собирать чемоданы') > 0);
UPDATE reminder_texts SET enabled = 0 WHERE kind = 'enabled' AND instr(text, 'Готово, {имя}! Буду напоминать') = 1;
INSERT INTO reminder_texts (kind, text, picture, updated_at) VALUES
  ('enabled', 'Договорились, {имя}! 🤝 Позову в {время}, если в этот день вы ещё не занимались.

Напоминание на иврите: תזכורת (тизко́рет). Одно слово уже в копилке.

В шаббат не пишу. Отключить можно кнопкой под любым напоминанием.', 'enabled', unixepoch()),
  ('daily', 'Выученные слова пакуют чемоданы 🧳 На выходе уже {к_повторению}. Успеете остановить?', 'repeat', unixepoch()),
  ('daily', 'Начнём с одного слова? Потом עוד קצת (од кцат), ещё чуть-чуть, и цель дня ваша 🤏 Всего в ней слов: {осталось_слов}.', 'goal', unixepoch()),
  ('daily', 'Следующая фигура: {статус}. Сдать до неё уроков: {до_статуса}. קדימה (кади́ма), вперёд! ♟️', 'figure', unixepoch()),
  ('daily', 'Ваш иврит сидит у окна (חלון, хало́н) и ждёт 🪟 Одно слово, и он повеселеет.', 'window', unixepoch()),
  ('daily', 'Пока кофе (קפה, кафе́) остывает, как раз хватит времени на одно слово ☕', 'coffee', unixepoch());
