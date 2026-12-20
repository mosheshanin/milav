// Подсказки по ходу для новичков (20.12.2026, вопрос 184, docs/SPEC.md, «Тур для новичков»): короткие карточки в том
// месте, о котором они говорят. Каждая показывается один раз на устройство. Здесь только правила показа и отметки.

/** stages: как устроен урок (первый урок); points: очки и статус (после первого слова); home: что есть на главной. */
export const HINTS = ["stages", "points", "home"] as const;
export type HintId = (typeof HINTS)[number];

export const hintKey = (id: HintId) => `milav:hint:${id}`;

/** Подсказку `home` показываем, пока очков меньше этого: опытным ученикам она не нужна. */
export const HOME_HINT_MAX_POINTS = 60;

/** Видели ли подсказку на этом устройстве. Без хранилища считаем, что видели: иначе она была бы при каждом входе. */
export function hintSeen(id: HintId): boolean {
  try {
    return window.localStorage.getItem(hintKey(id)) === "1";
  } catch {
    return true;
  }
}

export function markHintSeen(id: HintId): void {
  try {
    window.localStorage.setItem(hintKey(id), "1");
  } catch {
    // Хранилище недоступно: hintSeen и так вернёт true.
  }
}

/** «Как устроен урок»: только ученику без очков (первый урок), пока не видел. */
export function showStagesHint(input: { points: number; seen: boolean }): boolean {
  return input.points === 0 && !input.seen;
}

/** «Очки и статус»: когда только что засчитано самое первое слово или буква (до него очков не было). */
export function showPointsHint(input: { pointsBefore: number; awarded: boolean; seen: boolean }): boolean {
  return input.pointsBefore === 0 && input.awarded && !input.seen;
}

/** «Как тут всё устроено» на главной: человек уже что-то начал (не новичок), очков немного, подсказку не видел. */
export function showHomeHint(input: { newcomer: boolean; points: number; seen: boolean }): boolean {
  return !input.newcomer && input.points < HOME_HINT_MAX_POINTS && !input.seen;
}
