// Эмодзи главной показываются объёмными картинками Fluent Emoji 3D (Microsoft, лицензия MIT; 30.11.2026),
// а не шрифтом телефона: так они одинаковы на iPhone и Android. Файлы лежат в apps/web/public/emoji/,
// имя файла это коды символа без U+FE0F (`🍽️` → `1f37d.webp`). Новые эмодзи кладёт `npm run emoji:icons`
// (docs/IMAGES.md, «Иконки главной»); тест `emojiIcon.test.ts` краснеет, если файла нет.

/** Имя файла картинки эмодзи без папки: коды символов через дефис, без вариативного селектора U+FE0F. */
export function emojiFileName(emoji: string): string {
  const codes = [...emoji].map((ch) => ch.codePointAt(0)!).filter((cp) => cp !== 0xfe0f);
  return `${codes.map((cp) => cp.toString(16)).join("-")}.webp`;
}

/** Путь от корня сайта. */
export function emojiIconPath(emoji: string): string {
  return `/emoji/${emojiFileName(emoji)}`;
}
