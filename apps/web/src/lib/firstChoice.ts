// Выбор пути на последнем слайде заставки (20.12.2026, docs/SPEC.md, «Заставка при запуске»): «с алфавита» или «к словам».
// Заставка живёт вне приложения (main.tsx), поэтому выбор лежит здесь, а главная забирает его, когда загрузит прогресс.
// Только в памяти: после перезапуска выбора нет, и новичка встречает карточка «С чего начнём?».
export type FirstChoice = "alphabet" | "words";

let pending: FirstChoice | null = null;
const listeners = new Set<() => void>();

/** Заставка: ученик нажал одну из двух кнопок. */
export function setFirstChoice(kind: FirstChoice): void {
  pending = kind;
  for (const listener of [...listeners]) listener();
}

/** Главная: забрать выбор (второй раз вернёт null). */
export function takeFirstChoice(): FirstChoice | null {
  const kind = pending;
  pending = null;
  return kind;
}

/** Главная: узнать о выборе, сделанном после её загрузки. Возвращает отписку. */
export function onFirstChoice(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
