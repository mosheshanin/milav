import { useCallback, useEffect, useState } from "react";
import { BookOpen, Star } from "lucide-react";
import { NEAR_PLACES, PODIUM_PLACES, WIDE_PLACES, cleanDisplayName, type BoardRow, type LeaderboardResponse, type SettingsRequest } from "@milav/shared";
import { ApiError, api } from "../api";
import { useApp } from "../AppContext";
import { Header } from "../components/Header";
import { Icon3D, statusIcon } from "../components/Icon3D";
import { Toggle } from "../components/Controls";
import { PhotoCircle } from "../components/PhotoCircle";
import { PointsRulesButton } from "../components/PointsRules";
import { NearCards, WideRow } from "../components/BoardNear";
import { Podium } from "../components/Podium";
import { Button, Card, Chip } from "../components/ui";
import { saveErrorText } from "../lib/apiErrors";
import { useBackButton } from "../lib/useBackButton";

type Board = "week" | "all";
type Load = { state: "loading" } | { state: "error"; disabled: boolean } | { state: "ready"; data: LeaderboardResponse };

const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

/** «2026-10-17» → «17 октября» (без часовых поясов: дата уже по Иерусалиму). */
function dayText(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]}`;
}

/** Таблица лидеров: недели и всё время. Участие добровольное, имя берётся из Telegram. */
export function Leaderboard({ onBack }: { onBack: () => void }) {
  const { me, applyPlay } = useApp();
  const [board, setBoard] = useState<Board>("week");
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useBackButton(onBack);

  const fetchBoard = useCallback(async (which: Board) => {
    try {
      setLoad({ state: "ready", data: await api.leaderboard(which) });
    } catch (e) {
      setLoad({ state: "error", disabled: e instanceof ApiError && e.code === "feature_disabled" });
    }
  }, []);

  useEffect(() => {
    setLoad({ state: "loading" });
    void fetchBoard(board);
  }, [board, fetchBoard]);

  async function setParticipation(on: boolean) {
    await saveSetting({ leaderboard: on });
  }

  async function saveSetting(body: SettingsRequest) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.settings(body);
      applyPlay(res.play);
      await fetchBoard(board);
    } catch (e) {
      setMessage(saveErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  const data = load.state === "ready" ? load.data : null;
  const myName = cleanDisplayName(me.user.firstName);

  return (
    <>
      <Header title="Таблица лидеров" onBack={onBack} />
      <main className="mx-auto flex max-w-md flex-col gap-block p-block pb-section" data-testid="leaderboard">
        <div className="flex gap-2" role="tablist">
          {(["week", "all"] as const).map((b) => (
            <button
              key={b}
              type="button"
              role="tab"
              aria-selected={board === b}
              data-testid={`board-${b}`}
              onClick={() => setBoard(b)}
              className={`min-h-10 flex-1 rounded-full px-4 font-semibold ${board === b ? "bg-accent text-white" : "bg-line text-ink-soft"}`}
            >
              {b === "week" ? "Неделя" : "Всё время"}
            </button>
          ))}
        </div>

        {load.state === "loading" && <p className="text-ink-soft">Загрузка…</p>}
        {load.state === "error" && (
          <p className="text-danger">
            {load.disabled ? "Таблица лидеров пока не открыта." : "Не удалось загрузить таблицу. Проверьте интернет и откройте экран ещё раз."}
          </p>
        )}

        {data && (
          <>
            {data.board === "week" && data.weekEndsOn && (
              <p className="text-sm text-ink-soft" data-testid="board-ends">
                Неделя заканчивается в субботу, {dayText(data.weekEndsOn)}, в 24:00 по Иерусалиму. Очки недели считаются с воскресенья.
              </p>
            )}
            {data.top.length === 0 ? (
              <Card>
                <p className="text-ink-soft" data-testid="board-empty">
                  Пока никого нет. Станьте первым: выучите слово, и очки появятся в таблице.
                </p>
              </Card>
            ) : (
              <>
                {/* 1–3 пьедестал, 4–5 карточки, 6–10 широкие строки с отрывом, дальше обычные строки (16.12.2026). */}
                <Podium rows={data.top.slice(0, PODIUM_PLACES)} week={data.board === "week"} />
                <NearCards rows={data.top.slice(PODIUM_PLACES, NEAR_PLACES)} week={data.board === "week"} />
                {data.top.length > NEAR_PLACES && (
                  <>
                    <ColumnTitles week={data.board === "week"} />
                    <ol className="flex flex-col gap-1" data-testid="board-top">
                      {data.top.slice(NEAR_PLACES).map((row, k) => {
                        const i = NEAR_PLACES + k;
                        const key = `${row.rank}-${row.name}-${row.points}`;
                        return i < WIDE_PLACES ? (
                          <WideRow key={key} row={row} above={data.top[i - 1]} week={data.board === "week"} />
                        ) : (
                          <Row key={key} row={row} week={data.board === "week"} />
                        );
                      })}
                    </ol>
                  </>
                )}
              </>
            )}

            {data.participating && data.me && !data.top.some((r) => r.me) && (
              <section className="flex flex-col gap-1" data-testid="board-me">
                <h2 className="mt-2 font-semibold text-ink-soft">Ваше место</h2>
                <ol className="flex flex-col gap-1">
                  {data.me.around.length > 0 ? (
                    data.me.around.map((row) => <Row key={`${row.rank}-${row.name}-${row.points}`} row={row} week={data.board === "week"} />)
                  ) : (
                    <Row row={{ rank: data.me.rank ?? 0, name: myName, points: data.me.points, status: me.status, lessons: me.passedLessons, me: true, ...(me.play.photoUrl ? { photo: me.play.photoUrl } : {}) }} week={data.board === "week"} />
                  )}
                </ol>
              </section>
            )}
            {data.participating && data.me && data.me.rank === null && (
              <p className="text-sm text-ink-soft" data-testid="board-pending">
                Ваши очки ({data.me.points}) появятся в таблице при следующем обновлении.
              </p>
            )}

            <p className="text-sm text-ink-soft">
              Таблица обновляется примерно раз в {board === "week" ? "10" : "30"} минут. Участников с очками: {data.total}.
            </p>
            <PointsRulesButton features={me.play.features} />

            {!data.participating ? (
              <Card className="flex flex-col gap-3" data-testid="board-join">
                <h2 className="font-semibold">Хотите участвовать?</h2>
                <p className="text-sm text-ink-soft">
                  Другие участники увидят ваше имя из Telegram («{myName}», без фамилии и имени пользователя), ваш статус, число сданных уроков и очки.
                  Выйти можно в любой момент, и вы сразу исчезнете из таблицы.
                </p>
                <Button block disabled={busy} onClick={() => void setParticipation(true)} data-testid="board-join-button">
                  Участвовать
                </Button>
              </Card>
            ) : (
              <Card className="flex flex-col gap-3" data-testid="board-in">
                <p className="text-sm text-ink-soft">
                  Вы в таблице: другие видят ваше имя из Telegram («{myName}», без фамилии и имени пользователя), статус, число сданных уроков и очки.
                  Не хотите — выйдите, и вы сразу исчезнете из таблицы. Вернуться можно в любой момент.
                </p>
                <Toggle
                  label="Показывать моё фото и полное имя"
                  hint="Только если вы войдёте в тройку лидеров: тогда другие увидят вашу фамилию и аватар из Telegram. Без этого в тройке только имя. По умолчанию выключено, выключить можно в любой момент."
                  checked={me.play.settings.leaderboardProfile}
                  disabled={busy}
                  testId="toggle-leaderboard-profile"
                  onChange={(v) => void saveSetting({ leaderboardProfile: v })}
                />
                <Toggle
                  label="Моё фото из Telegram"
                  hint="Ваш аватар виден в шапке приложения вместо фигуры статуса и другим в таблице на любом месте. Фамилия при этом не показывается. По умолчанию выключено."
                  checked={me.play.settings.showPhoto}
                  disabled={busy}
                  testId="toggle-show-photo"
                  onChange={(v) => void saveSetting({ showPhoto: v })}
                />
                <Button variant="ghost" block disabled={busy} onClick={() => void setParticipation(false)} data-testid="board-leave-button">
                  Выйти из таблицы
                </Button>
              </Card>
            )}
            {message && <p className="text-danger">{message}</p>}
          </>
        )}
      </main>
    </>
  );
}

/**
 * Подписи столбцов над списком (25.11.2026, вариант 2 владельца): книжка — сданные уроки, звезда — очки
 * (на «Неделе» очки с воскресенья, со знаком «+»).
 */
function ColumnTitles({ week }: { week: boolean }) {
  return (
    <div className="flex items-center gap-3 px-3 text-sm text-ink-soft" data-testid="board-columns" aria-hidden>
      <span className="flex-1">Место и ученик</span>
      <span className="flex items-center gap-1">
        <BookOpen className="size-4" />
        уроки
      </span>
      <span className="flex items-center gap-1">
        <Star className="size-4 fill-brand-yellow text-brand-yellow" />
        {week ? "за неделю" : "очки"}
      </span>
    </div>
  );
}

function Row({ row, week }: { row: BoardRow; week: boolean }) {
  const points = week ? `+${row.points}` : String(row.points);
  return (
    <li
      data-testid={row.me ? "board-row-me" : "board-row"}
      className={`flex items-center gap-2 rounded-control px-3 py-2 ${row.me ? "bg-accent-soft font-semibold" : "bg-surface"}`}
    >
      <span className="w-6 shrink-0 text-right text-ink-soft">{row.rank}</span>
      <span
        title={row.status.name}
        aria-label={`Статус: ${row.status.name}`}
        data-testid="board-status"
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xl leading-none"
      >
        <PhotoCircle photo={row.photo} className="size-8" testId="board-photo" fallback={<Icon3D name={statusIcon(row.status.key)} className="size-6" />} />
      </span>
      <span className="min-w-0 flex-1 truncate">{row.name}</span>
      {row.me && <Chip tone="accent">Вы</Chip>}
      <span
        className="flex w-11 shrink-0 items-center gap-1 font-normal text-ink-soft"
        title="Сдано уроков"
        aria-label={`Сдано уроков: ${row.lessons}`}
        data-testid="board-lessons"
      >
        <BookOpen className="size-4" aria-hidden />
        {row.lessons}
      </span>
      <span
        className="flex w-16 shrink-0 items-center gap-1 font-semibold"
        aria-label={week ? `Очки за неделю: ${row.points}` : `Очки: ${row.points}`}
        data-testid="board-points"
      >
        <Star className="size-4 fill-brand-yellow text-brand-yellow" aria-hidden />
        {points}
      </span>
    </li>
  );
}
