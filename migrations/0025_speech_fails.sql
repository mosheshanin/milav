-- Неудачи на этапе «Говори» (27.12.2026): сколько раз слово не засчиталось у ученика. После SPEAK_FAILS_BEFORE_ACCEPT
-- неудач ученик может засчитать этап сам («Я произношу верно»): распознавание плохо слышит короткие слова, и урок
-- нельзя было закрыть. accepted_at: когда засчитал сам. По таблице видно, какие слова распознаются хуже всего.
-- Звук и услышанный текст здесь не хранятся.
CREATE TABLE IF NOT EXISTS speech_fails (
  user_id INTEGER NOT NULL,
  word_id TEXT NOT NULL,
  fails INTEGER NOT NULL DEFAULT 0,
  accepted_at TEXT,
  PRIMARY KEY (user_id, word_id)
);
