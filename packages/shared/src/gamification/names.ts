// Имя в таблице лидеров: очищается при выводе (docs/GAMIFICATION.md, 8.1).
import { DISPLAY_NAME_FALLBACK, DISPLAY_NAME_MAX, FULL_NAME_MAX } from "./constants";

/**
 * Управляющие знаки, невидимые и двунаправленные знаки (ими прячут текст и ломают вёрстку).
 * Диапазоны заданы числами, а не символами в тексте файла: так их видно в обзоре кода.
 */
const INVISIBLE_RANGES: [number, number][] = [
  [0x0000, 0x001f],
  [0x007f, 0x009f],
  [0x00ad, 0x00ad],
  [0x200b, 0x200f],
  [0x2028, 0x202e],
  [0x2060, 0x206f],
  [0xfeff, 0xfeff],
  [0xfff9, 0xfffb],
];

function isInvisible(code: number): boolean {
  return INVISIBLE_RANGES.some(([from, to]) => code >= from && code <= to);
}

const LINK = /(?:https?:\/\/|www\.|t\.me\/|tg:\/\/)\S*/giu;

/** Имя для показа другим: без ссылок, `@`, невидимых знаков, не длиннее DISPLAY_NAME_MAX знаков. Пустое имя заменяется. */
export function cleanDisplayName(name: string | null | undefined): string {
  const visible = Array.from(name ?? "")
    .filter((ch) => !isInvisible(ch.codePointAt(0)!))
    .join("");
  const cleaned = visible.replace(LINK, "").replace(/@/g, "").replace(/\s+/gu, " ").trim();
  const clipped = Array.from(cleaned).slice(0, DISPLAY_NAME_MAX).join("").trim();
  return clipped || DISPLAY_NAME_FALLBACK;
}

/** Полное имя для тройки лидеров: имя и фамилия, очищенные так же, но до FULL_NAME_MAX знаков. */
export function cleanFullName(first: string | null | undefined, last: string | null | undefined): string {
  const joined = `${first ?? ""} ${last ?? ""}`;
  const visible = Array.from(joined)
    .filter((ch) => !isInvisible(ch.codePointAt(0)!))
    .join("");
  const cleaned = visible.replace(LINK, "").replace(/@/g, "").replace(/\s+/gu, " ").trim();
  const clipped = Array.from(cleaned).slice(0, FULL_NAME_MAX).join("").trim();
  return clipped || DISPLAY_NAME_FALLBACK;
}

/** Адрес картинки в приложении: аватар отдаёт наш сервер (`/api/avatar/...`), потому что t.me перенаправляет на CDN, а CSP его блокирует. */
export function avatarSrc(url: string): string {
  return url.replace("https://t.me/i/userpic/", "/api/avatar/");
}

/** Ссылка на аватар Telegram: только https://t.me/i/userpic/..., без параметров и запросов. Иначе null. */
export function cleanPhotoUrl(url: unknown): string | null {
  if (typeof url !== "string" || url.length > 200) return null;
  return /^https:\/\/t\.me\/i\/userpic\/\d{1,4}\/[A-Za-z0-9_-]{1,120}\.(?:jpg|jpeg|svg|png|webp)$/.test(url) ? url : null;
}
