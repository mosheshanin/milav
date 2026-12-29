// Очки за урок, викторину и бейджи (решение владельца 16.12.2026, docs/GAMIFICATION.md, раздел 6): живые события на
// настоящем SQLite и пересчёт прежнего прогресса миграцией 0022.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { catalog } from "@milav/content";
import {
  BADGE_POINTS,
  LESSON_EXAMPLE_POINTS,
  POINTS_PER_LESSON_LEARNED,
  POINTS_PER_QUIZ_PASSED,
  POINTS_PER_WORD,
  POINTS_SQL,
  lessonItems,
  totalPoints,
} from "@milav/shared";
import { completeWord, ctx, lesson, meOf, playQuiz, post, resetHarness, speak, startQuiz, stageBody, statsRow } from "./test-utils/harness";
import { badgePointsOf } from "./stats";

const count = async (sql: string, ...params: unknown[]) => (await ctx.env.DB.prepare(sql).bind(...params).first<{ n: number }>())!.n;

beforeEach(() => {
  resetHarness();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-14T09:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("правила", () => {
  it("очки складываются из слов, повторения, уроков, викторин и бейджей; SQL считает так же", () => {
    const c = { wordsDone: 12, lettersDone: 5, repeatCredit: 37, lessonsLearned: 2, passedLessons: 1, badgePoints: 140 };
    expect(totalPoints(c)).toBe(17 + 3 + 2 * POINTS_PER_LESSON_LEARNED + POINTS_PER_QUIZ_PASSED + 140);
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE TABLE user_stats (words_done, letters_done, repeat_credit, lessons_learned, passed_lessons, badge_points)");
    db.prepare("INSERT INTO user_stats VALUES (12, 5, 37, 2, 1, 140)").run();
    expect((db.prepare(`SELECT ${POINTS_SQL} AS p FROM user_stats`).get() as { p: number }).p).toBe(totalPoints(c));
  });

  it("решение владельца: урок +10, викторина +40, бейджи 10/30/100/250; пример урока из 10 слов = 60", () => {
    expect([POINTS_PER_WORD, POINTS_PER_LESSON_LEARNED, POINTS_PER_QUIZ_PASSED]).toEqual([1, 10, 40]);
    expect(BADGE_POINTS).toEqual({ common: 10, rare: 30, epic: 100, legendary: 250 });
    expect(LESSON_EXAMPLE_POINTS).toBe(60);
    expect(badgePointsOf(["first-word", "quiz-perfect", "нет-такого"])).toBe(BADGE_POINTS.common + BADGE_POINTS.rare);
  });
});

describe("урок целиком", () => {
  it("последнее слово урока даёт +10 один раз: в ответе, в общем зачёте и в неделе", async () => {
    const words = lessonItems(lesson);
    for (const w of words.slice(0, -1)) await completeWord(1, w.id);
    expect((await statsRow(1)).lessons_learned).toBe(0);
    const weekBefore = (await statsRow(1)).lb_week_points;
    const badgesBefore = (await statsRow(1)).badge_points;

    const last = words.at(-1)!;
    await completeWord(1, last.id);
    const row = await statsRow(1);
    expect(row.lessons_learned).toBe(1);
    expect(await count("SELECT COUNT(*) AS n FROM lesson_learned WHERE user_id = 1 AND lesson_id = ?", lesson.id)).toBe(1);
    // Неделя: слово, урок и бейджи, полученные последним словом («Дебют» на 10 словах).
    expect(row.lb_week_points).toBe(weekBefore + POINTS_PER_WORD + POINTS_PER_LESSON_LEARNED + (row.badge_points - badgesBefore));
    expect((await meOf(1)).points).toBe(words.length * POINTS_PER_WORD + POINTS_PER_LESSON_LEARNED + row.badge_points);

    // Повторные отметки этапов урок второй раз не засчитывают.
    for (const stage of ["listen", "write", "type"] as const) await post("/api/progress/stage", 1, await stageBody(last as (typeof lesson.words)[number], stage));
    expect((await statsRow(1)).lessons_learned).toBe(1);
    expect((await statsRow(1)).lb_week_points).toBe(row.lb_week_points);
  });

  it("ответ на последний этап последнего слова сообщает очки за урок", async () => {
    const words = lesson.words;
    for (const w of words.slice(0, -1)) await completeWord(1, w.id);
    const last = words.at(-1)!;
    for (const stage of ["listen", "write", "type"] as const) await post("/api/progress/stage", 1, await stageBody(last, stage));
    const badgesBefore = (await statsRow(1)).badge_points;
    ctx.heard = last.he;
    const body = (await (await speak(1, last.id)).json()) as { pointsAwarded: number; points: number };
    const badges = (await statsRow(1)).badge_points - badgesBefore;
    expect(body.pointsAwarded).toBe(POINTS_PER_WORD + POINTS_PER_LESSON_LEARNED + badges);
    expect(body.points).toBe((await meOf(1)).points);
  });
});

describe("викторина", () => {
  it("первая сдача: +40 и очки бейджей в итоге, в неделе и в общем зачёте; повторная сдача ничего не даёт", async () => {
    for (const w of lesson.words) await completeWord(1, w.id);
    const before = await statsRow(1);
    const pointsBefore = (await meOf(1)).points;

    const first = (await playQuiz(1, await startQuiz(1))).result!;
    expect(first.firstTimePassed).toBe(true);
    const newBadgePoints = badgePointsOf(first.play.newBadges);
    expect(newBadgePoints).toBeGreaterThan(0); // «Первая партия» и «Без единой ошибки»
    expect(first.pointsAwarded).toBe(POINTS_PER_QUIZ_PASSED + newBadgePoints);
    const after = await statsRow(1);
    expect(after.badge_points).toBe(before.badge_points + newBadgePoints);
    expect(after.lb_week_points).toBe(before.lb_week_points + first.pointsAwarded!);
    expect((await meOf(1)).points).toBe(pointsBefore + first.pointsAwarded!);

    const again = (await playQuiz(1, await startQuiz(1))).result!;
    expect(again.firstTimePassed).toBe(false);
    expect(again.pointsAwarded).toBeUndefined();
    expect((await statsRow(1)).lb_week_points).toBe(after.lb_week_points);
    expect((await meOf(1)).points).toBe(pointsBefore + first.pointsAwarded!);
  });

  it("прерванная викторина (6 ошибок) очков не даёт", async () => {
    for (const w of lesson.words) await completeWord(1, w.id);
    const before = await statsRow(1);
    const last = await playQuiz(1, await startQuiz(1), [0, 1, 2, 3, 4, 5]);
    expect(last.aborted).toBe(true);
    expect(last.result).toBeUndefined();
    expect(await statsRow(1)).toMatchObject({ passed_lessons: 0, badge_points: before.badge_points, lb_week_points: before.lb_week_points });
  });
});

describe("миграции очков", () => {
  const dir = new URL("../../../migrations/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const run = (db: DatabaseSync, upTo: (f: string) => boolean) => {
    for (const f of files.filter(upTo)) db.exec(readFileSync(new URL(f, dir), "utf8"));
  };

  it("уроки, где пройдены все слова, и очки полученных бейджей переносятся в счётчики; снимки таблицы сбрасываются", () => {
    const db = new DatabaseSync(":memory:");
    run(db, (f) => f < "0022");
    db.exec("INSERT INTO users (id, first_name) VALUES (1, 'Полный'), (2, 'Половина')");
    db.exec("INSERT INTO user_stats (user_id, created_at) VALUES (1, 0), (2, 0)");
    const ids = lessonItems(lesson).map((i) => i.id);
    const add = db.prepare("INSERT INTO word_progress (user_id, word_id, lesson_id, completed_at) VALUES (?, ?, ?, '2026-10-01 08:00:00')");
    for (const id of ids) add.run(1, id, lesson.id);
    for (const id of ids.slice(0, 5)) add.run(2, id, lesson.id);
    db.exec("INSERT INTO user_badges (user_id, badge_id, earned_at) VALUES (1, 'first-word', 0), (1, 'quiz-perfect', 0), (2, 'first-word', 0)");
    db.exec("INSERT INTO board_snapshots (board, week_idx, built_at, data) VALUES ('all', 0, 1, '[]')");

    run(db, (f) => f.startsWith("0022"));
    const rows = db.prepare("SELECT user_id, lessons_learned, badge_points FROM user_stats ORDER BY user_id").all();
    const rare = catalog.byId.get("quiz-perfect")!.rarity;
    expect(rows).toEqual([
      { user_id: 1, lessons_learned: 1, badge_points: BADGE_POINTS.common + BADGE_POINTS[rare] },
      { user_id: 2, lessons_learned: 0, badge_points: BADGE_POINTS.common },
    ]);
    expect(db.prepare("SELECT user_id, lesson_id, learned_at FROM lesson_learned").all()).toEqual([
      { user_id: 1, lesson_id: lesson.id, learned_at: "2026-10-01 08:00:00" },
    ]);
    expect((db.prepare("SELECT COUNT(*) AS n FROM board_snapshots").get() as { n: number }).n).toBe(0);
  });

  it("0026: после смены редкости сумма очков за бейджи равна каталогу, чужие бейджи и неделя не меняются", () => {
    const db = new DatabaseSync(":memory:");
    run(db, (f) => f < "0026");
    db.exec("INSERT INTO users (id, first_name) VALUES (1, 'Все'), (2, 'Начал')");
    const all = catalog.badges.map((b) => b.id);
    const raised = ["words-250", "days-30", "topic-body", "topic-family", "topic-food", "topic-numbers", "topic-paal", "topic-time"];
    // До миграции: 30 очков за каждый из бейджей, что стали эпическими.
    const before = badgePointsOf(all) - 70 * raised.length;
    db.exec(`INSERT INTO user_stats (user_id, created_at, badge_points, lb_week_points) VALUES (1, 0, ${before}, 5), (2, 0, 10, 5)`);
    const add = db.prepare("INSERT INTO user_badges (user_id, badge_id, earned_at) VALUES (?, ?, 0)");
    for (const id of all) add.run(1, id);
    add.run(2, "first-word");
    db.exec("INSERT INTO board_snapshots (board, week_idx, built_at, data) VALUES ('all', 0, 1, '[]')");

    run(db, (f) => f.startsWith("0026"));
    expect(db.prepare("SELECT badge_points, lb_week_points FROM user_stats ORDER BY user_id").all()).toEqual([
      { badge_points: badgePointsOf(all), lb_week_points: 5 },
      { badge_points: 10, lb_week_points: 5 },
    ]);
    expect((db.prepare("SELECT COUNT(*) AS n FROM board_snapshots").get() as { n: number }).n).toBe(0);
  });

  it("0034: прогресс переезжает в темы биньянов, отметки за прежние тематические уроки остаются, бейджи новых длинных тем по 100", () => {
    const db = new DatabaseSync(":memory:");
    run(db, (f) => f < "0034");
    db.exec("INSERT INTO users (id, first_name) VALUES (1, 'Ученик')");
    db.exec("INSERT INTO user_stats (user_id, created_at, badge_points, lb_week_points) VALUES (1, 0, 90, 5)");
    db.exec("INSERT INTO user_badges (user_id, badge_id, earned_at) VALUES (1, 'topic-hifil', 0), (1, 'topic-nifal', 0), (1, 'first-word', 0)");
    db.exec(
      "INSERT INTO word_progress (user_id, word_id, lesson_id, stage_listen) VALUES (1, 'weak-1-go', 'weak-1', 1), (1, 'kitchen-1-bake', 'kitchen-1', 1), (1, 'animals-1-dog', 'animals-1', 1)",
    );
    db.exec("INSERT INTO lesson_passed (user_id, lesson_id) VALUES (1, 'weak-1'), (1, 'kitchen-1')");

    run(db, (f) => f.startsWith("0034"));

    expect(db.prepare("SELECT word_id, lesson_id FROM word_progress ORDER BY word_id").all()).toEqual([
      { word_id: "animals-1-dog", lesson_id: "animals-1" },
      { word_id: "kitchen-1-bake", lesson_id: "paal-10" },
      { word_id: "weak-1-go", lesson_id: "paal-7" },
    ]);
    expect(db.prepare("SELECT lesson_id FROM lesson_passed ORDER BY lesson_id").all()).toEqual([{ lesson_id: "kitchen-1" }, { lesson_id: "paal-7" }]);
    expect(db.prepare("SELECT badge_points, lb_week_points FROM user_stats").get()).toEqual({ badge_points: 230, lb_week_points: 5 });
  });

  it("0034: каждый переехавший глагол попадает в урок, где он теперь лежит", () => {
    const sql = readFileSync(new URL("0034_verbs_by_binyan.sql", dir), "utf8");
    const moves = [...sql.matchAll(/^UPDATE word_progress SET lesson_id = '([^']+)' WHERE word_id IN \(([^)]+)\);$/gm)];
    const moved = moves.flatMap(([, lessonId, ids]) => [...ids!.matchAll(/'([^']+)'/g)].map(([, id]) => ({ id: id!, lessonId: lessonId! })));
    expect(moved).toHaveLength(90);
    for (const { id, lessonId } of moved) {
      const words = (JSON.parse(readFileSync(new URL(`../content/lessons/${lessonId}.json`, dir), "utf8")) as { words: { id: string }[] }).words;
      expect(words.map((w) => w.id), id).toContain(id);
    }
  });
});
