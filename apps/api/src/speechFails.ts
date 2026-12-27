import { SPEAK_FAILS_BEFORE_ACCEPT } from "@milav/shared";

// Неудачи на этапе «Говори» и «засчитать самому» (27.12.2026, решение владельца). Счёт ведёт сервер: он переживает
// закрытие приложения, а этап нельзя засчитать, не попробовав сказать слово.

/** Записывает неудачу. true, если их уже достаточно, чтобы ученик мог засчитать этап сам. */
export async function recordSpeechFail(db: D1Database, userId: number, wordId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `INSERT INTO speech_fails (user_id, word_id, fails) VALUES (?, ?, 1)
       ON CONFLICT (user_id, word_id) DO UPDATE SET fails = fails + 1 RETURNING fails`,
    )
    .bind(userId, wordId)
    .first<{ fails: number }>();
  return (row?.fails ?? 0) >= SPEAK_FAILS_BEFORE_ACCEPT;
}

/** Отмечает, что ученик засчитал этап сам. Возвращает число неудач или null, если их ещё мало. */
export async function acceptSpeech(db: D1Database, userId: number, wordId: string): Promise<number | null> {
  const row = await db
    .prepare(
      `UPDATE speech_fails SET accepted_at = COALESCE(accepted_at, datetime('now'))
       WHERE user_id = ? AND word_id = ? AND fails >= ? RETURNING fails`,
    )
    .bind(userId, wordId, SPEAK_FAILS_BEFORE_ACCEPT)
    .first<{ fails: number }>();
  return row?.fails ?? null;
}
