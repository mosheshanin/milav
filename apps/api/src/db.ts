import { ALPHABET_ALL_ID, POINTS_PER_LESSON_LEARNED, STAGES, type LessonProgressResponse, type Stage, type WordProgress } from "@milav/shared";
import type { AuthUser } from "./auth";

const STAGE_COLUMN: Record<Stage, string> = {
  listen: "stage_listen",
  speak: "stage_speak",
  write: "stage_write",
  type: "stage_type",
};

interface ProgressRow {
  word_id: string;
  stage_listen: number;
  stage_speak: number;
  stage_write: number;
  stage_type: number;
  completed_at: string | null;
}

function toProgress(wordId: string, row?: ProgressRow | null): WordProgress {
  return {
    wordId,
    listen: !!row?.stage_listen,
    speak: !!row?.stage_speak,
    write: !!row?.stage_write,
    type: !!row?.stage_type,
    completed: !!row?.completed_at,
  };
}

/** Создаёт пользователя, если его ещё нет (нужно для внешних ключей). */
export async function ensureUser(db: D1Database, user: AuthUser): Promise<void> {
  await db
    // Новый ученик сразу с «Моё фото из Telegram» (по умолчанию включено с 16.12.2026, миграция 0023).
    .prepare("INSERT OR IGNORE INTO users (id, first_name, last_name, username, language_code, source, show_photo) VALUES (?, ?, ?, ?, ?, ?, 1)")
    .bind(user.id, user.firstName, user.lastName ?? null, user.username ?? null, user.languageCode ?? null, user.startParam ?? "")
    .run();
}

/**
 * Создаёт или обновляет профиль и время последнего входа. Вызывается при запуске приложения.
 * Метка ссылки запуска (source) пишется один раз, при первом входе: откуда пришёл ученик ('' — без метки).
 */
export async function touchUser(db: D1Database, user: AuthUser): Promise<void> {
  await db
    .prepare(
      `INSERT INTO users (id, first_name, last_name, username, language_code, source, show_photo) VALUES (?, ?, ?, ?, ?, ?, 1)
       ON CONFLICT(id) DO UPDATE SET first_name = excluded.first_name, last_name = excluded.last_name,
         username = excluded.username, language_code = excluded.language_code, last_seen_at = datetime('now')`,
    )
    .bind(user.id, user.firstName, user.lastName ?? null, user.username ?? null, user.languageCode ?? null, user.startParam ?? "")
    .run();
  await syncPhoto(db, user.id, user.photoUrl ?? null);
}

/**
 * Аватар хранится только у тех, у кого включено «Моё фото из Telegram» (`show_photo`, по умолчанию включено с 16.12.2026);
 * у выключивших поле пустое. Ссылка приходит из подписанных данных входа.
 */
export async function syncPhoto(db: D1Database, userId: number, photoUrl: string | null): Promise<void> {
  await db
    .prepare("UPDATE users SET photo_url = CASE WHEN show_photo = 1 THEN ? ELSE NULL END WHERE id = ?")
    .bind(photoUrl, userId)
    .run();
}

export async function getLessonProgress(
  db: D1Database,
  userId: number,
  lessonId: string,
  wordIds: string[],
): Promise<WordProgress[]> {
  const { results } = await db
    .prepare("SELECT * FROM word_progress WHERE user_id = ? AND lesson_id = ?")
    .bind(userId, lessonId)
    .all<ProgressRow>();
  const byWord = new Map(results.map((r) => [r.word_id, r]));
  return wordIds.map((id) => toProgress(id, byWord.get(id)));
}

/**
 * Прогресс сразу нескольких уроков для главной: три запроса одним пакетом вместо двух-трёх на каждый урок.
 * Строки читаются только этого пользователя (индексы по user_id), уроки без строк получают пустой прогресс.
 */
export async function getHomeProgress(
  db: D1Database,
  userId: number,
  lessons: readonly { id: string; itemIds: readonly string[] }[],
): Promise<Record<string, LessonProgressResponse>> {
  const [progress, best, passed] = await db.batch<unknown>([
    db.prepare("SELECT * FROM word_progress WHERE user_id = ?").bind(userId),
    db
      .prepare("SELECT lesson_id, MAX(correct) AS best, MAX(passed) AS ok FROM quiz_attempts WHERE user_id = ? GROUP BY lesson_id")
      .bind(userId),
    db.prepare("SELECT lesson_id FROM lesson_passed WHERE user_id = ?").bind(userId),
  ]);
  const rows = new Map<string, Map<string, ProgressRow>>();
  for (const row of (progress?.results ?? []) as (ProgressRow & { lesson_id: string })[]) {
    const inLesson = rows.get(row.lesson_id) ?? new Map<string, ProgressRow>();
    inLesson.set(row.word_id, row);
    rows.set(row.lesson_id, inLesson);
  }
  const bestRows = (best?.results ?? []) as { lesson_id: string; best: number | null; ok: number | null }[];
  const bestBy = new Map(bestRows.map((r) => [r.lesson_id, r.best]));
  // Общая викторина по всем буквам не урок и в lesson_passed не попадает: «сдана» по успешной попытке.
  const allPassed = bestRows.some((r) => r.lesson_id === ALPHABET_ALL_ID && !!r.ok);
  const passedSet = new Set(((passed?.results ?? []) as { lesson_id: string }[]).map((r) => r.lesson_id));
  const out: Record<string, LessonProgressResponse> = {};
  for (const lesson of lessons) {
    const inLesson = rows.get(lesson.id);
    out[lesson.id] = {
      words: lesson.itemIds.map((id) => toProgress(id, inLesson?.get(id))),
      quiz: { passed: lesson.id === ALPHABET_ALL_ID ? allPassed : passedSet.has(lesson.id), bestCorrect: bestBy.get(lesson.id) ?? null },
    };
  }
  return out;
}

/** Id всех слов и букв, выученных пользователем (пройдены все этапы). Нужно общей викторине: буквы лежат в разных уроках. */
export async function getCompletedItemIds(db: D1Database, userId: number): Promise<Set<string>> {
  const { results } = await db
    .prepare("SELECT word_id FROM word_progress WHERE user_id = ? AND completed_at IS NOT NULL")
    .bind(userId)
    .all<{ word_id: string }>();
  return new Set(results.map((r) => r.word_id));
}

/** Что обновить в счётчиках в том же пакете, что и отметку этапа (см. markStage). */
export interface StageCounters {
  /** Буква алфавита (иначе слово). */
  isLetter: boolean;
  /** Номер недели таблицы лидеров (одна для всех, по Иерусалиму). */
  boardWeek: number;
  /** Секунды Unix: когда очки обновлены в последний раз (при равенстве очков выше набравший раньше). */
  now: number;
  /** Сколько слов (или букв) в уроке: когда пройдены все, урок выучен целиком (+POINTS_PER_LESSON_LEARNED, один раз). */
  lessonSize: number;
}

export interface StageResult {
  progress: WordProgress;
  /** true, если именно этот этап завершил слово (начислены очки). */
  justCompleted: boolean;
  /** true, если этим словом урок выучен целиком (начислены очки за урок). */
  lessonLearned: boolean;
}

/**
 * Отмечает этап слова (или буквы) пройденным. Когда пройдены все обязательные этапы, элемент считается выученным
 * и приносит очко: у слова это все четыре этапа, у буквы три (`required`, см. `stagesFor`).
 */
export async function markStage(
  db: D1Database,
  userId: number,
  lessonId: string,
  wordId: string,
  stage: Stage,
  required: readonly Stage[] = STAGES,
  counters?: StageCounters,
): Promise<StageResult> {
  const column = STAGE_COLUMN[stage];
  // Имена столбцов берутся только из STAGE_COLUMN, подставлять в запрос пользовательский текст нельзя.
  const allDone = required.map((s) => `${STAGE_COLUMN[s]} = 1`).join(" AND ");
  // Счётчик очков растёт в том же пакете и только если слово завершено именно этим запросом (changes() относится к
  // предыдущему оператору, то есть к отметке completed_at). Повторная отметка очков не даёт. Строки user_stats к этому
  // моменту уже есть (ensureStats), иначе счётчик восстановит пересчёт.
  const counter = counters
    ? [
        db
          .prepare(
            `UPDATE user_stats SET
               words_done = words_done + ?1, letters_done = letters_done + ?2,
               lb_week_points = CASE WHEN lb_week_idx = ?3 THEN lb_week_points + 1 ELSE 1 END,
               lb_week_idx = ?3, lb_updated_at = ?4
             WHERE user_id = ?5 AND changes() > 0`,
          )
          .bind(counters.isLetter ? 0 : 1, counters.isLetter ? 1 : 0, counters.boardWeek, counters.now, userId),
        // Урок выучен целиком: отметка в lesson_learned ставится один раз (первичный ключ), и только тогда растут счётчик
        // уроков и недельные очки (changes() относится к INSERT). Два одновременно завершённых последних слова дадут
        // одну отметку.
        db
          .prepare(
            `INSERT OR IGNORE INTO lesson_learned (user_id, lesson_id)
             SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM word_progress WHERE user_id = ?1 AND lesson_id = ?2 AND completed_at IS NOT NULL) >= ?3`,
          )
          .bind(userId, lessonId, counters.lessonSize),
        db
          .prepare(
            `UPDATE user_stats SET lessons_learned = lessons_learned + 1,
               lb_week_points = CASE WHEN lb_week_idx = ?1 THEN lb_week_points ELSE 0 END + ?2,
               lb_week_idx = ?1, lb_updated_at = ?3
             WHERE user_id = ?4 AND changes() > 0`,
          )
          .bind(counters.boardWeek, POINTS_PER_LESSON_LEARNED, counters.now, userId),
      ]
    : [];
  const [, completion, ...rest] = await db.batch([
    db
      .prepare(
        `INSERT INTO word_progress (user_id, word_id, lesson_id, ${column}) VALUES (?, ?, ?, 1)
         ON CONFLICT(user_id, word_id) DO UPDATE SET ${column} = 1`,
      )
      .bind(userId, wordId, lessonId),
    db
      .prepare(
        `UPDATE word_progress SET completed_at = datetime('now')
         WHERE user_id = ? AND word_id = ? AND completed_at IS NULL
           AND ${allDone}`,
      )
      .bind(userId, wordId),
    ...counter,
    db.prepare("SELECT * FROM word_progress WHERE user_id = ? AND word_id = ?").bind(userId, wordId),
  ]);
  const row = (rest[rest.length - 1]?.results as ProgressRow[] | undefined)?.[0];
  // rest: [счётчик слова, отметка урока, счётчик урока, выборка] или только [выборка] без counters.
  const lessonLearned = counters ? (rest[1]?.meta?.changes ?? 0) > 0 : false;
  return {
    progress: toProgress(wordId, row),
    justCompleted: (completion?.meta?.changes ?? 0) > 0,
    lessonLearned,
  };
}

export interface QuizOutcome {
  passed: boolean;
  firstTimePassed: boolean;
}

export async function recordQuizAttempt(
  db: D1Database,
  userId: number,
  lessonId: string,
  correct: number,
  total: number,
  passed: boolean,
): Promise<QuizOutcome> {
  const statements = [
    db
      .prepare("INSERT INTO quiz_attempts (user_id, lesson_id, correct, total, passed) VALUES (?, ?, ?, ?, ?)")
      .bind(userId, lessonId, correct, total, passed ? 1 : 0),
  ];
  if (passed) {
    statements.push(
      db.prepare("INSERT OR IGNORE INTO lesson_passed (user_id, lesson_id) VALUES (?, ?)").bind(userId, lessonId),
    );
  }
  const results = await db.batch(statements);
  const firstTimePassed = passed && (results[1]?.meta?.changes ?? 0) > 0;
  return { passed, firstTimePassed };
}

export async function getQuizSummary(
  db: D1Database,
  userId: number,
  lessonId: string,
): Promise<{ passed: boolean; bestCorrect: number | null }> {
  const best = await db
    .prepare("SELECT MAX(correct) AS best FROM quiz_attempts WHERE user_id = ? AND lesson_id = ?")
    .bind(userId, lessonId)
    .first<{ best: number | null }>();
  // Общая викторина по всем буквам не урок и в lesson_passed не попадает: «сдана» по успешной попытке.
  const passed = await db
    .prepare(
      lessonId === ALPHABET_ALL_ID
        ? "SELECT 1 AS ok FROM quiz_attempts WHERE user_id = ? AND lesson_id = ? AND passed = 1 LIMIT 1"
        : "SELECT 1 AS ok FROM lesson_passed WHERE user_id = ? AND lesson_id = ?",
    )
    .bind(userId, lessonId)
    .first<{ ok: number }>();
  return { passed: !!passed, bestCorrect: best?.best ?? null };
}
