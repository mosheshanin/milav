// Места сразу после пьедестала (16.12.2026, решение владельца): 4 и 5 — две карточки рядом (вариант А), 6–10 — широкие
// строки с отрывом от места выше (вариант Б). Подробнее пьедестала не показываем: фамилия только у тройки, фото только
// у тех, кто включил «Моё фото из Telegram» (`BoardRow.photo`).
import { useState } from "react";
import { BookOpen, Star } from "lucide-react";
import type { BoardRow } from "@milav/shared";
import { gapText } from "../lib/boardGap";
import { Icon3D, statusIcon } from "./Icon3D";
import { PhotoCircle } from "./PhotoCircle";
import { Avatar, PersonCard } from "./Podium";
import { Chip } from "./ui";

function pointsText(row: BoardRow, week: boolean): string {
  return week ? `+${row.points}` : String(row.points);
}

function Points({ row, week, className = "" }: { row: BoardRow; week: boolean; className?: string }) {
  return (
    <span
      className={`flex items-center gap-1 font-semibold ${className}`}
      data-testid="board-points"
      aria-label={week ? `Очки за неделю: ${row.points}` : `Очки: ${row.points}`}
    >
      <Star className="size-4 fill-brand-yellow text-brand-yellow" aria-hidden />
      {pointsText(row, week)}
    </span>
  );
}

function Lessons({ row, className = "" }: { row: BoardRow; className?: string }) {
  return (
    <span className={`flex items-center gap-1 text-ink-soft ${className}`} title="Сдано уроков" aria-label={`Сдано уроков: ${row.lessons}`} data-testid="board-lessons">
      <BookOpen className="size-4" aria-hidden />
      {row.lessons}
    </span>
  );
}

/** Места 4 и 5: две карточки в ряд, нажатие открывает карточку человека. */
export function NearCards({ rows, week }: { rows: BoardRow[]; week: boolean }) {
  const [open, setOpen] = useState<BoardRow | null>(null);
  if (rows.length === 0) return null;
  return (
    <>
      <div className="grid grid-cols-2 gap-2" data-testid="board-near">
        {rows.map((row) => (
          <button
            key={`${row.rank}-${row.name}-${row.points}`}
            type="button"
            onClick={() => setOpen(row)}
            data-testid={row.me ? "board-row-me" : "board-near-place"}
            data-place={row.rank}
            aria-label={`${row.rank} место: ${row.name}`}
            className={`skin-card flex min-w-0 flex-col items-center gap-1 rounded-card border p-3 active:opacity-80 ${
              row.me ? "border-accent bg-accent-soft" : "border-line bg-surface"
            }`}
          >
            <span className="text-sm font-bold text-accent">{row.rank} место</span>
            <span className={`rounded-full ${row.me ? "ring-2 ring-accent" : ""}`}>
              <Avatar row={row} className="size-14" />
            </span>
            <span className="w-full truncate text-center font-semibold" data-testid="near-name">
              {row.name}
            </span>
            {row.me && <Chip tone="accent">Вы</Chip>}
            <span title={row.status.name} aria-label={`Статус: ${row.status.name}`} data-testid="board-status" className="flex items-center gap-1 text-xs text-ink-soft">
              <Icon3D name={statusIcon(row.status.key)} className="size-5" />
              {row.status.name}
            </span>
            <span className="flex items-center gap-3 text-sm">
              <Lessons row={row} />
              <Points row={row} week={week} />
            </span>
          </button>
        ))}
      </div>
      {open && <PersonCard row={open} week={week} onClose={() => setOpen(null)} />}
    </>
  );
}

/**
 * Места 6–10: строка выше обычной, на цветном фоне. Первая линия как у обычной строки (имя, уроки, очки — столбцы
 * совпадают с подписями над списком), вторая во всю ширину справа от фигуры: отрыв от места выше.
 */
export function WideRow({ row, above, week }: { row: BoardRow; above: BoardRow | undefined; week: boolean }) {
  const gap = gapText(row, above);
  return (
    <li
      data-testid={row.me ? "board-row-me" : "board-row-wide"}
      className={`flex items-center gap-2 rounded-control px-3 py-2.5 ${row.me ? "bg-accent-soft font-semibold ring-2 ring-accent" : "bg-accent-soft"}`}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-accent text-sm font-bold text-accent">{row.rank}</span>
      <span title={row.status.name} aria-label={`Статус: ${row.status.name}`} data-testid="board-status" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface">
        <PhotoCircle photo={row.photo} className="size-10" testId="board-photo" fallback={<Icon3D name={statusIcon(row.status.key)} className="size-7" />} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate font-semibold">{row.name}</span>
          {row.me && <Chip tone="accent">Вы</Chip>}
          <Lessons row={row} className="w-11 shrink-0 font-normal" />
          <Points row={row} week={week} className="w-16 shrink-0" />
        </span>
        {gap && (
          <span className="truncate text-sm font-normal text-accent" data-testid="board-gap">
            {gap}
          </span>
        )}
      </span>
    </li>
  );
}
