// «Что нового», этап 4 (docs/NEWS.md): рассылка статьи-дайджеста ученикам в чат с ботом.
// Выбор новинок (о которых в боте ещё не рассказали), «Прислать мне» (статья как в боте, с его кнопками), запуск с
// подтверждением, ход рассылки и «Остановить». Отправляет сервер частями по таймеру; новинки отмечаются «Разослали
// в боте» сами, когда очередь закончится.
import { useMemo, useState } from "react";
import {
  NEWS_BROADCAST_STATE_TITLES,
  NEWS_HOURS_FROM,
  NEWS_HOURS_TO,
  minuteText,
  newsForBot,
  plural,
  type AdminNewsBroadcastResponse,
  type AdminNewsItem,
  type NewsBroadcastInfo,
} from "@milav/shared";
import { ApiError, api } from "../../api";
import { Button, Card } from "../../components/ui";
import { adminErrorText, dateTimeText } from "../../lib/adminText";
import { confirmAction } from "../../telegram";
import { LoadView, useLoad } from "./load";

const newsText = (n: number) => `${n} ${plural(n, "новинка", "новинки", "новинок")}`;
const studentsText = (n: number) => `${n} ${plural(n, "ученик", "ученика", "учеников")}`;

type Status = { tone: "ok" | "error"; text: string };

/** `items` — все новинки (новые сверху); `onItems` заменяет список после обновления (отметки «в боте»). */
export function NewsBroadcast({ items, onItems }: { items: AdminNewsItem[]; onItems: (items: AdminNewsItem[]) => void }) {
  const [value, reload] = useLoad(() => api.admin.newsBroadcast());
  return (
    <Card className="flex flex-col gap-block" data-testid="broadcast">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold">Рассылка в бот</h2>
        <p className="text-sm text-ink-soft">
          Та же статья приходит ученикам в чат с ботом, с кнопками «Открыть Milav» и «Не присылать новости». Бот пишет
          частями, до 40 статей в минуту, с {minuteText(NEWS_HOURS_FROM)} до {minuteText(NEWS_HOURS_TO)} по часам ученика и не в шаббат.
          Не получат выключившие «Новости о приложении» и контрольная группа (как у напоминаний): по ней видно, возвращает
          ли статья учеников («Напоминания» → «Учёт рассылок»).
        </p>
      </div>
      <LoadView value={value} reload={reload}>
        {(data) => <BroadcastView first={data} items={items} onItems={onItems} />}
      </LoadView>
    </Card>
  );
}

function BroadcastView({ first, items, onItems }: { first: AdminNewsBroadcastResponse; items: AdminNewsItem[]; onItems: (items: AdminNewsItem[]) => void }) {
  const [state, setState] = useState<AdminNewsBroadcastResponse>(first);
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);

  const running = state.broadcast?.state === "running" ? state.broadcast : null;
  // В идущей рассылке новинки ещё не отмечены «в боте»: второй раз их не предлагаем.
  const inFlight = new Set(running?.ids ?? []);
  const candidates = useMemo(() => [...items].reverse().filter((i) => newsForBot(i.status) && !inFlight.has(i.id)), [items, running?.id]);
  const chosen = candidates.filter((i) => !unchecked.has(i.id));

  async function act(action: () => Promise<AdminNewsBroadcastResponse>, ok: string) {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      setState(await action());
      setStatus({ tone: "ok", text: ok });
    } catch (e) {
      const detail = e instanceof ApiError && e.detail ? ` Ответ Telegram: «${e.detail}».` : "";
      setStatus({ tone: "error", text: `${adminErrorText(e)}${detail}` });
    } finally {
      setBusy(false);
    }
  }

  const ids = () => chosen.map((i) => i.id);
  const sendMe = () => act(() => api.admin.startNewsBroadcast({ ids: ids(), me: true }), "Статья пришла вам в чат с ботом, как её получат ученики: с кнопками «Открыть Milav» и «Не присылать новости».");
  const start = async () => {
    if (busy || chosen.length === 0) return;
    if (!(await confirmAction(`Разослать статью (${newsText(chosen.length)}) ученикам в чат с ботом? Получат до ${studentsText(state.audience)}.`))) return;
    await act(async () => {
      const res = await api.admin.startNewsBroadcast({ ids: ids() });
      setUnchecked(new Set());
      return res;
    }, "Рассылка началась. Бот отправляет частями; нажмите «Обновить», чтобы посмотреть, сколько дошло.");
  };
  const stop = async () => {
    if (busy || !running) return;
    if (!(await confirmAction("Остановить рассылку? Кому уже отправили, у тех статья останется; новинки не отметятся «Разослали в боте»."))) return;
    await act(() => api.admin.stopNewsBroadcast(), "Рассылка остановлена.");
  };
  const refresh = () =>
    act(async () => {
      const [next, news] = await Promise.all([api.admin.newsBroadcast(), api.admin.news()]);
      onItems(news.items);
      return next;
    }, "Обновлено.");

  return (
    <>
      {state.broadcast && <Progress info={state.broadcast} />}
      <div className="flex flex-wrap gap-2">
        {state.broadcast && (
          <Button variant="ghost" className="min-h-10" disabled={busy} onClick={() => void refresh()} data-testid="broadcast-refresh">
            Обновить
          </Button>
        )}
        {running && (
          <Button variant="ghost" className="min-h-10" disabled={busy} onClick={() => void stop()} data-testid="broadcast-stop">
            Остановить
          </Button>
        )}
      </div>

      {candidates.length === 0 ? (
        <p className="text-ink-soft" data-testid="broadcast-empty">
          {running ? "Все новинки уже в этой рассылке." : "Обо всём уже рассказали в боте. Новые новинки появятся здесь после следующих задач."}
        </p>
      ) : (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-semibold">Что войдёт в статью</legend>
            {candidates.map((i) => (
              <label key={i.id} className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 size-5 shrink-0 accent-accent"
                  checked={!unchecked.has(i.id)}
                  disabled={busy}
                  data-testid={`broadcast-item-${i.id}`}
                  onChange={(e) => {
                    setStatus(null);
                    setUnchecked((prev) => {
                      const next = new Set(prev);
                      if (e.target.checked) next.delete(i.id);
                      else next.add(i.id);
                      return next;
                    });
                  }}
                />
                <span className="min-w-0 break-words">{i.title}</span>
              </label>
            ))}
          </fieldset>
          <p className="text-sm text-ink-soft" data-testid="broadcast-audience">
            {newsText(chosen.length)} · получат до {studentsText(state.audience)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" disabled={busy || chosen.length === 0} onClick={() => void sendMe()} data-testid="broadcast-send-me">
              Прислать мне
            </Button>
            <Button disabled={busy || chosen.length === 0 || !!running || state.audience === 0} onClick={() => void start()} data-testid="broadcast-start">
              Разослать ученикам
            </Button>
          </div>
          {running && <p className="text-sm text-ink-soft">Новую рассылку можно начать, когда закончится или будет остановлена эта.</p>}
        </>
      )}

      {status && (
        <p
          role={status.tone === "error" ? "alert" : "status"}
          className={`break-words rounded-card border bg-surface p-3 ${status.tone === "error" ? "border-danger" : "border-line"}`}
          data-testid="broadcast-status"
        >
          {status.text}
        </p>
      )}
    </>
  );
}

/** Ход рассылки: сколько получили, сколько ждут утра, кому не дошло. */
function Progress({ info }: { info: NewsBroadcastInfo }) {
  const done = info.total - info.pending;
  return (
    <div className="flex flex-col gap-1 rounded-card border border-line bg-surface p-3" data-testid="broadcast-progress">
      <p className="font-semibold">
        {NEWS_BROADCAST_STATE_TITLES[info.state]} №{info.id}: {newsText(info.ids.length)}
      </p>
      <p className="text-sm text-ink-soft">
        Начата {dateTimeText(info.createdAt)}
        {info.finishedAt !== null && `, ${info.state === "done" ? "закончена" : "остановлена"} ${dateTimeText(info.finishedAt)}`}.
      </p>
      <p data-testid="broadcast-counts">
        Обработано {done} из {info.total}: получили <b>{info.sent}</b>
        {info.held > 0 && <>, контроль {info.held}</>}
        {info.blocked > 0 && <>, бот заблокирован {info.blocked}</>}
        {info.off > 0 && <>, выключили новости {info.off}</>}
        {info.failed > 0 && <>, не дошло {info.failed}</>}.
        {info.pending > 0 && (
          <>
            {" "}
            В очереди {info.pending}
            {info.waiting > 0 && <>, из них ждут утра или конца шаббата {info.waiting}</>}.
          </>
        )}
      </p>
      {info.lastError && (
        <p className="text-sm text-danger" data-testid="broadcast-error">
          Последняя ошибка Telegram: «{info.lastError}». Её можно переслать Claude.
        </p>
      )}
    </div>
  );
}
