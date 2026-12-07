// Повторение слов (задача 10, docs/SPEC.md «Повторение»): коробки Лейтнера, подход «Повторить», «Мои слова».
//
// Состояние слова живёт в repeat_state и появляется при первом ответе. Пока строки нет, слово в первой коробке и его
// пора повторить на следующий день после изучения (initialRepeatState). Ответ проверяет сервер: выбор сверяет
// с id слова, набор с написанием. Повторённое слово засчитывается в цель дня и ритм; с 07.12.2026 за каждые 10 верных
// ответов ещё и 1 балл (счётчик user_stats.repeat_credit, `creditStatement`). Одно слово в обычном подходе можно повторить
// не чаще раза в день (после ответа оно не «пора»). «Быстрый круг» (карточки «верна ли пара?» по всем выученным
// словам) коробок не двигает, только копит верные ответы для баллов; потолка баллов нет (решение владельца 07.12.2026).
import { Hono } from "hono";
import { lessons } from "@milav/content";
import {
  BLITZ_FETCH,
  BLITZ_MAX_ANSWERS,
  BLITZ_MIN_WORDS,
  PAID_LESSONS_OPEN,
  ALL_REPEAT_TYPES,
  blitzCorrect,
  creditPoints,
  creditProgress,
  REPEAT_FORM_SHARE,
  applyRepeatAnswer,
  formQuestion,
  formSound,
  isFormRepeatType,
  verbForms,
  chooseRepeatWords,
  initialRepeatState,
  isRepeatDue,
  lessonOpenWithoutPurchase,
  localEpochDay,
  parseDbTime,
  repeatDueIn,
  repeatSummary,
  repeatTypesFor,
  utcEpochDay,
  type BlitzAnswerRequest,
  type BlitzAnswerResponse,
  type BlitzCard,
  type BlitzSessionResponse,
  type Lesson,
  type MyWordsResponse,
  type RepeatAnswerResponse,
  type RepeatQuestion,
  type RepeatSessionResponse,
  type RepeatState,
  type RepeatSummary,
  type RepeatType,
  type RepeatWord,
  type Word,
} from "@milav/shared";
import { requireUser } from "./auth";
import { parseJson, readBodyLimited } from "./body";
import type { AppEnv } from "./env";
import { boardWeekNow } from "./board";
import { nowSeconds, repeatBlitzOn, repeatOn, statsFor } from "./play";
import { secureRandom, type Rng } from "./quizGen";
import { rateLimit } from "./rateLimit";
import { verifyTyped } from "./stageProof";
import { recordRepeatAnswer } from "./stats";
import { logEvent } from "./telemetry";

/** Слова по id: поиск за один шаг (findWord перебирает все уроки, а слов будет 2000). */
const WORDS = new Map<string, { lesson: Lesson; word: Word }>(
  lessons.flatMap((lesson) => lesson.words.map((word) => [word.id, { lesson, word }] as const)),
);

/** Слово доступно для повторения: оно есть в контенте и урок открыт (платные уроки после Stars, задача 8). */
function repeatable(wordId: string): { lesson: Lesson; word: Word } | undefined {
  const found = WORDS.get(wordId);
  return found && lessonOpenWithoutPurchase(found.lesson, PAID_LESSONS_OPEN) ? found : undefined;
}

export function toRepeatWord(lesson: Lesson, w: Word): RepeatWord {
  return {
    id: w.id,
    lessonId: lesson.id,
    he: w.he,
    translit: w.translit,
    ru: w.ru,
    ...(w.niqqud ? { niqqud: w.niqqud } : {}),
    ...(w.audio ? { audio: w.audio } : {}),
  };
}

interface LearnedRow {
  word_id: string;
  completed_at: string;
  box: number | null;
  due_day: number | null;
  best_box: number | null;
  reps: number | null;
  lapses: number | null;
}

export interface LearnedItem extends RepeatState {
  wordId: string;
  lesson: Lesson;
  word: Word;
  /** Строка в repeat_state уже есть (иначе состояние начальное). */
  stored: boolean;
}

const LEARNED_SQL = `
SELECT wp.word_id, wp.completed_at, r.box, r.due_day, r.best_box, r.reps, r.lapses
FROM word_progress wp LEFT JOIN repeat_state r ON r.user_id = wp.user_id AND r.word_id = wp.word_id
WHERE wp.user_id = ? AND wp.completed_at IS NOT NULL AND wp.lesson_id NOT LIKE 'alphabet-%'`;

function toItem(row: LearnedRow): LearnedItem | null {
  const found = repeatable(row.word_id);
  if (!found) return null;
  const ms = parseDbTime(row.completed_at);
  const state: RepeatState =
    row.box !== null && row.due_day !== null
      ? { box: row.box, dueDay: row.due_day, bestBox: row.best_box ?? row.box, reps: row.reps ?? 0, lapses: row.lapses ?? 0 }
      : initialRepeatState(Number.isNaN(ms) ? 0 : utcEpochDay(ms));
  return { wordId: row.word_id, lesson: found.lesson, word: found.word, stored: row.box !== null, ...state };
}

/** Все выученные слова пользователя (буквы алфавита не повторяются) с их коробками. Один запрос. */
export async function loadLearned(db: D1Database, userId: number, wordId?: string): Promise<LearnedItem[]> {
  const sql = wordId ? `${LEARNED_SQL} AND wp.word_id = ?` : LEARNED_SQL;
  const stmt = wordId ? db.prepare(sql).bind(userId, wordId) : db.prepare(sql).bind(userId);
  const { results } = await stmt.all<LearnedRow>();
  return results.map(toItem).filter((i): i is LearnedItem => i !== null);
}

/** Сводка для главной (/api/home). */
export async function repeatSummaryFor(db: D1Database, userId: number, tz: string, now: number): Promise<RepeatSummary> {
  return repeatSummary(await loadLearned(db, userId), localEpochDay(tz, now * 1000));
}

/**
 * Сколько слов пора повторить у нескольких учеников, одним запросом SQL (для напоминаний бота: за один запуск таймера
 * число обращений к базе ограничено). У каждого свой местный день. У слова без строки повторения день считается так же,
 * как в initialRepeatState: день изучения по UTC плюс один. Доступ к платным урокам здесь не проверяется: для текста
 * напоминания это неважно. В D1 до 100 параметров в запросе (по 2 на ученика), поэтому список уходит частями по
 * COUNT_DUE_CHUNK учеников: пачка напоминаний может быть любой (03.12.2026: SEND_BATCH 300 на платном тарифе).
 */
export async function countDueForReminders(db: D1Database, list: readonly { userId: number; day: number }[]): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  for (let i = 0; i < list.length; i += COUNT_DUE_CHUNK) await countDueChunk(db, list.slice(i, i + COUNT_DUE_CHUNK), out);
  return out;
}

/** Учеников в одном запросе countDueForReminders: 2 параметра на ученика, предел D1 100. */
export const COUNT_DUE_CHUNK = 50;

async function countDueChunk(db: D1Database, list: readonly { userId: number; day: number }[], out: Map<number, number>): Promise<void> {
  if (list.length === 0) return;
  const values = list.map(() => "(?, ?)").join(", ");
  const { results } = await db
    .prepare(
      `WITH t(uid, day) AS (VALUES ${values})
       SELECT t.uid AS uid, COUNT(*) AS n
       FROM t JOIN word_progress wp ON wp.user_id = t.uid
         LEFT JOIN repeat_state r ON r.user_id = wp.user_id AND r.word_id = wp.word_id
       WHERE wp.completed_at IS NOT NULL AND wp.lesson_id NOT LIKE 'alphabet-%'
         AND COALESCE(r.due_day, CAST(julianday(wp.completed_at) - 2440587.5 AS INTEGER) + 1) <= t.day
       GROUP BY t.uid`,
    )
    .bind(...list.flatMap((x) => [x.userId, x.day]))
    .all<{ uid: number; n: number }>();
  for (const r of results) out.set(r.uid, r.n);
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * Подход «Повторить»: до REPEAT_SESSION_SIZE слов, которые пора повторить, по одному упражнению на слово.
 * Неверные варианты берутся из того же урока (слова одной темы, как в викторине).
 */
export function buildRepeatSession(items: readonly LearnedItem[], today: number, rng: Rng = secureRandom): Omit<RepeatSessionResponse, "summary"> {
  const chosen = chooseRepeatWords(items, today);
  const types = repeatTypesFor(chosen.length, rng);
  const words: Record<string, RepeatWord> = {};
  const questions: RepeatQuestion[] = chosen.map((item, i) => {
    const type = types[i]!;
    words[item.wordId] = toRepeatWord(item.lesson, item.word);
    // Глагол примерно в половине случаев спрашивается формой (решение владельца 17.10).
    if (item.word.verb && rng() < REPEAT_FORM_SHARE) {
      const q = formQuestion(item.word, rng);
      if (q) {
        return {
          wordId: item.wordId,
          type: q.kind === "pick" ? "form-pick" : "form-name",
          options: [],
          form: {
            id: q.correctId,
            slot: q.slot,
            niqqud: q.form.niqqud,
            translit: q.form.translit,
            ...(q.form.audio ? { audio: q.form.audio } : {}),
            options: q.options,
          },
        };
      }
    }
    if (type === "type") return { wordId: item.wordId, type, options: [] };
    const distractors = shuffle(
      item.lesson.words.filter((w) => w.id !== item.wordId && w.ru !== item.word.ru && w.he !== item.word.he),
      rng,
    ).slice(0, 3);
    for (const d of distractors) words[d.id] = toRepeatWord(item.lesson, d);
    return { wordId: item.wordId, type, options: shuffle([item.wordId, ...distractors.map((d) => d.id)], rng) };
  });
  return { questions, words };
}

/**
 * Оператор «записать итог повторения в счётчики ученика»: повторы и прочные слова, верные ответы для баллов и, когда
 * набирается очередной балл, недельные очки таблицы лидеров. В SQLite все выражения в SET считаются по старой строке,
 * поэтому целая часть от деления на 10 до и после даёт ровно число полученных баллов (CAST: деление должно быть целым, даже если число пришло как дробное). `afterWrite`: оператор идёт
 * сразу за записью коробки и срабатывает, только если она прошла (changes() относится к предыдущему оператору).
 */
export function creditStatement(
  db: D1Database,
  userId: number,
  delta: { repeats: number; mastered: number; credit: number },
  now: number,
  afterWrite: boolean,
): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE user_stats SET
         repeats_done = repeats_done + ?1,
         words_mastered = words_mastered + ?2,
         lb_week_points = CASE WHEN lb_week_idx = ?4 THEN lb_week_points ELSE 0 END + CAST(repeat_credit + ?3 AS INTEGER) / 10 - repeat_credit / 10,
         lb_updated_at = CASE WHEN CAST(repeat_credit + ?3 AS INTEGER) / 10 > repeat_credit / 10 THEN ?5 ELSE lb_updated_at END,
         lb_week_idx = ?4,
         repeat_credit = repeat_credit + ?3
       WHERE user_id = ?6${afterWrite ? " AND changes() > 0" : ""}`,
    )
    .bind(delta.repeats, delta.mastered, delta.credit, boardWeekNow(now), now, userId);
}

/**
 * Карточки «Быстрого круга»: слова по кругу из всех выученных (одно слово не идёт два раза подряд), в половине случаев
 * показан перевод соседнего слова того же урока (как неверные варианты в подходе). Слово без соседей всегда с верной парой.
 */
export function buildBlitzCards(
  items: readonly LearnedItem[],
  n: number,
  rng: Rng = secureRandom,
): { cards: BlitzCard[]; words: Record<string, RepeatWord> } {
  const cards: BlitzCard[] = [];
  const words: Record<string, RepeatWord> = {};
  if (items.length === 0) return { cards, words };
  let pool: LearnedItem[] = [];
  let last = "";
  while (cards.length < n) {
    if (pool.length === 0) {
      pool = shuffle(items.slice(), rng);
      if (pool.length > 1 && pool[0]!.wordId === last) pool.push(pool.shift()!);
    }
    const item = pool.shift()!;
    last = item.wordId;
    words[item.wordId] = toRepeatWord(item.lesson, item.word);
    let shownId = item.wordId;
    if (rng() < 0.5) {
      const others = item.lesson.words.filter((w) => w.id !== item.wordId && w.ru !== item.word.ru && w.he !== item.word.he);
      const pick = others.length > 0 ? others[Math.floor(rng() * others.length)]! : undefined;
      if (pick) {
        shownId = pick.id;
        words[pick.id] = toRepeatWord(item.lesson, pick);
      }
    }
    cards.push({ wordId: item.wordId, shownId });
  }
  return { cards, words };
}

async function readJson<T>(request: Request): Promise<T | null> {
  const bytes = await readBodyLimited(request, 8 * 1024);
  return bytes ? parseJson<T>(bytes) : null;
}

export const repeatRoutes = new Hono<AppEnv>();

// Функция выключена в панели («Повторение слов»): маршруты отвечают 403, приложение прячет карточку.
repeatRoutes.use("/api/repeat/*", requireUser, async (c, next) => {
  if (!(await repeatOn(c.env, c.get("user").id))) return c.json({ error: "feature_off" }, 403);
  await next();
});

// Новый подход: слова, которые пора повторить, и упражнения к ним. Ничего не пишет (кроме ленивой строки счётчиков).
repeatRoutes.get("/api/repeat/session", async (c) => {
  const user = c.get("user");
  const now = nowSeconds();
  const stats = await statsFor(c.env, user, now);
  const today = localEpochDay(stats.tz, now * 1000);
  const items = await loadLearned(c.env.DB, user.id);
  const body: RepeatSessionResponse = { ...buildRepeatSession(items, today), summary: repeatSummary(items, today) };
  if (body.questions.length > 0) logEvent("repeat_start", { uid: user.id, words: body.questions.length });
  return c.json(body);
});

// Ответ на одно слово: { wordId, type, choice | typed | giveUp }.
repeatRoutes.post("/api/repeat/answer", rateLimit("repeat"), async (c) => {
  const user = c.get("user");
  const body = await readJson<{ wordId?: unknown; type?: unknown; form?: unknown; choice?: unknown; typed?: unknown; giveUp?: unknown }>(c.req.raw);
  if (!body || typeof body.wordId !== "string" || !ALL_REPEAT_TYPES.includes(body.type as RepeatType)) {
    return c.json({ error: "bad_request" }, 400);
  }
  const type = body.type as RepeatType;
  const found = WORDS.get(body.wordId);
  if (!found) return c.json({ error: "word_not_found" }, 404);
  if (!repeatable(body.wordId)) return c.json({ error: "subscription_required" }, 403);

  let correct: boolean;
  if (isFormRepeatType(type)) {
    // Форма глагола: спрашиваемая форма и выбранная должны быть формами этого глагола. Верно, если выбранная пишется
    // так же (с огласовками) или звучит так же: у одинаково написанных форм (будущее «ты (м.)» и «она») и у форм, звучащих
    // одинаково (нифъаль: прошедшее 3ms и настоящее ms), оба ответа верны.
    const forms = found.word.verb ? verbForms(found.word.verb) : [];
    const formOf = (id: unknown) => (typeof id === "string" ? forms.find((f) => `${f.tense}:${f.key}` === id) : undefined);
    const asked = formOf(body.form);
    if (!asked) return c.json({ error: "bad_form" }, 400);
    if (body.giveUp === true) correct = false;
    else {
      const chosen = formOf(body.choice);
      if (!chosen) return c.json({ error: "bad_choice" }, 400);
      correct = chosen.form.niqqud === asked.form.niqqud || formSound(chosen.form) === formSound(asked.form);
    }
  } else if (body.giveUp === true) correct = false;
  else if (type === "type") {
    const proof = verifyTyped(found.word, body.typed);
    if (!proof.ok && proof.status === 400) return c.json({ error: "proof_required" }, 400);
    correct = proof.ok;
  } else {
    if (typeof body.choice !== "string" || body.choice.length > 128) return c.json({ error: "bad_choice" }, 400);
    correct = body.choice === body.wordId;
  }

  const now = nowSeconds();
  const stats = await statsFor(c.env, user, now);
  const today = localEpochDay(stats.tz, now * 1000);
  const [item] = await loadLearned(c.env.DB, user.id, body.wordId);
  if (!item) return c.json({ error: "not_learned" }, 409);
  if (!isRepeatDue(item, today)) return c.json({ error: "not_due", dueIn: repeatDueIn(item.dueDay, today) }, 409);

  const { state, mastered } = applyRepeatAnswer(item, correct, today);
  const db = c.env.DB;
  // Запись со сравнением: параллельный ответ на то же слово не засчитается дважды. Счётчики для бейджей растут
  // в том же пакете и только если ответ записан (changes() относится к предыдущему оператору).
  const write = item.stored
    ? db
        .prepare(
          `UPDATE repeat_state SET box = ?, due_day = ?, best_box = ?, reps = ?, lapses = ?, last_day = ?
           WHERE user_id = ? AND word_id = ? AND box = ? AND due_day = ? AND reps = ? AND lapses = ?`,
        )
        .bind(state.box, state.dueDay, state.bestBox, state.reps, state.lapses, today, user.id, item.wordId, item.box, item.dueDay, item.reps, item.lapses)
    : db
        .prepare(
          `INSERT OR IGNORE INTO repeat_state (user_id, word_id, lesson_id, box, due_day, best_box, reps, lapses, last_day)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(user.id, item.wordId, item.lesson.id, state.box, state.dueDay, state.bestBox, state.reps, state.lapses, today);
  const delta = { repeats: correct ? 1 : 0, mastered: mastered ? 1 : 0 };
  const [written] = await db.batch([write, creditStatement(db, user.id, { ...delta, credit: delta.repeats }, now, true)]);
  if ((written?.meta?.changes ?? 0) === 0) return c.json({ error: "answer_conflict" }, 409);

  const play = await recordRepeatAnswer(db, stats, delta, now);
  logEvent("repeat_answer", { uid: user.id, word: item.wordId, type, correct, box: state.box });
  const credit = stats.repeatCredit + delta.repeats;
  const response: RepeatAnswerResponse = {
    correct,
    box: state.box,
    dueIn: repeatDueIn(state.dueDay, today),
    points: creditPoints(credit) - creditPoints(stats.repeatCredit),
    creditProgress: creditProgress(credit),
    play,
  };
  return c.json(response);
});

// «Быстрый круг»: карточки «верна ли пара?» по всем выученным словам. Ничего не пишет.
repeatRoutes.get("/api/repeat/blitz", async (c) => {
  const user = c.get("user");
  if (!(await repeatBlitzOn(c.env, user.id))) return c.json({ error: "feature_off" }, 403);
  const now = nowSeconds();
  const stats = await statsFor(c.env, user, now);
  const items = await loadLearned(c.env.DB, user.id);
  if (items.length < BLITZ_MIN_WORDS) return c.json({ error: "not_enough_words", learned: items.length }, 409);
  const { cards, words } = buildBlitzCards(items, BLITZ_FETCH);
  const body: BlitzSessionResponse = { cards, words, creditProgress: creditProgress(stats.repeatCredit), learned: items.length };
  logEvent("blitz_start", { uid: user.id, learned: items.length });
  return c.json(body);
});

// Пачка ответов «Быстрого круга»: { answers: [{ wordId, shownId, yes }] }. Верность считает сервер; коробки не двигаются,
// верные ответы копятся для баллов (1 балл за 10, потолка нет). Слово должно быть выучено этим учеником.
repeatRoutes.post("/api/repeat/blitz", rateLimit("blitz"), async (c) => {
  const user = c.get("user");
  if (!(await repeatBlitzOn(c.env, user.id))) return c.json({ error: "feature_off" }, 403);
  const body = await readJson<Partial<BlitzAnswerRequest>>(c.req.raw);
  const list = body?.answers;
  if (!Array.isArray(list) || list.length === 0 || list.length > BLITZ_MAX_ANSWERS) return c.json({ error: "bad_request" }, 400);
  const answers: { wordId: string; shownId: string; yes: boolean }[] = [];
  for (const a of list as Record<string, unknown>[]) {
    if (!a || typeof a.wordId !== "string" || typeof a.shownId !== "string" || typeof a.yes !== "boolean" || a.wordId.length > 128 || a.shownId.length > 128) {
      return c.json({ error: "bad_request" }, 400);
    }
    answers.push({ wordId: a.wordId, shownId: a.shownId, yes: a.yes });
  }

  // Какие из слов ответов ученик действительно выучил (один запрос, до 26 параметров).
  const ids = [...new Set(answers.map((a) => a.wordId))];
  const { results } = await c.env.DB
    .prepare(
      `SELECT word_id FROM word_progress WHERE user_id = ? AND completed_at IS NOT NULL AND lesson_id NOT LIKE 'alphabet-%'
         AND word_id IN (${ids.map(() => "?").join(", ")})`,
    )
    .bind(user.id, ...ids)
    .all<{ word_id: string }>();
  const learned = new Set(results.map((r) => r.word_id).filter((id) => repeatable(id)));
  const accepted = answers.filter((a) => learned.has(a.wordId) && WORDS.has(a.shownId));
  const correct = accepted.filter((a) => blitzCorrect(a, a.yes)).length;

  const now = nowSeconds();
  const stats = await statsFor(c.env, user, now);
  if (correct > 0) await creditStatement(c.env.DB, user.id, { repeats: 0, mastered: 0, credit: correct }, now, false).run();
  const credit = stats.repeatCredit + correct;
  const response: BlitzAnswerResponse = {
    accepted: accepted.length,
    correct,
    points: creditPoints(credit) - creditPoints(stats.repeatCredit),
    creditProgress: creditProgress(credit),
  };
  logEvent("blitz_answers", { uid: user.id, n: accepted.length, correct, points: response.points });
  return c.json(response);
});

// «Мои слова»: все выученные слова с коробками, сначала те, что пора повторить.
repeatRoutes.get("/api/repeat/words", async (c) => {
  const user = c.get("user");
  const now = nowSeconds();
  const stats = await statsFor(c.env, user, now);
  const today = localEpochDay(stats.tz, now * 1000);
  const items = await loadLearned(c.env.DB, user.id);
  const body: MyWordsResponse = {
    items: items
      .map((i) => ({ word: toRepeatWord(i.lesson, i.word), box: i.box, dueIn: repeatDueIn(i.dueDay, today), reps: i.reps, lapses: i.lapses }))
      .sort((a, b) => a.dueIn - b.dueIn || a.box - b.box || a.word.ru.localeCompare(b.word.ru, "ru")),
    summary: repeatSummary(items, today),
  };
  return c.json(body);
});
