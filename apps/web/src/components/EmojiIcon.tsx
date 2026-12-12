import { useState } from "react";
import { emojiIconPath } from "../lib/emojiIcon";
import { iconForEmoji } from "../lib/icons3d";
import { Icon3D } from "./Icon3D";

/**
 * Эмодзи главной: свой объёмный значок под цветовую схему (12.12.2026, `lib/icons3d.ts`), а если его нет, Fluent Emoji 3D (`lib/emojiIcon.ts`). Размер задаёт `className` (например `size-7`).
 * Если файл не загрузился, показывается обычное эмодзи телефона того же размера.
 * Класс `inline-block` не ставить: из-за токена `--spacing-block` Tailwind делает из него ширину 1rem.
 * Картинка по умолчанию блочная; внутри строки текста передайте `inline`.
 */
export function EmojiIcon({ emoji, className }: { emoji: string; className: string }) {
  const [broken, setBroken] = useState(false);
  const own = iconForEmoji(emoji);
  if (own) return <Icon3D name={own} className={className} lazy testId="emoji-icon" />;
  if (broken) {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center text-xl leading-none ${className}`} aria-hidden>
        {emoji}
      </span>
    );
  }
  return (
    <img
      src={emojiIconPath(emoji)}
      alt=""
      aria-hidden
      draggable={false}
      className={`shrink-0 object-contain ${className}`}
      data-testid="emoji-icon"
      onError={() => setBroken(true)}
    />
  );
}
