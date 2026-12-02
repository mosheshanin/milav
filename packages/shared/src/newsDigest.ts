// Дайджест «Что нового» (docs/NEWS.md, этап 3): статья Telegram (sendRichMessage, Bot API 10.1–10.3) из новинок,
// о которых ещё не рассказали в канале. Одна сборка на сервер (отправка) и панель (предпросмотр, счётчики).
//
// Статья собирается из блоков (InputRichMessage.blocks), а не из html/markdown: блоки не нужно экранировать, и сломать
// статью текстом новинки нельзя. Медиа только по ссылке https (файлы снимков на milav.app, этап 2).
// Вычислений над NEWS на верхнем уровне модуля здесь нет: каталог не должен попасть в файл учеников (check-bundle).
import { CHANNEL_BUTTON_DEFAULT } from "./channelPost";
import type { AdminNewsItem, NewsItem, NewsMediaFile, NewsStatus } from "./news";

/** Текст внутри блока: строка, жирный, курсив или ссылка, или список таких кусков (RichText Bot API). */
export type RichText =
  | string
  | RichText[]
  | { type: "bold"; text: RichText }
  | { type: "italic"; text: RichText }
  | { type: "url"; text: RichText; url: string };

/** Фото и видео по ссылке (InputMediaPhoto, InputMediaVideo). */
export interface RichMediaPhoto {
  type: "photo";
  media: string;
}
export interface RichMediaVideo {
  type: "video";
  media: string;
  width: number;
  height: number;
  supports_streaming: true;
}

/** Блоки статьи, которыми пользуется дайджест (часть InputRichBlock). */
export type RichBlock =
  | { type: "heading"; text: RichText; size: 1 | 2 | 3 | 4 | 5 | 6 }
  | { type: "paragraph"; text: RichText }
  | { type: "divider" }
  | { type: "list"; items: { blocks: RichBlock[] }[] }
  | { type: "footer"; text: RichText }
  | { type: "photo"; photo: RichMediaPhoto }
  | { type: "video"; video: RichMediaVideo }
  | { type: "slideshow"; blocks: RichBlock[] };

/** Пределы статьи Telegram: 32 768 знаков текста, 500 блоков с вложенными, 50 медиа. */
export const DIGEST_LENGTH_MAX = 32_768;
export const DIGEST_BLOCKS_MAX = 500;
export const DIGEST_MEDIA_MAX = 50;

/** Заголовок статьи и подпись внизу. */
export const DIGEST_TITLE = "Что нового в Milav";
export const DIGEST_FOOTER = "Milav — иврит для русскоязычных прямо в Telegram.";

/** Новинка с её снимками (AdminNewsItem подходит). */
export type DigestSource = NewsItem & { media: NewsMediaFile[] };

export interface NewsDigest {
  blocks: RichBlock[];
  /** Сколько знаков текста (как считает Telegram: без разметки), блоков (с вложенными) и медиа. */
  length: number;
  blockCount: number;
  media: number;
  /** Сколько снимков не вошло из-за предела 50 медиа (у каждой новинки остаётся хотя бы первый). */
  mediaDropped: number;
}

/** В дайджест канала идут новинки, о которых в канале не рассказали и которые не отмечены «Не рассказываем». */
export const newsForChannel = (status: NewsStatus): boolean => !status.skipped && status.channelAt === null;

const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

/** `2026-12-01` → «1 декабря». */
export function digestDay(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]}`;
}

function newsCount(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  const word = mod10 === 1 && mod100 !== 11 ? "новинка" : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? "новинки" : "новинок";
  return `${n} ${word}`;
}

/** Вступление: «С 24 ноября по 1 декабря в Milav появилось 12 новинок.» */
export function digestIntro(items: readonly Pick<NewsItem, "date">[]): string {
  if (items.length === 0) return "";
  const dates = items.map((i) => i.date).sort();
  const first = dates[0]!;
  const last = dates[dates.length - 1]!;
  const when = first === last ? digestDay(first) : `С ${digestDay(first)} по ${digestDay(last)}`;
  const verb = items.length % 10 === 1 && items.length % 100 !== 11 ? "появилась" : "появилось";
  return `${when.charAt(0).toUpperCase()}${when.slice(1)} в Milav ${verb} ${newsCount(items.length)}. Рассказываем, что изменилось и где это найти.`;
}

/** Метка ссылки кнопки статьи (учёт рассылок, «Откуда пришли»): `news-ГГГГММДД` по израильскому времени. */
export function digestLabel(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  return `news-${parts.replace(/-/g, "")}`;
}

/** Кнопка под статьёй: ссылка открывает приложение (в канале кнопка `web_app` не разрешена). */
export function digestButton(date: Date): { text: string; url: string } {
  return { text: CHANNEL_BUTTON_DEFAULT.text, url: `${CHANNEL_BUTTON_DEFAULT.url}=${digestLabel(date)}` };
}

function mediaBlock(file: NewsMediaFile, origin: string): RichBlock {
  const url = `${origin}/${file.file}`;
  return file.kind === "video"
    ? { type: "video", video: { type: "video", media: url, width: file.width, height: file.height, supports_streaming: true } }
    : { type: "photo", photo: { type: "photo", media: url } };
}

/** Знаки текста в RichText. */
function textLength(text: RichText): number {
  if (typeof text === "string") return text.length;
  if (Array.isArray(text)) return text.reduce((sum, t) => sum + textLength(t), 0);
  return textLength(text.text);
}

function countBlocks(blocks: readonly RichBlock[]): { blocks: number; length: number; media: number } {
  let total = { blocks: 0, length: 0, media: 0 };
  for (const b of blocks) {
    total.blocks += 1;
    if ("text" in b) total.length += textLength(b.text);
    if (b.type === "photo" || b.type === "video") total.media += 1;
    if (b.type === "slideshow") {
      const inner = countBlocks(b.blocks);
      total = { blocks: total.blocks + inner.blocks, length: total.length + inner.length, media: total.media + inner.media };
    }
    if (b.type === "list") {
      for (const item of b.items) {
        const inner = countBlocks(item.blocks);
        total = { blocks: total.blocks + 1 + inner.blocks, length: total.length + inner.length, media: total.media + inner.media };
      }
    }
  }
  return total;
}

/**
 * Сколько снимков взять у каждой новинки, чтобы всего было не больше `max`: сначала по первому у каждой (это обложка),
 * потом остальные по порядку новинок.
 */
function mediaPlan(items: readonly DigestSource[], max: number): number[] {
  const take: number[] = items.map((i) => (i.media.length > 0 ? 1 : 0));
  let left = max - take.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length && left > 0; i++) {
    const extra = Math.min(items[i]!.media.length - take[i]!, left);
    take[i]! += extra;
    left -= extra;
  }
  return take;
}

/**
 * Статья из новинок (порядок как передали: старые сверху). `origin` — адрес сайта со снимками без слеша на конце
 * (`https://milav.app`). Вид: заголовок, вступление с датами, оглавление, затем у каждой новинки заголовок, снимок
 * (или слайд-шоу из нескольких), текст и «Где найти»; внизу подпись. Кнопка «Открыть Milav» уходит под статьёй (`digestButton`).
 */
export function buildNewsDigest(items: readonly DigestSource[], origin: string): NewsDigest {
  const take = mediaPlan(items, DIGEST_MEDIA_MAX);
  const blocks: RichBlock[] = [
    { type: "heading", size: 1, text: DIGEST_TITLE },
    { type: "paragraph", text: digestIntro(items) },
  ];
  if (items.length > 1) blocks.push({ type: "list", items: items.map((i) => ({ blocks: [{ type: "paragraph", text: i.title }] })) });
  items.forEach((item, index) => {
    blocks.push({ type: "divider" }, { type: "heading", size: 2, text: item.title });
    const media = item.media.slice(0, take[index]).map((f) => mediaBlock(f, origin));
    if (media.length === 1) blocks.push(media[0]!);
    else if (media.length > 1) blocks.push({ type: "slideshow", blocks: media });
    blocks.push({ type: "paragraph", text: item.text });
    if (item.where) blocks.push({ type: "paragraph", text: [{ type: "bold", text: "Где найти: " }, item.where] });
  });
  blocks.push({ type: "divider" }, { type: "footer", text: DIGEST_FOOTER });
  const counted = countBlocks(blocks);
  const allMedia = items.reduce((sum, i) => sum + i.media.length, 0);
  return { blocks, length: counted.length, blockCount: counted.blocks, media: counted.media, mediaDropped: allMedia - counted.media };
}

/** Влезает ли статья в пределы Telegram. */
export function digestFits(d: NewsDigest): boolean {
  return d.length <= DIGEST_LENGTH_MAX && d.blockCount <= DIGEST_BLOCKS_MAX && d.media <= DIGEST_MEDIA_MAX;
}

/**
 * Запасной текст для «Пост в канал» (разметка поста: **жирный**), если Telegram не примет статью: заголовок, вступление,
 * новинки с «Где найти». Без снимков: их можно добавить картинками в форме поста.
 */
export function digestPostText(items: readonly Pick<NewsItem, "date" | "title" | "text" | "where">[]): string {
  const parts = [`**${DIGEST_TITLE}**`, digestIntro(items)];
  for (const i of items) parts.push(`**${i.title}**\n${i.text}${i.where ? `\nГде найти: ${i.where}` : ""}`);
  return parts.join("\n\n");
}

// ---- Запрос панели и ответ сервера ----

export type DigestTarget = "me" | "channel";

export interface NewsDigestRequest {
  target: DigestTarget;
  /** Новинки статьи (порядок не важен: сервер ставит их по каталогу, старые сверху). */
  ids: string[];
  /** Канал (`@имя` или `-100…`), по умолчанию @milavnews. */
  channel?: string;
  silent?: boolean;
}

/** Проверка тела запроса: цель, 1–200 разных id строками, канал строкой, «без звука» логическое. */
export function parseDigestRequest(value: unknown): NewsDigestRequest | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (raw.target !== "me" && raw.target !== "channel") return null;
  if (!Array.isArray(raw.ids) || raw.ids.length === 0 || raw.ids.length > 200) return null;
  if (!raw.ids.every((id) => typeof id === "string")) return null;
  const ids = raw.ids as string[];
  if (new Set(ids).size !== ids.length) return null;
  if (raw.channel !== undefined && typeof raw.channel !== "string") return null;
  if (raw.silent !== undefined && typeof raw.silent !== "boolean") return null;
  return {
    target: raw.target,
    ids,
    ...(typeof raw.channel === "string" ? { channel: raw.channel } : {}),
    ...(raw.silent ? { silent: true } : {}),
  };
}

export interface AdminNewsDigestResponse {
  ok: true;
  target: DigestTarget;
  messageId: number;
  /** Ссылка на статью в канале (для «Прислать мне» null). */
  link: string | null;
  /** Новинки статьи с новыми отметками (после публикации в канал отмечены «в канале»). */
  items: AdminNewsItem[];
}
