// Тройка лидеров: пьедестал и карточка человека по нажатию (12.12.2026, решение владельца).
// Фото Telegram у всех, у кого включено «Моё фото» (по умолчанию с 16.12.2026, `BoardRow.photo`); фамилия только у
// тех, кто сам включил «Показывать фамилию в тройке лидеров» (`BoardRow.profile`). Фото отдаёт наш сервер (`avatarSrc`,
// `/api/avatar/...`); фото нет или оно не загрузилось — фигура статуса.
import { useState } from "react";
import { BookOpen, Star } from "lucide-react";
import { avatarSrc, type BoardRow } from "@milav/shared";
import { Icon3D, statusIcon } from "./Icon3D";
import { Overlay } from "./play";
import { Chip } from "./ui";

/** Цвет места: золото, серебро, бронза на токенах (в тёмной теме у них свои значения). */
const PLACE_STYLE = [
  { ring: "border-rarity-legendary", soft: "bg-rarity-legendary-soft", ink: "text-rarity-legendary", bar: "h-20", size: "size-20" },
  { ring: "border-rarity-common", soft: "bg-line", ink: "text-rarity-common", bar: "h-12", size: "size-16" },
  { ring: "border-brand-orange", soft: "bg-danger-soft", ink: "text-brand-orange", bar: "h-8", size: "size-16" },
] as const;

/** Аватар: фото, если оно есть («Моё фото» включено) и загрузилось; иначе фигура статуса, как обещано в «Настройках». */
export function Avatar({ row, className }: { row: BoardRow; className: string }) {
  const [broken, setBroken] = useState(false);
  const photo = row.profile?.photo ?? row.photo;
  if (photo && !broken) {
    return (
      <img
        src={avatarSrc(photo)}
        alt=""
        aria-hidden
        draggable={false}
        referrerPolicy="no-referrer"
        className={`shrink-0 rounded-full object-cover ${className}`}
        data-testid="podium-photo"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft font-bold text-accent ${className}`} aria-hidden>
      <Icon3D name={statusIcon(row.status.key)} className="size-3/4" />
    </span>
  );
}

function pointsText(row: BoardRow, week: boolean): string {
  return week ? `+${row.points}` : String(row.points);
}

/** Пьедестал: второе место слева, первое по центру, третье справа. Нажатие открывает карточку. */
export function Podium({ rows, week }: { rows: BoardRow[]; week: boolean }) {
  const [open, setOpen] = useState<BoardRow | null>(null);
  const order = [1, 0, 2].filter((i) => rows[i] !== undefined);
  return (
    <>
      <div className="flex items-end justify-center gap-2" data-testid="board-podium">
        {order.map((i) => {
          const row = rows[i]!;
          const style = PLACE_STYLE[i]!;
          return (
            <button
              key={`${i}-${row.name}-${row.points}`}
              type="button"
              data-testid={row.me ? "board-row-me" : "board-podium-place"}
              data-place={i + 1}
              aria-label={`${i + 1} место: ${row.profile?.fullName ?? row.name}`}
              onClick={() => setOpen(row)}
              className="flex min-w-0 flex-1 flex-col items-center gap-1 active:opacity-80"
            >
              {i === 0 && <Icon3D name="crown" className="size-8" />}
              <span className={`rounded-full border-4 ${style.ring} ${row.me ? "ring-2 ring-accent" : ""}`}>
                <Avatar row={row} className={style.size} />
              </span>
              <span className="line-clamp-2 w-full break-words text-center text-sm font-semibold leading-tight" data-testid="podium-name">
                {row.profile?.fullName ?? row.name}
              </span>
              {row.me && <Chip tone="accent">Вы</Chip>}
              <span
                title={row.status.name}
                aria-label={`Статус: ${row.status.name}`}
                data-testid="board-status"
                className="flex items-center gap-1 text-xs text-ink-soft"
              >
                <Icon3D name={statusIcon(row.status.key)} className="size-5" />
                {row.status.name}
              </span>
              <span className="flex items-center gap-2 text-sm">
                <span className="flex items-center gap-1 text-ink-soft" aria-label={`Сдано уроков: ${row.lessons}`} data-testid="board-lessons">
                  <BookOpen className="size-4" aria-hidden />
                  {row.lessons}
                </span>
                <span className="flex items-center gap-1 font-semibold" data-testid="board-points" aria-label={week ? `Очки за неделю: ${row.points}` : `Очки: ${row.points}`}>
                  <Star className="size-4 fill-brand-yellow text-brand-yellow" aria-hidden />
                  {pointsText(row, week)}
                </span>
              </span>
              <span className={`flex w-full items-center justify-center rounded-t-control text-2xl font-bold ${style.bar} ${style.soft} ${style.ink}`}>{i + 1}</span>
            </button>
          );
        })}
      </div>
      {open && <PersonCard row={open} week={week} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Карточка человека (тройка и места 4–5): фото, имя, место, статус, уроки и очки. Только то, что уже видно в таблице. */
export function PersonCard({ row, week, onClose }: { row: BoardRow; week: boolean; onClose: () => void }) {
  // У тройки обводка её медали, дальше нейтральная.
  const ring = row.rank <= PLACE_STYLE.length ? PLACE_STYLE[row.rank - 1]!.ring : "border-line";
  const name = row.profile?.fullName ?? row.name;
  return (
    <Overlay onClose={onClose} label={name}>
      <div className="flex flex-col items-center gap-3 text-center" data-testid="person-card">
        <span className={`rounded-full border-4 ${ring}`}>
          <Avatar row={row} className="size-24" />
        </span>
        <h2 className="text-xl font-bold" data-testid="person-name">
          {name}
        </h2>
        <Chip tone="accent">
          {row.rank} место · {week ? "неделя" : "всё время"}
        </Chip>
        <dl className="grid w-full grid-cols-3 gap-2 text-sm">
          <div className="rounded-control bg-page p-2">
            <dt className="text-ink-soft">Статус</dt>
            <dd className="mt-1 flex flex-col items-center gap-1 font-semibold">
              <Icon3D name={statusIcon(row.status.key)} className="size-8" />
              {row.status.name}
            </dd>
          </div>
          <div className="rounded-control bg-page p-2">
            <dt className="text-ink-soft">Уроков сдано</dt>
            <dd className="mt-1 text-xl font-semibold">{row.lessons}</dd>
          </div>
          <div className="rounded-control bg-page p-2">
            <dt className="text-ink-soft">{week ? "За неделю" : "Очков"}</dt>
            <dd className="mt-1 flex items-center justify-center gap-1 text-xl font-semibold">
              <Star className="size-5 fill-brand-yellow text-brand-yellow" aria-hidden />
              {pointsText(row, week)}
            </dd>
          </div>
        </dl>
        {/* Фамилию показывают только в тройке и только по согласию; фото по умолчанию у всех, поэтому про фото не пишем. */}
        {!row.profile && row.rank <= PLACE_STYLE.length && (
          <p className="text-xs text-ink-soft" data-testid="person-surname-note">
            {row.me ? "Фамилию в тройке можно показать: «Настройки» → «Приватность»." : "Фамилия не показывается: человек её не открыл."}
          </p>
        )}
      </div>
    </Overlay>
  );
}
