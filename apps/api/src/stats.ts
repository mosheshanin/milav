// Счётчики, ритм и бейджи пользователя в D1 (таблицы user_stats и user_badges, миграция 0005).
// Описание и расчёт расхода: docs/GAMIFICATION.md, разделы 5, 9 и 11.
import { catalog, contentInfo, getAnyLesson } from "@milav/content";
import {
  ALPHABET_ALL_ID,
  BADGE_POINTS,
  DEFAULT_DAILY_GOAL,
  DEFAULT_LEARNER_GENDER,
  DEFAULT_TZ,
  EMPTY_PLAY,
  LEADERBOARD_DEFAULT_OPTIN,
  LEADERBOARD_TZ,
  REPEAT_LAST_BOX,
  SECTION_BITS,
  applyActivity,
  closedTopics,
  crossedBadges,
  eligibleBadges,
  isGender,
  isValidTimeZone,
  lessonItems,
  localEpochDay,
  parseDbTime,
  popcount,
  statusForPassedLessons,
  totalPoints,
  utcEpochDay,
  viewPlay,
  weekIndex,
  type Gender,
  type Metrics,
  type PlayState,
  type StatusInfo,
} from "@milav/shared";
import { boardWeekNow } from "./board";
import { noteStudiedStatement } from "./reminderSends";

/** Сведения о контенте считаются один раз: контент не меняется, пока работает Worker. */
export const INFO = contentInfo();

export interface Stats {
  userId: number;
  wordsDone: number;
  lettersDone: number;
  passedLessons: number;
  alphabetLessons: number;
  /** Общая викторина по всем буквам сдана (0/1, миграция 0012): она не урок, но за неё есть бейдж. */
  alphabetAll: number;
  perfectQuizzes: number;
  topicsClosed: number;
  sectionsMask: number;
  /** Повторение слов: сколько раз вспомнил и сколько слов дошло до последней коробки. */
  repeatsDone: number;
  wordsMastered: number;
  /** Сколько раз занял первое, второе и третье место по итогам недели (weekAwards.ts). */
  weekGold: number;
  weekSilver: number;
  weekBronze: number;
  /** Верных ответов в повторении за всё время: за каждые 10 один балл (миграция 0018, `creditPoints`). */
  repeatCredit: number;
  /** Уроки, выученные целиком (все слова или буквы; миграция 0022, отметки в lesson_learned). */
  lessonsLearned: number;
  /** Сумма очков за полученные бейджи (BADGE_POINTS по редкости, миграция 0022). */
  badgePoints: number;
  tz: string;
  tzChangedDay: number;
  /** Дни, недели ритма, цель дня и возвращения (минимальный конечный автомат из пакета shared). */
  play: PlayState;
  dailyGoal: number;
  lbOptin: boolean;
  lbBanned: boolean;
  lbWeekIdx: number;
  lbWeekPoints: number;
  lbUpdatedAt: number;
  cohortWeek: number;
  cohortExcluded: boolean;
  /** Род ученика для фраз-примеров (миграция 0010). */
  gender: Gender;
  /** Выключил «Новости о приложении» (миграция 0017). */
  newsOff: boolean;
  badgesVer: number;
  createdAt: number;
}

interface StatsRow {
  user_id: number;
  words_done: number;
  letters_done: number;
  passed_lessons: number;
  alphabet_lessons: number;
  alphabet_all: number | null;
  perfect_quizzes: number;
  topics_closed: number;
  sections_mask: number;
  repeats_done: number;
  words_mastered: number;
  week_gold?: number | null;
  week_silver?: number | null;
  week_bronze?: number | null;
  repeat_credit?: number | null;
  lessons_learned?: number | null;
  badge_points?: number | null;
  returns: number;
  tz: string;
  tz_changed_day: number;
  active_days: number;
  last_day: number;
  week_idx: number;
  week_days: number;
  week_words: number;
  rhythm_weeks: number;
  rhythm_hist: number;
  prev_week_idx: number;
  prev_week_days: number;
  prev_week_words: number;
  daily_goal: number;
  goal_day: number;
  goal_words: number;
  goal_days: number;
  lb_optin: number;
  lb_banned: number;
  lb_week_idx: number;
  lb_week_points: number;
  lb_updated_at: number;
  cohort_week: number;
  cohort_excluded: number;
  gender: string | null;
  news_off?: number;
  badges_ver: number;
  created_at: number;
}

function fromRow(r: StatsRow): Stats {
  return {
    userId: r.user_id,
    wordsDone: r.words_done,
    lettersDone: r.letters_done,
    passedLessons: r.passed_lessons,
    alphabetLessons: r.alphabet_lessons,
    alphabetAll: r.alphabet_all ?? 0,
    perfectQuizzes: r.perfect_quizzes,
    topicsClosed: r.topics_closed,
    sectionsMask: r.sections_mask,
    repeatsDone: r.repeats_done ?? 0,
    wordsMastered: r.words_mastered ?? 0,
    weekGold: r.week_gold ?? 0,
    weekSilver: r.week_silver ?? 0,
    weekBronze: r.week_bronze ?? 0,
    repeatCredit: r.repeat_credit ?? 0,
    lessonsLearned: r.lessons_learned ?? 0,
    badgePoints: r.badge_points ?? 0,
    tz: r.tz,
    tzChangedDay: r.tz_changed_day,
    play: {
      activeDays: r.active_days,
      lastDay: r.last_day,
      weekIdx: r.week_idx,
      weekDays: r.week_days,
      weekWords: r.week_words,
      rhythmWeeks: r.rhythm_weeks,
      rhythmHist: r.rhythm_hist,
      prevWeekIdx: r.prev_week_idx,
      prevWeekDays: r.prev_week_days,
      prevWeekWords: r.prev_week_words,
      returns: r.returns,
      goalDay: r.goal_day,
      goalWords: r.goal_words,
      goalDays: r.goal_days,
    },
    dailyGoal: r.daily_goal,
    lbOptin: !!r.lb_optin,
    lbBanned: !!r.lb_banned,
    lbWeekIdx: r.lb_week_idx,
    lbWeekPoints: r.lb_week_points,
    lbUpdatedAt: r.lb_updated_at,
    cohortWeek: r.cohort_week,
    cohortExcluded: !!r.cohort_excluded,
    gender: isGender(r.gender) ? r.gender : DEFAULT_LEARNER_GENDER,
    newsOff: !!r.news_off,
    badgesVer: r.badges_ver,
    createdAt: r.created_at,
  };
}

/** Счётчики, по которым выдаются бейджи. */
export function metricsOf(s: Stats): Metrics {
  return {
    words: s.wordsDone,
    letters: s.lettersDone,
    lessons: s.passedLessons,
    alphabetLessons: s.alphabetLessons,
    alphabetAll: s.alphabetAll,
    perfectQuizzes: s.perfectQuizzes,
    topicsClosed: s.topicsClosed,
    sections: popcount(s.sectionsMask),
    activeDays: s.play.activeDays,
    rhythmWeeks: s.play.rhythmWeeks,
    goalDays: s.play.goalDays,
    returns: s.play.returns,
    repeats: s.repeatsDone,
    weekGold: s.weekGold,
    weekSilver: s.weekSilver,
    weekBronze: s.weekBronze,
    mastered: s.wordsMastered,
  };
}

export interface Totals {
  points: number;
  passedLessons: number;
  status: StatusInfo;
}

/** Очки и статус из счётчиков (правила очков: `totalPoints`, docs/GAMIFICATION.md, раздел 6). */
export function totalsOf(s: Stats): Totals {
  return {
    points: totalPoints(s),
    passedLessons: s.passedLessons,
    status: statusForPassedLessons(s.passedLessons),
  };
}

export async function loadStats(db: D1Database, userId: number): Promise<Stats | null> {
  const row = await db.prepare("SELECT * FROM user_stats WHERE user_id = ?").bind(userId).first<StatsRow>();
  return row ? fromRow(row) : null;
}

/** Id сданных уроков пользователя. */
export async function loadPassedIds(db: D1Database, userId: number): Promise<Set<string>> {
  const { results } = await db.prepare("SELECT lesson_id FROM lesson_passed WHERE user_id = ?").bind(userId).all<{ lesson_id: string }>();
  return new Set(results.map((r) => r.lesson_id));
}

const isAlphabetId = (lessonId: string): boolean => (getAnyLesson(lessonId)?.section ?? (lessonId.startsWith("alphabet-") ? "alphabet" : "")) === "alphabet";

/** Время из базы в секундах Unix; битая строка даёт `fallback`. */
function dbSeconds(value: string | null | undefined, fallback: number): number {
  const ms = value ? parseDbTime(value) : NaN;
  return Number.isNaN(ms) ? fallback : Math.floor(ms / 1000);
}

/** Моменты событий по счётчикам (секунды Unix, по возрастанию): из них восстанавливается дата бейджей задним числом. */
interface Timelines {
  words: number[];
  letters: number[];
  lessons: number[];
  alphabetLessons: number[];
  alphabetAll: number[];
  activeDays: number[];
}

interface Recount {
  stats: Stats;
  passed: Set<string>;
  timelines: Timelines;
  /** Уроки, выученные целиком (все слова или буквы пройдены). */
  learnedLessons: string[];
}

/**
 * Пересчёт всех счётчиков по таблицам прогресса. Нужен один раз на пользователя (при первом запросе после выпуска):
 * так подхватывается прежний прогресс. Цель дня задним числом не засчитывается (цель появилась только сейчас).
 */
async function recount(db: D1Database, userId: number, tz: string, now: number): Promise<Recount> {
  const [progress, passedRows, attemptRows, userRows, repeatRows, badgeRows] = await db.batch([
    db.prepare("SELECT lesson_id, completed_at FROM word_progress WHERE user_id = ? AND completed_at IS NOT NULL").bind(userId),
    db.prepare("SELECT lesson_id, first_passed_at FROM lesson_passed WHERE user_id = ?").bind(userId),
    db.prepare("SELECT lesson_id, correct, total, passed, created_at FROM quiz_attempts WHERE user_id = ?").bind(userId),
    db.prepare("SELECT created_at FROM users WHERE id = ?").bind(userId),
    db.prepare(`SELECT COALESCE(SUM(reps), 0) AS reps, COALESCE(SUM(best_box >= ${REPEAT_LAST_BOX}), 0) AS mastered FROM repeat_state WHERE user_id = ?`).bind(userId),
    db.prepare("SELECT badge_id FROM user_badges WHERE user_id = ?").bind(userId),
  ]);
  const repeat = (repeatRows?.results?.[0] as { reps?: number; mastered?: number } | undefined) ?? {};

  const timelines: Timelines = { words: [], letters: [], lessons: [], alphabetLessons: [], alphabetAll: [], activeDays: [] };
  const dayWords = new Map<number, number>();
  const addDay = (seconds: number, words: number) => {
    const day = localEpochDay(tz, seconds * 1000);
    dayWords.set(day, (dayWords.get(day) ?? 0) + words);
  };

  let wordsDone = 0;
  let lettersDone = 0;
  const perLesson = new Map<string, number>();
  for (const r of (progress?.results ?? []) as { lesson_id: string; completed_at: string }[]) {
    perLesson.set(r.lesson_id, (perLesson.get(r.lesson_id) ?? 0) + 1);
    const at = dbSeconds(r.completed_at, now);
    if (isAlphabetId(r.lesson_id)) {
      lettersDone += 1;
      timelines.letters.push(at);
    } else {
      wordsDone += 1;
      timelines.words.push(at);
    }
    addDay(at, 1);
  }

  const passed = new Set<string>();
  let alphabetLessons = 0;
  let sectionsMask = 0;
  for (const r of (passedRows?.results ?? []) as { lesson_id: string; first_passed_at: string }[]) {
    passed.add(r.lesson_id);
    const at = dbSeconds(r.first_passed_at, now);
    timelines.lessons.push(at);
    const lesson = getAnyLesson(r.lesson_id);
    if (lesson) sectionsMask |= SECTION_BITS[lesson.section] ?? 0;
    if (isAlphabetId(r.lesson_id)) {
      alphabetLessons += 1;
      timelines.alphabetLessons.push(at);
    }
  }

  // Попытки: безошибочные викторины (по одной на урок) и дни, в которые викторина была завершена. Прерванная викторина
  // нигде не записана, поэтому «сдан с первой попытки» и «после неудачи» посчитать нельзя: завершённая викторина всегда сдана.
  const perfectLessons = new Set<string>();
  for (const a of (attemptRows?.results ?? []) as { lesson_id: string; correct: number; total: number; passed: number; created_at: string }[]) {
    // Общая викторина по всем буквам не урок: в безошибочные уроки не идёт, у неё своя отметка «сдана».
    if (a.lesson_id === ALPHABET_ALL_ID) {
      if (a.passed) timelines.alphabetAll.push(dbSeconds(a.created_at, now));
    } else if (a.correct === a.total) perfectLessons.add(a.lesson_id);
    addDay(dbSeconds(a.created_at, now), 0);
  }
  const perfectQuizzes = perfectLessons.size;

  // Дни занятий проигрываются тем же автоматом, что и живые события.
  let play: PlayState = EMPTY_PLAY;
  for (const day of [...dayWords.keys()].sort((a, b) => a - b)) {
    const result = applyActivity(play, { day, words: dayWords.get(day)! }, 0);
    if (result.newDay) timelines.activeDays.push(day * 86_400);
    play = result.state;
  }

  const learnedLessons = [...perLesson].filter(([id, n]) => {
    const lesson = getAnyLesson(id);
    return !!lesson && n >= lessonItems(lesson).length;
  }).map(([id]) => id);

  const created = dbSeconds((userRows?.results?.[0] as { created_at?: string } | undefined)?.created_at, now);
  for (const list of Object.values(timelines)) list.sort((a: number, b: number) => a - b);

  const stats: Stats = {
    userId,
    wordsDone,
    lettersDone,
    passedLessons: passed.size,
    alphabetLessons,
    alphabetAll: timelines.alphabetAll.length > 0 ? 1 : 0,
    // Призовые места не пересчитываются из прогресса: строки ещё нет, значит и наград не было.
    weekGold: 0,
    weekSilver: 0,
    weekBronze: 0,
    perfectQuizzes,
    topicsClosed: closedTopics(INFO, passed).size,
    sectionsMask,
    repeatsDone: repeat.reps ?? 0,
    wordsMastered: repeat.mastered ?? 0,
    repeatCredit: 0,
    lessonsLearned: learnedLessons.length,
    // Очки уже полученных бейджей; за недостающие очки добавит выдача задним числом (reconcileBadges) после создания строки.
    badgePoints: badgePointsOf(((badgeRows?.results ?? []) as { badge_id: string }[]).map((r) => r.badge_id)),
    tz,
    tzChangedDay: 0,
    play,
    dailyGoal: DEFAULT_DAILY_GOAL,
    lbOptin: LEADERBOARD_DEFAULT_OPTIN,
    lbBanned: false,
    lbWeekIdx: 0,
    lbWeekPoints: 0,
    lbUpdatedAt: 0,
    cohortWeek: weekIndex(localEpochDay(LEADERBOARD_TZ, created * 1000)),
    cohortExcluded: false,
    gender: DEFAULT_LEARNER_GENDER,
    newsOff: false,
    badgesVer: 0,
    createdAt: now,
  };
  return { stats, passed, timelines, learnedLessons };
}

const INSERT_STATS = `
INSERT OR IGNORE INTO user_stats (
  user_id, words_done, letters_done, passed_lessons, alphabet_lessons, perfect_quizzes,
  topics_closed, sections_mask, returns, tz, tz_changed_day, active_days, last_day, week_idx, week_days, week_words,
  rhythm_weeks, rhythm_hist, prev_week_idx, prev_week_days, prev_week_words, daily_goal, goal_day, goal_words, goal_days,
  lb_optin, lb_banned, lb_week_idx, lb_week_points, lb_updated_at, cohort_week, cohort_excluded, badges_ver, created_at,
  repeats_done, words_mastered, alphabet_all, lessons_learned, badge_points
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

function insertStatement(db: D1Database, s: Stats) {
  const p = s.play;
  return db
    .prepare(INSERT_STATS)
    .bind(
      s.userId, s.wordsDone, s.lettersDone, s.passedLessons, s.alphabetLessons, s.perfectQuizzes,
      s.topicsClosed, s.sectionsMask, p.returns, s.tz, s.tzChangedDay, p.activeDays, p.lastDay, p.weekIdx, p.weekDays, p.weekWords,
      p.rhythmWeeks, p.rhythmHist, p.prevWeekIdx, p.prevWeekDays, p.prevWeekWords, s.dailyGoal, p.goalDay, p.goalWords, p.goalDays,
      s.lbOptin ? 1 : 0, s.lbBanned ? 1 : 0, s.lbWeekIdx, s.lbWeekPoints, s.lbUpdatedAt, s.cohortWeek, s.cohortExcluded ? 1 : 0,
      s.badgesVer, s.createdAt,
      s.repeatsDone, s.wordsMastered, s.alphabetAll, s.lessonsLearned, s.badgePoints,
    );
}

export interface EnsureOptions {
  /** Часовой пояс из заголовка приложения: используется только при создании строки. */
  tz?: string;
  /** Цель дня нового ученика (настройка из панели); используется только при создании строки. */
  dailyGoal?: number;
  now: number;
}

/**
 * Счётчики пользователя. Строка создаётся лениво пересчётом из таблиц прогресса, вместе с бейджами задним числом.
 * Пользователь уже должен быть в users (внешний ключ).
 */
export async function ensureStats(db: D1Database, userId: number, opts: EnsureOptions): Promise<Stats> {
  const existing = await loadStats(db, userId);
  if (existing) return existing;

  const tz = isValidTimeZone(opts.tz) ? opts.tz : DEFAULT_TZ;
  const { stats, passed, timelines, learnedLessons } = await recount(db, userId, tz, opts.now);
  if (opts.dailyGoal !== undefined) stats.dailyGoal = opts.dailyGoal;
  // Отметки выученных целиком уроков ставятся вместе со строкой: дальше markStage их не повторит (очки за урок один раз).
  await db.batch([
    insertStatement(db, stats),
    ...learnedLessons.map((id) => db.prepare("INSERT OR IGNORE INTO lesson_learned (user_id, lesson_id) VALUES (?, ?)").bind(userId, id)),
  ]);
  // Параллельный запрос мог создать строку раньше: тогда INSERT OR IGNORE ничего не сделал, берём то, что в базе.
  const stored = (await loadStats(db, userId)) ?? stats;
  if (stored.badgesVer !== catalog.version) await reconcileBadges(db, stored, { now: opts.now, retro: true, passed, timelines });
  return (await loadStats(db, userId)) ?? stored;
}

interface ReconcileOptions {
  now: number;
  retro: boolean;
  /** Сданные уроки, если уже известны (иначе читаются из базы). */
  passed?: Set<string>;
  timelines?: Timelines;
}

/**
 * Выдаёт все бейджи, условия которых выполнены, а в базе их ещё нет, и запоминает версию каталога.
 * Работает и для старых пользователей (первый вход после выпуска, новые бейджи в каталоге), и как лечение
 * на случай потерянной выдачи (экран «Достижения»). Возвращает id выданных бейджей.
 */
export async function reconcileBadges(db: D1Database, stats: Stats, opts: ReconcileOptions): Promise<string[]> {
  const passed = opts.passed ?? (await loadPassedIds(db, stats.userId));
  const eligible = eligibleBadges(catalog, metricsOf(stats), closedTopics(INFO, passed));
  const { results } = await db.prepare("SELECT badge_id FROM user_badges WHERE user_id = ?").bind(stats.userId).all<{ badge_id: string }>();
  const have = new Set(results.map((r) => r.badge_id));
  const missing = eligible.filter((id) => !have.has(id));

  const dateOf = (id: string): number => {
    const badge = catalog.byId.get(id);
    const line = badge?.metric && opts.timelines ? timelineFor(opts.timelines, badge.metric) : undefined;
    return (badge && line?.[badge.threshold - 1]) || opts.now;
  };

  const versionChanged = stats.badgesVer !== catalog.version;
  if (missing.length === 0 && !versionChanged) return [];

  // Каждый бейдж приносит очки, только если вставлен этим запросом. Найденные задним числом идут в общий зачёт,
  // а не в неделю: недельная таблица только за то, что сделано на этой неделе.
  const statements = missing.flatMap((id) => [
    db
      .prepare("INSERT OR IGNORE INTO user_badges (user_id, badge_id, earned_at, retro, seen) VALUES (?, ?, ?, ?, 0)")
      .bind(stats.userId, id, dateOf(id), opts.retro ? 1 : 0),
    badgePointsStatement(db, stats.userId, id, opts.retro ? null : opts.now),
  ]);
  if (versionChanged) {
    statements.push(db.prepare("UPDATE user_stats SET badges_ver = ? WHERE user_id = ?").bind(catalog.version, stats.userId));
  }
  await db.batch(statements);
  return missing;
}

function timelineFor(t: Timelines, metric: string): number[] | undefined {
  switch (metric) {
    case "words":
      return t.words;
    case "letters":
      return t.letters;
    case "lessons":
      return t.lessons;
    case "alphabetLessons":
      return t.alphabetLessons;
    case "alphabetAll":
      return t.alphabetAll;
    case "activeDays":
      return t.activeDays;
    default:
      return undefined;
  }
}

/** Столбцы ритма и цели дня в UPDATE (порядок совпадает с `playValues`). */
const PLAY_COLUMNS = [
  "active_days", "last_day", "week_idx", "week_days", "week_words", "rhythm_weeks", "rhythm_hist",
  "prev_week_idx", "prev_week_days", "prev_week_words", "returns", "goal_day", "goal_words", "goal_days",
] as const;

const playValues = (p: PlayState): number[] => [
  p.activeDays, p.lastDay, p.weekIdx, p.weekDays, p.weekWords, p.rhythmWeeks, p.rhythmHist,
  p.prevWeekIdx, p.prevWeekDays, p.prevWeekWords, p.returns, p.goalDay, p.goalWords, p.goalDays,
];

/**
 * Запись нового состояния ритма. Выполняется только если состояние в базе всё ещё такое, каким мы его прочитали
 * (сравнение по счётчикам дней и слов): так два одновременных занятия не затрут друг друга. `guard` добавляет
 * условие «сессия викторины с такой меткой»: запись входит в общий пакет с ответом на вопрос.
 */
export function playUpdateStatement(db: D1Database, userId: number, from: PlayState, to: PlayState, guard?: { rev: string }) {
  const set = PLAY_COLUMNS.map((c, i) => `${c} = ?${i + 1}`).join(", ");
  const n = PLAY_COLUMNS.length;
  const where =
    `user_id = ?${n + 1} AND active_days = ?${n + 2} AND last_day = ?${n + 3} AND week_words = ?${n + 4} ` +
    `AND goal_words = ?${n + 5} AND goal_day = ?${n + 6}`;
  const params: (number | string)[] = [...playValues(to), userId, from.activeDays, from.lastDay, from.weekWords, from.goalWords, from.goalDay];
  let sql = `UPDATE user_stats SET ${set} WHERE ${where}`;
  if (guard) {
    sql += ` AND EXISTS (SELECT 1 FROM quiz_sessions WHERE user_id = ?${n + 1} AND rev = ?${n + 7})`;
    params.push(guard.rev);
  }
  return db.prepare(sql).bind(...params);
}

export interface PlayOutcome {
  newBadges: string[];
  goal: { target: number; done: number; met: boolean } | null;
  goalMet: boolean;
}

/**
 * Учитывает `words` слов в ритме и цели дня (запись со сравнением, до 3 попыток при параллельных занятиях).
 * Если запись так и не прошла, `applied` false: ритм догонит следующее занятие.
 */
async function applyWordsToPlay(db: D1Database, initial: Stats, words: number, now: number) {
  let current = initial;
  let after: PlayState = initial.play;
  let today = localEpochDay(initial.tz, now * 1000);
  let goalMet = false;
  let applied = false;

  for (let attempt = 0; attempt < 3 && !applied; attempt++) {
    today = localEpochDay(current.tz, now * 1000);
    const act = applyActivity(current.play, { day: today, words }, current.dailyGoal);
    const res = await playUpdateStatement(db, current.userId, current.play, act.state).run();
    if ((res.meta?.changes ?? 0) > 0) {
      after = act.state;
      goalMet = act.goalMet;
      applied = true;
    } else {
      // Параллельное занятие успело первым: читаем свежее состояние и пробуем снова.
      current = (await loadStats(db, current.userId)) ?? current;
    }
  }
  // Первое занятие за местный день: отмечаем в журнале рассылок, если напоминание было в последние сутки
  // (учёт рассылок, reminderSends.ts). Одна запись на ученика в день; без напоминания запрос ничего не меняет.
  if (applied && current.play.lastDay !== today) await noteStudiedStatement(db, current.userId, now).run();
  return { current, after: applied ? after : current.play, today, goalMet, applied };
}

/**
 * Слово или буква пройдены (markStage вернул justCompleted): ритм, цель дня и бейджи.
 * Счётчики слов и очки таблицы уже увеличены в том же пакете, что и сама отметка (см. markStage в db.ts).
 * `initial` — счётчики, прочитанные до отметки.
 */
export async function recordWordCompleted(db: D1Database, initial: Stats, now: number): Promise<PlayOutcome> {
  const { current, after, today, goalMet } = await applyWordsToPlay(db, initial, 1, now);
  const newBadges = await awardCrossed(db, initial, now);
  return { newBadges, goal: viewPlay(after, today, current.dailyGoal).goal, goalMet };
}

/**
 * Ответ на повторение слова (repeat.ts): слово засчитывается в цель дня и ритм, бейджи «Память». Баллы за повторение
 * (с 07.12.2026: 1 балл за 10 верных ответов) считает `creditStatement` в repeat.ts. Счётчики repeats_done,
 * words_mastered и repeat_credit уже увеличены в одном пакете с ответом.
 */
export async function recordRepeatAnswer(db: D1Database, initial: Stats, now: number): Promise<PlayOutcome> {
  const { current, after, today, goalMet } = await applyWordsToPlay(db, initial, 1, now);
  const newBadges = await awardCrossed(db, initial, now);
  return { newBadges, goal: viewPlay(after, today, current.dailyGoal).goal, goalMet };
}

/**
 * Бейджи, порог которых пройден между `initial` (прочитано до события) и счётчиками в базе сейчас. Итог читаем из базы, а
 * не прибавляем к `initial`: при двух словах одновременно оба запроса видели 8 слов, оба считали «стало 9», и бейдж за
 * 10 слов не выдавал никто. Запрос, чья запись довела счётчик до порога, всегда видит «до» ниже порога и «сейчас» не
 * ниже, поэтому бейдж не теряется; если порог увидели оба, выдаёт один (awardBadges).
 */
async function awardCrossed(db: D1Database, initial: Stats, now: number): Promise<string[]> {
  const fresh = await loadStats(db, initial.userId);
  if (!fresh) return [];
  return awardBadges(db, initial.userId, crossedBadges(catalog, metricsOf(initial), metricsOf(fresh), new Set(), new Set()), now);
}

/**
 * Выдаёт бейджи, которые это событие пересекло, и возвращает те, что действительно выданы сейчас.
 * Повторная выдача невозможна: первичный ключ (user_id, badge_id) и INSERT OR IGNORE.
 */
export async function awardBadges(db: D1Database, userId: number, ids: string[], now: number): Promise<string[]> {
  if (ids.length === 0) return [];
  const results = await db.batch(
    ids.flatMap((id) => [
      db.prepare("INSERT OR IGNORE INTO user_badges (user_id, badge_id, earned_at, retro, seen) VALUES (?, ?, ?, 0, 0)").bind(userId, id, now),
      badgePointsStatement(db, userId, id, now),
    ]),
  );
  return ids.filter((_, i) => (results[2 * i]?.meta?.changes ?? 0) > 0);
}

/** Очки за бейджи по их редкости (BADGE_POINTS); неизвестный id даёт 0. */
export function badgePointsOf(ids: readonly string[]): number {
  return ids.reduce((sum, id) => {
    const badge = catalog.byId.get(id);
    return sum + (badge ? BADGE_POINTS[badge.rarity] : 0);
  }, 0);
}

/**
 * Очки бейджа в счётчик. Оператор идёт сразу за вставкой бейджа и срабатывает, только если она прошла (changes()
 * относится к предыдущему оператору): повторная выдача очков не даёт. `now` (секунды) добавляет очки и в неделю
 * таблицы лидеров; null — только в общий зачёт (бейджи, найденные задним числом).
 */
export function badgePointsStatement(db: D1Database, userId: number, badgeId: string, now: number | null): D1PreparedStatement {
  const points = badgePointsOf([badgeId]);
  if (now === null) {
    return db.prepare("UPDATE user_stats SET badge_points = badge_points + ?1 WHERE user_id = ?2 AND changes() > 0").bind(points, userId);
  }
  return db
    .prepare(
      `UPDATE user_stats SET badge_points = badge_points + ?1,
         lb_week_points = CASE WHEN lb_week_idx = ?3 THEN lb_week_points ELSE 0 END + ?1,
         lb_week_idx = ?3, lb_updated_at = ?4
       WHERE user_id = ?2 AND changes() > 0`,
    )
    .bind(points, userId, boardWeekNow(now), now);
}

/** Можно ли сменить часовой пояс (не чаще раза в сутки по UTC) и какой пояс запомнить. */
export function nextTimezone(stats: Stats, requested: unknown, now: number): { tz: string; changedDay: number } | null {
  if (!isValidTimeZone(requested) || requested === stats.tz) return null;
  const today = utcEpochDay(now * 1000);
  if (stats.tzChangedDay >= today) return null;
  return { tz: requested, changedDay: today };
}
