-- Находки камеры «Охота за словами» (07.12.2026): одно слово засчитывается один раз в сутки (день по поясу ученика).
-- Каждая новая находка это 1 верный ответ в счёт баллов за повторение (`user_stats.repeat_credit`, 10 ответов = 1 балл).
-- Снимки и видео не хранятся и не отправляются: на сервер приходит только id найденного слова.
CREATE TABLE IF NOT EXISTS camera_finds (
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  word_id TEXT NOT NULL,
  PRIMARY KEY (user_id, day, word_id)
);
