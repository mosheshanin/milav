// Очки (решение владельца 16.12.2026): за слово и букву, за повторение, за урок, выученный целиком, за первую сдачу
// викторины урока и за бейджи по редкости. Одни и те же числа у сервера (счёт, таблица лидеров) и у приложения
// (объяснение «Как начисляются очки» на экране таблицы). Подробно: docs/GAMIFICATION.md, раздел 6.
import { POINTS_PER_WORD } from "../constants";
import { REPEAT_POINT_EVERY, creditPoints } from "../repeat";
import type { Rarity } from "./badges";

/** Все слова (или буквы) урока пройдены по всем этапам: очки сверх очков за сами слова. Один раз на урок. */
export const POINTS_PER_LESSON_LEARNED = 10;

/** Викторина урока сдана впервые. Повторная сдача того же урока очков не даёт. */
export const POINTS_PER_QUIZ_PASSED = 40;

/** Очки за бейдж по его редкости. */
export const BADGE_POINTS: Record<Rarity, number> = { common: 10, rare: 30, epic: 100, legendary: 250 };

/** Счётчики, из которых складываются очки (колонки user_stats). */
export interface PointCounters {
  wordsDone: number;
  lettersDone: number;
  /** Верные ответы повторения, «Быстрого круга» и находки камеры: за каждые REPEAT_POINT_EVERY один балл. */
  repeatCredit: number;
  /** Уроки, в которых пройдены все слова (или буквы). */
  lessonsLearned: number;
  /** Уроки, викторина которых сдана (первая сдача). */
  passedLessons: number;
  /** Сумма очков за полученные бейджи. */
  badgePoints: number;
}

/** Очки за всё время. */
export function totalPoints(c: PointCounters): number {
  return (
    (c.wordsDone + c.lettersDone) * POINTS_PER_WORD +
    creditPoints(c.repeatCredit) +
    c.lessonsLearned * POINTS_PER_LESSON_LEARNED +
    c.passedLessons * POINTS_PER_QUIZ_PASSED +
    c.badgePoints
  );
}

/** То же выражение для SQL по строке user_stats (таблица лидеров «Всё время», список учеников в панели). */
export const POINTS_SQL =
  `((words_done + letters_done) * ${POINTS_PER_WORD} + repeat_credit / ${REPEAT_POINT_EVERY}` +
  ` + lessons_learned * ${POINTS_PER_LESSON_LEARNED} + passed_lessons * ${POINTS_PER_QUIZ_PASSED} + badge_points)`;

/** Пример для объяснения: урок из 10 слов, выученный и сданный, без бейджей. */
export const LESSON_EXAMPLE_POINTS = 10 * POINTS_PER_WORD + POINTS_PER_LESSON_LEARNED + POINTS_PER_QUIZ_PASSED;
