// Первый шаг новичка (20.12.2026, docs/SPEC.md, «Новичок: первый шаг»): после самого первого пройденного этапа
// показываем короткую похвалу с конфетти, чтобы успех был виден через несколько секунд, а не после четырёх этапов.
// Очков за это нет: правила очков от 16.12.2026 не меняются. Один раз на устройство.

/** Отметка «похвалу за первый шаг на этом устройстве уже показывали» (localStorage). */
export const FIRST_STEP_KEY = "milav:first-step";

export interface FirstStepInput {
  /** Очки ученика до этого этапа: у новичка их нет. */
  points: number;
  /** Сколько этапов пройдено в этом уроке до этого этапа. */
  stagesBefore: number;
  /** Похвалу на этом устройстве уже показывали. */
  seen: boolean;
}

/** Показывать ли похвалу: только самый первый этап ученика без очков и только один раз. */
export function shouldCelebrateFirstStep(input: FirstStepInput): boolean {
  return input.points === 0 && input.stagesBefore === 0 && !input.seen;
}

/** Текст похвалы: сколько шагов осталось до первого слова (4 этапа) или буквы (3 этапа, без «говори»). */
export function firstStepText(letter: boolean): string {
  return letter ? "Ещё два шага, и буква ваша" : "Ещё три шага, и слово ваше";
}

/** Показывали ли похвалу на этом устройстве. Без хранилища считаем, что показывали: иначе она была бы при каждом входе. */
export function firstStepSeen(): boolean {
  try {
    return window.localStorage.getItem(FIRST_STEP_KEY) === "1";
  } catch {
    return true;
  }
}

export function markFirstStepSeen(): void {
  try {
    window.localStorage.setItem(FIRST_STEP_KEY, "1");
  } catch {
    // Хранилище недоступно: firstStepSeen и так вернёт true.
  }
}
