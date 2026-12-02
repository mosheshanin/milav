// «Что нового», этап 3 (docs/NEWS.md): статья-дайджест Telegram для канала из новинок, о которых там ещё не рассказали.
// Выбор новинок, предпросмотр статьи, «Прислать мне», «Опубликовать в канал» (новинки отмечаются сами) и запасной путь:
// текст статьи в черновик «Пост в канал», если Telegram статью не примет.
import { useMemo, useState } from "react";
import {
  CHANNEL_DEFAULT,
  DIGEST_LENGTH_MAX,
  DIGEST_MEDIA_MAX,
  DIGEST_TITLE,
  buildNewsDigest,
  digestFits,
  digestPostText,
  newsForChannel,
  plural,
  type AdminNewsItem,
  type DigestTarget,
  type RichBlock,
  type RichText,
} from "@milav/shared";
import { ApiError, api } from "../../api";
import { Toggle } from "../../components/Controls";
import { Button, Card } from "../../components/ui";
import { adminErrorText } from "../../lib/adminText";
import { saveChannelDraft } from "../../lib/channelDraft";
import { confirmAction, getTelegram } from "../../telegram";

const inputClass = "min-h-12 w-full rounded-control border border-line bg-page px-3 text-ink";
const num = (n: number) => n.toLocaleString("ru-RU");
const newsText = (n: number) => `${n} ${plural(n, "новинка", "новинки", "новинок")}`;

function openLink(url: string): void {
  const tg = getTelegram();
  if (tg?.openTelegramLink && url.startsWith("https://t.me/")) tg.openTelegramLink(url);
  else window.open(url, "_blank", "noopener");
}

type Status = { tone: "ok" | "error"; text: string; link?: string; fallback?: boolean };

/**
 * `items` — все новинки (новые сверху, как в списке). В статью идут выбранные из тех, о которых в канале не рассказали,
 * по порядку каталога: старые сверху.
 */
export function NewsDigest({
  items,
  onPublished,
  onOpenChannelPost,
}: {
  items: AdminNewsItem[];
  onPublished: (items: AdminNewsItem[]) => void;
  onOpenChannelPost?: () => void;
}) {
  const candidates = useMemo(() => [...items].reverse().filter((i) => newsForChannel(i.status)), [items]);
  // Снятые галочки: всё остальное из кандидатов в статье (новые новинки попадают в неё сами).
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
  const [channel, setChannel] = useState(CHANNEL_DEFAULT);
  const [silent, setSilent] = useState(false);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);

  const chosen = useMemo(() => candidates.filter((i) => !unchecked.has(i.id)), [candidates, unchecked]);
  // Предпросмотр со снимками с этого же сайта (адрес без домена), сервер подставит https://milav.app.
  const digest = useMemo(() => buildNewsDigest(chosen, ""), [chosen]);
  const fits = digestFits(digest);

  const toggle = (id: string, on: boolean) => {
    setStatus(null);
    setUnchecked((prev) => {
      const next = new Set(prev);
      if (on) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  async function send(target: DigestTarget) {
    if (busy || chosen.length === 0) return;
    if (!fits) {
      setStatus({ tone: "error", text: adminErrorText(new ApiError(400, "digest_too_big")) });
      return;
    }
    const where = channel.trim() || CHANNEL_DEFAULT;
    if (target === "channel" && !(await confirmAction(`Опубликовать статью «${DIGEST_TITLE}» (${newsText(chosen.length)}) в ${where}? Её сразу увидят подписчики.`))) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await api.admin.newsDigest({ target, ids: chosen.map((i) => i.id), channel: where, ...(silent ? { silent: true } : {}) });
      if (target === "me") {
        setStatus({ tone: "ok", text: "Статья пришла вам в чат с ботом. Проверьте, как она выглядит, снимки и кнопку «Открыть Milav»." });
      } else {
        onPublished(res.items);
        setUnchecked(new Set());
        setPreview(false);
        setStatus({ tone: "ok", text: `Опубликовано в ${where}. ${newsText(res.items.length)} отмечены «Рассказали в канале».`, ...(res.link ? { link: res.link } : {}) });
      }
    } catch (e) {
      const detail = e instanceof ApiError && e.detail ? ` Ответ Telegram: «${e.detail}».` : "";
      const fallback = e instanceof ApiError && e.code !== "digest_stale" && e.code !== "forbidden" && e.status >= 500;
      setStatus({ tone: "error", text: `${adminErrorText(e)}${detail}`, fallback });
    } finally {
      setBusy(false);
    }
  }

  function toChannelPost() {
    saveChannelDraft(digestPostText(chosen));
    setStatus({ tone: "ok", text: "Текст статьи положен в черновик «Пост в канал». Снимки там можно добавить картинками." });
    onOpenChannelPost?.();
  }

  return (
    <Card className="flex flex-col gap-block" data-testid="digest">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold">Статья в канал</h2>
        <p className="text-sm text-ink-soft">
          Бот соберёт статью Telegram со снимками из новинок, о которых в канале ещё не рассказали. Сначала «Прислать мне»;
          после публикации новинки отметятся «Рассказали в канале» сами.
        </p>
      </div>

      {candidates.length === 0 ? (
        <p className="text-ink-soft" data-testid="digest-empty">
          Обо всём уже рассказали в канале. Новые новинки появятся здесь после следующих задач.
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
                  data-testid={`digest-item-${i.id}`}
                  onChange={(e) => toggle(i.id, e.target.checked)}
                />
                <span className="min-w-0 break-words">
                  {i.title}
                  {i.media.length === 0 && <span className="block text-sm text-ink-soft">без снимков</span>}
                </span>
              </label>
            ))}
          </fieldset>

          <p className={`text-sm ${fits ? "text-ink-soft" : "text-danger"}`} data-testid="digest-stats">
            {newsText(chosen.length)} · {num(digest.length)} из {num(DIGEST_LENGTH_MAX)} знаков · снимков и видео {digest.media} из {DIGEST_MEDIA_MAX}
            {digest.mediaDropped > 0 && ` (ещё ${digest.mediaDropped} не войдут: у каждой новинки остаётся первый снимок)`}
          </p>

          <label className="flex flex-col gap-1">
            <span className="font-semibold">Канал</span>
            <input type="text" autoComplete="off" className={inputClass} value={channel} onChange={(e) => setChannel(e.target.value)} data-testid="digest-channel" />
          </label>
          <Toggle label="Без звука" hint="Подписчики получат статью без звукового уведомления." checked={silent} testId="digest-silent" onChange={setSilent} />

          <Button variant="ghost" className="min-h-10 self-start" disabled={chosen.length === 0} onClick={() => setPreview((v) => !v)} data-testid="digest-preview-toggle">
            {preview ? "Скрыть статью" : "Как будет выглядеть"}
          </Button>
          {preview && chosen.length > 0 && <DigestPreview blocks={digest.blocks} />}

          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" disabled={busy || chosen.length === 0} onClick={() => void send("me")} data-testid="digest-send-me">
              Прислать мне
            </Button>
            <Button disabled={busy || chosen.length === 0} onClick={() => void send("channel")} data-testid="digest-publish">
              Опубликовать в канал
            </Button>
          </div>
        </>
      )}

      {status && (
        <div
          role={status.tone === "error" ? "alert" : "status"}
          className={`flex flex-col items-start gap-2 rounded-card border bg-surface p-3 ${status.tone === "error" ? "border-danger" : "border-line"}`}
          data-testid="digest-status"
        >
          <p className="break-words">{status.text}</p>
          {status.link && (
            <Button variant="ghost" className="min-h-10" onClick={() => openLink(status.link!)} data-testid="digest-open">
              Открыть статью
            </Button>
          )}
          {status.fallback && chosen.length > 0 && (
            <Button variant="ghost" className="min-h-10" onClick={toChannelPost} data-testid="digest-to-post">
              Перенести в «Пост в канал»
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

function Rich({ text }: { text: RichText }) {
  if (typeof text === "string") return <>{text}</>;
  if (Array.isArray(text)) return <>{text.map((t, i) => <Rich key={i} text={t} />)}</>;
  if (text.type === "bold") return <b><Rich text={text.text} /></b>;
  if (text.type === "italic") return <i><Rich text={text.text} /></i>;
  return <span className="text-accent underline"><Rich text={text.text} /></span>;
}

function Block({ block }: { block: RichBlock }) {
  switch (block.type) {
    case "heading":
      return block.size === 1 ? (
        <h3 className="text-xl font-bold"><Rich text={block.text} /></h3>
      ) : (
        <h4 className="text-lg font-bold"><Rich text={block.text} /></h4>
      );
    case "paragraph":
      return <p className="break-words"><Rich text={block.text} /></p>;
    case "footer":
      return <p className="text-sm text-ink-soft"><Rich text={block.text} /></p>;
    case "divider":
      return <hr className="border-line" />;
    case "list":
      return (
        <ul className="list-disc pl-5">
          {block.items.map((item, i) => (
            <li key={i}>{item.blocks.map((b, k) => <Block key={k} block={b} />)}</li>
          ))}
        </ul>
      );
    case "photo":
      return <img src={block.photo.media} alt="" loading="lazy" className="max-h-96 w-auto self-center rounded-control border border-line" />;
    case "video":
      return (
        <video src={block.video.media} className="max-h-96 self-center rounded-control border border-line" muted loop playsInline controls preload="metadata" />
      );
    case "slideshow":
      return (
        <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1" data-testid="digest-preview-slideshow">
          {block.blocks.map((b, i) => (
            <div key={i} className="shrink-0 [&>*]:h-72 [&>*]:max-h-none">
              <Block block={b} />
            </div>
          ))}
        </div>
      );
  }
}

/** Примерный вид статьи, как в Telegram: блоки по порядку и кнопка-ссылка под статьёй. */
function DigestPreview({ blocks }: { blocks: RichBlock[] }) {
  return (
    <div className="flex flex-col gap-1" data-testid="digest-preview">
      <div className="flex flex-col gap-3 overflow-hidden rounded-card border border-line bg-page p-3">
        {blocks.map((b, i) => (
          <Block key={i} block={b} />
        ))}
      </div>
      <div className="rounded-control bg-accent-soft p-2 text-center text-sm font-semibold text-accent">Открыть Milav ↗</div>
    </div>
  );
}
