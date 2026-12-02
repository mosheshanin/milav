-- «Что нового», этап 4 (02.12.2026, docs/NEWS.md): рассылка статьи в бот частями.

-- Выключатель «Новости о приложении» в «Настройках» ученика (и кнопка «Не присылать новости» под статьёй).
-- По умолчанию включён (решение владельца 02.12.2026): 1 — ученик выключил новости.
ALTER TABLE user_stats ADD COLUMN news_off INTEGER NOT NULL DEFAULT 0;

-- Рассылка: какие новинки и в каком она состоянии. Одновременно идёт не больше одной.
CREATE TABLE news_broadcasts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  news_ids TEXT NOT NULL,          -- JSON-список id новинок статьи по порядку каталога
  state TEXT NOT NULL CHECK (state IN ('running', 'done', 'stopped')),
  created_by INTEGER NOT NULL,
  created_at INTEGER NOT NULL,     -- секунды Unix
  finished_at INTEGER,             -- закончена или остановлена
  last_error TEXT                  -- последний ответ Telegram с ошибкой (для панели)
);
-- Две рассылки сразу (двойное нажатие, две панели) не запустятся: вторая вставка упадёт.
CREATE UNIQUE INDEX idx_news_broadcasts_running ON news_broadcasts (state) WHERE state = 'running';

-- Очередь рассылки: строка на каждого ученика, которому статья положена при запуске.
-- pending — ждёт (not_before: раньше этого времени не писать: ночь или шаббат по его часам, повтор после ошибки);
-- sent — получил; blocked — бот не может написать; held — контрольная группа; off — выключил новости, пока шла
-- рассылка; failed — не дошло после трёх попыток.
CREATE TABLE news_deliveries (
  broadcast_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'blocked', 'held', 'off', 'failed')),
  not_before INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  done_at INTEGER,
  PRIMARY KEY (broadcast_id, user_id)
) WITHOUT ROWID;

-- Отправщик берёт тех, кому пора, по индексу, не перебирая уже отправленных.
CREATE INDEX idx_news_deliveries_due ON news_deliveries (broadcast_id, not_before) WHERE status = 'pending';
-- «Удалить мои данные» удаляет строки ученика.
CREATE INDEX idx_news_deliveries_user ON news_deliveries (user_id);

-- Журнал рассылок (миграция 0015): новые группы news (статья ушла) и news_control (контрольная группа статьи).
-- Ограничение CHECK в SQLite не меняется на месте, поэтому таблица пересобирается с теми же строками.
CREATE TABLE reminder_sends_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  text_id INTEGER,
  grp TEXT NOT NULL CHECK (grp IN ('joke', 'progress', 'repeat', 'control', 'news', 'news_control')),
  sent_at INTEGER NOT NULL,
  clicked_at INTEGER,
  opened_at INTEGER,
  studied_at INTEGER
);
INSERT INTO reminder_sends_new (id, user_id, text_id, grp, sent_at, clicked_at, opened_at, studied_at)
  SELECT id, user_id, text_id, grp, sent_at, clicked_at, opened_at, studied_at FROM reminder_sends;
DROP TABLE reminder_sends;
ALTER TABLE reminder_sends_new RENAME TO reminder_sends;
CREATE INDEX idx_reminder_sends_user ON reminder_sends (user_id, sent_at);
CREATE INDEX idx_reminder_sends_sent ON reminder_sends (sent_at);
