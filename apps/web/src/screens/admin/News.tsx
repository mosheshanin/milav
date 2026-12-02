// «Что нового» (docs/NEWS.md): список новинок приложения и отметки, рассказали ли о них ученикам.
// Этап 1: новинки заносит Claude в конце задачи (NEWS в packages/shared/src/news.ts), здесь отметки вручную.
// Этап 2: снимки и видео новинки под текстом. Этап 3: статья-дайджест в канал (NewsDigest.tsx) ставит отметку «в канале» сама.
// Этап 4: рассылка статьи в бот (NewsBroadcast.tsx) ставит отметку «в боте» сама, когда очередь закончится.
import { useState } from "react";
import { NEWS_STATE_TITLES, newsPending, newsState, type AdminNewsItem, type AdminNewsResponse, type NewsMark, type NewsMediaFile, type NewsState } from "@milav/shared";
import { api } from "../../api";
import { Toggle } from "../../components/Controls";
import { Button, Card, Chip, type ChipTone } from "../../components/ui";
import { adminErrorText, dateTimeText, dayText } from "../../lib/adminText";
import { LoadView, useLoad } from "./load";
import { NewsBroadcast } from "./NewsBroadcast";
import { NewsDigest } from "./NewsDigest";

type Filter = "pending" | "all";

const STATE_TONES: Record<NewsState, ChipTone> = { new: "accent", partial: "accent", done: "success", skipped: "neutral" };

/** `onOpenChannelPost` открывает «Пост в канал» (запасной путь, если Telegram не примет статью). */
export function News({ onOpenChannelPost }: { onOpenChannelPost?: () => void }) {
  const [value, reload] = useLoad(() => api.admin.news());
  return <LoadView value={value} reload={reload}>{(data) => <NewsView first={data} onOpenChannelPost={onOpenChannelPost} />}</LoadView>;
}

function NewsView({ first, onOpenChannelPost }: { first: AdminNewsResponse; onOpenChannelPost?: () => void }) {
  const [items, setItems] = useState<AdminNewsItem[]>(first.items);
  const [filter, setFilter] = useState<Filter>("pending");
  // Отмеченные сейчас остаются на экране до смены фильтра: карточка не исчезает из-под пальца.
  const [touched, setTouched] = useState<Set<string>>(new Set());

  const pending = items.filter((i) => newsPending(i.status));
  const shown = filter === "all" ? items : items.filter((i) => newsPending(i.status) || touched.has(i.id));

  const choose = (f: Filter) => {
    setFilter(f);
    setTouched(new Set());
  };
  const update = (item: AdminNewsItem) => updateMany([item]);
  const updateMany = (changed: AdminNewsItem[]) => {
    const byId = new Map(changed.map((i) => [i.id, i]));
    setItems((prev) => prev.map((i) => byId.get(i.id) ?? i));
    setTouched((prev) => new Set([...prev, ...byId.keys()]));
  };

  return (
    <>
      <p className="text-sm text-ink-soft">
        Новинки приложения для статьи-дайджеста в канале и в боте. Их заносит Claude в конце каждой задачи. Статья в канал
        и рассылка в бот отмечают новинки сами; то, о чём рассказали другим путём, отмечайте вручную.
      </p>
      <NewsDigest items={items} onPublished={updateMany} onOpenChannelPost={onOpenChannelPost} />
      <NewsBroadcast items={items} onItems={setItems} />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Какие новинки показать">
        <Button
          variant={filter === "pending" ? "secondary" : "ghost"}
          className="min-h-10"
          aria-pressed={filter === "pending"}
          onClick={() => choose("pending")}
          data-testid="news-filter-pending"
        >
          Ещё не сообщено · {pending.length}
        </Button>
        <Button
          variant={filter === "all" ? "secondary" : "ghost"}
          className="min-h-10"
          aria-pressed={filter === "all"}
          onClick={() => choose("all")}
          data-testid="news-filter-all"
        >
          Все · {items.length}
        </Button>
      </div>
      {shown.length === 0 ? (
        <Card data-testid="news-empty">
          <p className="text-ink-soft">Обо всём уже рассказали. Новые новинки появятся здесь после следующих задач.</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="news-list">
          {shown.map((item) => (
            <li key={item.id}>
              <NewsCard item={item} onSaved={update} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Снимки и видео новинки, лентой с прокруткой вбок. Нажатие открывает файл целиком. */
function NewsMedia({ files }: { files: NewsMediaFile[] }) {
  if (files.length === 0) {
    return <p className="text-sm text-ink-soft">Снимков ещё нет: их снимает Claude (npm run news:shots).</p>;
  }
  return (
    <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1" data-testid="news-media">
      {files.map((f) =>
        f.kind === "video" ? (
          <video key={f.file} src={`/${f.file}`} className="h-56 shrink-0 rounded-control border border-line" muted loop playsInline controls preload="metadata" />
        ) : (
          <a key={f.file} href={`/${f.file}`} target="_blank" rel="noreferrer" className="shrink-0">
            <img src={`/${f.file}`} alt="" loading="lazy" className="h-56 w-auto rounded-control border border-line" width={f.width} height={f.height} />
          </a>
        ),
      )}
    </div>
  );
}

function NewsCard({ item, onSaved }: { item: AdminNewsItem; onSaved: (item: AdminNewsItem) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const state = newsState(item.status);
  const { channelAt, botAt, skipped } = item.status;

  async function save(mark: NewsMark) {
    setBusy(true);
    setError(null);
    try {
      onSaved((await api.admin.markNews(item.id, mark)).item);
    } catch (e) {
      setError(adminErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3 p-3" data-testid={`news-${item.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-ink-soft">{dayText(item.date)}</span>
        <span data-testid={`news-${item.id}-state`}>
          <Chip tone={STATE_TONES[state]}>{NEWS_STATE_TITLES[state]}</Chip>
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold">{item.title}</h3>
        <p>{item.text}</p>
        {item.where && <p className="text-sm text-ink-soft">Где: {item.where}</p>}
        <p className="text-sm text-ink-soft">Снять: {item.shots.join("; ")}</p>
      </div>
      <NewsMedia files={item.media} />
      <div className="flex flex-col gap-2">
        <Toggle
          label="Рассказали в канале"
          hint={channelAt !== null ? `Отмечено ${dateTimeText(channelAt)}` : "Пост в @milavnews"}
          checked={channelAt !== null}
          disabled={busy}
          testId={`news-${item.id}-channel`}
          onChange={(v) => void save({ channel: v })}
        />
        <Toggle
          label="Разослали в боте"
          hint={botAt !== null ? `Отмечено ${dateTimeText(botAt)}` : "Сообщение ученикам в чате с ботом"}
          checked={botAt !== null}
          disabled={busy}
          testId={`news-${item.id}-bot`}
          onChange={(v) => void save({ bot: v })}
        />
        <Toggle
          label="Не рассказываем"
          hint="Мелочь или уже неактуально: в дайджест не попадёт"
          checked={skipped}
          disabled={busy}
          testId={`news-${item.id}-skip`}
          onChange={(v) => void save({ skipped: v })}
        />
      </div>
      {error && <p role="alert">{error}</p>}
    </Card>
  );
}
