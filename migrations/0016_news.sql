-- «Что нового» (02.12.2026, docs/NEWS.md): отметки о том, рассказали ли ученикам о новинке.
--
-- Сами новинки (заголовок, текст, что снимать) живут в коде: NEWS в packages/shared/src/news.ts. Здесь только
-- отметки по id новинки. Строки нет — ещё нигде не рассказали. Отметки ставятся в панели «Что нового» вручную,
-- а позже сами при публикации дайджеста в канал и рассылке в боте (docs/NEWS.md, этапы 3 и 4).
CREATE TABLE news_status (
  news_id TEXT PRIMARY KEY,
  channel_at INTEGER,            -- секунды Unix: когда рассказали в канале
  channel_url TEXT,              -- ссылка на пост в канале, если известна
  bot_at INTEGER,                -- когда разослали в боте
  skipped INTEGER NOT NULL DEFAULT 0, -- 1: не рассказываем (мелочь или неактуально)
  updated_by INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
