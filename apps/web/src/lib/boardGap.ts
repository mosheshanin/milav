// Отрыв от места выше для широких строк таблицы лидеров (места 6–10, 16.12.2026, вариант Б владельца).
import type { BoardRow } from "@milav/shared";
import { plural } from "./play";

/** «до 5 места 22 очка»; при равных очках «вровень с местом выше»; без места выше ничего. */
export function gapText(row: Pick<BoardRow, "points">, above: Pick<BoardRow, "points" | "rank"> | undefined): string | null {
  if (!above) return null;
  const gap = above.points - row.points;
  if (gap <= 0) return "вровень с местом выше";
  return `до ${above.rank} места ${gap} ${plural(gap, "очко", "очка", "очков")}`;
}
