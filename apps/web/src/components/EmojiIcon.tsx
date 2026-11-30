import { useState } from "react";
import { emojiIconPath } from "../lib/emojiIcon";

/**
 * Эмодзи картинкой Fluent Emoji 3D (`lib/emojiIcon.ts`). Размер задаёт `className` (например `size-7`).
 * Если файл не загрузился, показывается обычное эмодзи телефона того же размера.
 * Класс `inline-block` не ставить: из-за токена `--spacing-block` Tailwind делает из него ширину 1rem.
 * Картинка по умолчанию блочная; внутри строки текста передайте `inline`.
 */
export function EmojiIcon({ emoji, className }: { emoji: string; className: string }) {
  const [broken, setBroken] = useState(false);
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
