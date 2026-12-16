// Баллы за повторение и «Быстрый круг» (07.12.2026): 1 балл за каждые 10 верных ответов, потолка нет.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lessons } from "@milav/content";
import {
  BLITZ_FETCH,
  BLITZ_MAX_ANSWERS,
  REPEAT_POINT_EVERY,
  creditPoints,
  creditProgress,
  type BlitzAnswerResponse,
  type BlitzSessionResponse,
  type LeaderboardResponse,
  type RepeatAnswerResponse,
} from "@milav/shared";
import type { Bindings } from "./env";
import { buildBlitzCards, type LearnedItem } from "./repeat";
import { api, completeLesson, ctx, lesson, resetHarness, statsRow } from "./test-utils/harness";

const OWNER = 9001;
const STUDENT = 9002;
const NOW = "2026-10-14T09:00:00Z";

beforeEach(() => {
  resetHarness();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
});
afterEach(() => vi.useRealTimers());

const env = (): Bindings => ({ ...ctx.env, ADMIN_IDS: `${OWNER}` });
const json = { "Content-Type": "application/json" };
/** Профиль с правами владельца в окружении (нужен для режима «команда»). */
const meOf = async (as: number) => (await (await api("/api/me", { as }, env())).json()) as any;
const getBlitz = async (as: number) => {
  const res = await api("/api/repeat/blitz", { as }, env());
  return { status: res.status, body: (await res.json()) as BlitzSessionResponse & { error?: string; learned?: number } };
};
const postBlitz = async (as: number, answers: unknown) => {
  const res = await api("/api/repeat/blitz", { method: "POST", as, body: JSON.stringify({ answers }), headers: json }, env());
  return { status: res.status, body: (await res.json()) as BlitzAnswerResponse & { error?: string } };
};
const answer = async (as: number, body: Record<string, unknown>) => {
  const res = await api("/api/repeat/answer", { method: "POST", as, body: JSON.stringify(body), headers: json }, env());
  return { status: res.status, body: (await res.json()) as RepeatAnswerResponse };
};
const setMode = (key: string, value: string) =>
  api("/api/admin/config", { method: "PUT", as: OWNER, body: JSON.stringify({ key, value }), headers: json }, env());

/** Все слова урока выучены давно (повторять пора). */
async function learned(as: number) {
  await completeLesson(as);
  await ctx.env.DB.prepare("UPDATE word_progress SET completed_at = '2026-10-10 08:00:00' WHERE user_id = ?").bind(as).run();
}
const right = (id: string) => ({ wordId: id, shownId: id, yes: true });
const ids = lesson.words.map((w) => w.id);

describe("баллы: счёт верных ответов", () => {
  it("creditPoints и creditProgress: целая часть и остаток от деления на 10", () => {
    expect(REPEAT_POINT_EVERY).toBe(10);
    expect([0, 9, 10, 19, 20, 105].map(creditPoints)).toEqual([0, 0, 1, 1, 2, 10]);
    expect([0, 9, 10, 19, 20, 105].map(creditProgress)).toEqual([0, 9, 0, 9, 0, 5]);
  });

  it("обычное повторение: десятый верный ответ даёт 1 балл, неверный не считается", async () => {
    await learned(STUDENT);
    const wrong = await answer(STUDENT, { wordId: ids[0], type: "he-ru", choice: ids[1] });
    expect(wrong.body).toMatchObject({ correct: false, points: 0, creditProgress: 0 });
    const results: RepeatAnswerResponse[] = [];
    for (const id of ids.slice(1)) results.push((await answer(STUDENT, { wordId: id, type: "he-ru", choice: id })).body);
    // 9 верных из 10 слов: балла ещё нет.
    expect(results.map((r) => r.points)).toEqual(Array(9).fill(0));
    expect(results.at(-1)!.creditProgress).toBe(9);
    expect((await statsRow(STUDENT)).repeat_credit).toBe(9);
    const before = (await meOf(STUDENT)).points;
    // Завтра то же слово снова пора повторить; десятый верный ответ.
    vi.setSystemTime(new Date("2026-10-15T09:00:00Z"));
    const tenth = await answer(STUDENT, { wordId: ids[0], type: "he-ru", choice: ids[0] });
    expect(tenth.body).toMatchObject({ correct: true, points: 1, creditProgress: 0 });
    expect((await statsRow(STUDENT)).repeat_credit).toBe(10);
    // 1 балл за повторение и 10 за обычный бейдж «Освежили память» (10 вспомненных слов).
    expect(tenth.body.play.newBadges).toContain("repeat-10");
    expect((await meOf(STUDENT)).points).toBe(before + 1 + 10);
  });

  it("балл идёт в недельную таблицу и в общий зачёт", async () => {
    await setMode("leaderboard", "all");
    await learned(STUDENT);
    // Урок на этой неделе: 10 слов, 10 за урок целиком, бейджи «Первое слово» и «Дебют» по 10.
    expect((await statsRow(STUDENT)).lb_week_points).toBe(40);
    for (const id of ids) await answer(STUDENT, { wordId: id, type: "he-ru", choice: id });
    const row = await statsRow(STUDENT);
    expect(row).toMatchObject({ repeat_credit: 10, repeats_done: 10 });
    expect(row.lb_week_points).toBe(40 + 1 + 10); // + 1 балл за повторение и бейдж «Освежили память»
    const week = (await (await api("/api/leaderboard?board=week", { as: STUDENT }, env())).json()) as LeaderboardResponse;
    expect(week.me?.points).toBe(51);
    const all = (await (await api("/api/leaderboard?board=all", { as: STUDENT }, env())).json()) as LeaderboardResponse;
    expect(all.me?.points).toBe(51);
    expect(all.top[0]).toMatchObject({ points: 51 });
  });
});

describe("«Быстрый круг»: доступ и карточки", () => {
  it("по умолчанию «команда»: ученику 403, администратору можно; «все» открывает всем; выключенное повторение закрывает всё", async () => {
    await learned(STUDENT);
    await learned(OWNER);
    expect((await getBlitz(STUDENT)).status).toBe(403);
    expect((await postBlitz(STUDENT, [right(ids[0]!)])).status).toBe(403);
    expect((await meOf(STUDENT)).play.features.repeatBlitz).toBe(false);
    expect((await getBlitz(OWNER)).status).toBe(200);
    expect((await meOf(OWNER)).play.features.repeatBlitz).toBe(true);
    await setMode("repeatBlitz", "all");
    expect((await getBlitz(STUDENT)).status).toBe(200);
    expect((await meOf(STUDENT)).play.features.repeatBlitz).toBe(true);
    await setMode("repeat", "off");
    expect((await getBlitz(STUDENT)).status).toBe(403);
    expect((await meOf(STUDENT)).play.features.repeatBlitz).toBe(false);
  });

  it("меньше 10 выученных слов: 409 с числом выученных", async () => {
    await setMode("repeatBlitz", "all");
    const res = await getBlitz(STUDENT);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "not_enough_words", learned: 0 });
  });

  it("20 карточек из выученных слов, в половине подмена из того же урока, слова всех карточек в ответе", async () => {
    await setMode("repeatBlitz", "all");
    await learned(STUDENT);
    const { body } = await getBlitz(STUDENT);
    expect(body.cards).toHaveLength(BLITZ_FETCH);
    expect(body.learned).toBe(10);
    expect(body.creditProgress).toBe(0);
    for (const c of body.cards) {
      expect(ids).toContain(c.wordId);
      expect(body.words[c.wordId]).toBeDefined();
      expect(body.words[c.shownId]).toBeDefined();
      expect(body.words[c.shownId]!.lessonId).toBe(lesson.id);
      if (c.shownId !== c.wordId) expect(body.words[c.shownId]!.ru).not.toBe(body.words[c.wordId]!.ru);
    }
    // Одно слово не идёт два раза подряд.
    for (let i = 1; i < body.cards.length; i++) expect(body.cards[i]!.wordId).not.toBe(body.cards[i - 1]!.wordId);
    const falsePairs = body.cards.filter((c) => c.shownId !== c.wordId).length;
    expect(falsePairs).toBeGreaterThan(0);
    expect(falsePairs).toBeLessThan(BLITZ_FETCH);
  });

  it("buildBlitzCards: пустой список даёт пустой ответ, слово без соседей всегда с верной парой", () => {
    expect(buildBlitzCards([], 5).cards).toEqual([]);
    const lone = { ...lessons[0]!, words: [lessons[0]!.words[0]!] };
    const item = { wordId: lone.words[0]!.id, lesson: lone, word: lone.words[0]! } as LearnedItem;
    const { cards } = buildBlitzCards([item], 4, () => 0.1);
    expect(cards.every((c) => c.shownId === c.wordId)).toBe(true);
  });
});

describe("«Быстрый круг»: ответы и баллы", () => {
  beforeEach(async () => {
    await setMode("repeatBlitz", "all");
    await learned(STUDENT);
  });

  it("верность считает сервер: «верно» на настоящей паре и «неверно» на подмене", async () => {
    const [a, b] = ids as [string, string];
    const res = await postBlitz(STUDENT, [
      { wordId: a, shownId: a, yes: true }, // верно
      { wordId: a, shownId: b, yes: false }, // верно
      { wordId: a, shownId: a, yes: false }, // ошибка
      { wordId: a, shownId: b, yes: true }, // ошибка
    ]);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ accepted: 4, correct: 2, points: 0, creditProgress: 2 });
  });

  it("каждые 10 верных ответов дают балл; остаток копится между пачками; потолка нет", async () => {
    const batch = (n: number) => Array.from({ length: n }, (_, i) => right(ids[i % ids.length]!));
    expect((await postBlitz(STUDENT, batch(10))).body).toMatchObject({ correct: 10, points: 1, creditProgress: 0 });
    expect((await postBlitz(STUDENT, batch(6))).body).toMatchObject({ correct: 6, points: 0, creditProgress: 6 });
    expect((await postBlitz(STUDENT, batch(7))).body).toMatchObject({ correct: 7, points: 1, creditProgress: 3 });
    expect((await statsRow(STUDENT)).repeat_credit).toBe(23);
    // Коробки слов не двигаются.
    expect(((await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM repeat_state").first<{ n: number }>())!).n).toBe(0);
    // Много пачек подряд, в пределах частоты запросов (12 в минуту, уже было 3): баллы растут без дневного потолка.
    const before = (await meOf(STUDENT)).points;
    for (let i = 0; i < 8; i++) expect((await postBlitz(STUDENT, batch(BLITZ_MAX_ANSWERS - 5))).status).toBe(200);
    expect((await meOf(STUDENT)).points).toBe(before + 16);
  });

  it("баллы идут в недельные очки таблицы лидеров", async () => {
    await postBlitz(STUDENT, Array.from({ length: 10 }, () => right(ids[0]!)));
    // Урок: 10 слов + 10 за урок целиком + «Первое слово» и «Дебют» по 10 = 40; плюс 1 балл «Быстрого круга».
    expect((await statsRow(STUDENT)).lb_week_points).toBe(41);
  });

  it("чужие и невыученные слова не принимаются, плохая форма запроса даёт 400", async () => {
    const other = lessons.find((l) => l.id !== lesson.id)!.words[0]!;
    const res = await postBlitz(STUDENT, [right(other.id), right("нет-такого"), right(ids[0]!)]);
    expect(res.body).toMatchObject({ accepted: 1, correct: 1 });
    expect((await postBlitz(STUDENT, [])).status).toBe(400);
    expect((await postBlitz(STUDENT, Array.from({ length: BLITZ_MAX_ANSWERS + 1 }, () => right(ids[0]!)))).status).toBe(400);
    expect((await postBlitz(STUDENT, [{ wordId: 1, shownId: "x", yes: true }])).status).toBe(400);
    expect((await postBlitz(STUDENT, [{ wordId: ids[0], shownId: ids[0], yes: "да" }])).status).toBe(400);
    expect((await statsRow(STUDENT)).repeat_credit).toBe(1);
  });

  it("частота запросов ограничена (защита от скрипта): больше 12 пачек в минуту получают 429", async () => {
    const batch = [right(ids[0]!)];
    const statuses: number[] = [];
    for (let i = 0; i < 14; i++) statuses.push((await postBlitz(STUDENT, batch)).status);
    expect(statuses.slice(0, 12).every((s) => s === 200)).toBe(true);
    expect(statuses.slice(12)).toEqual([429, 429]);
  });
});
