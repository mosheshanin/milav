// Картинки эмодзи главной (apps/web/public/emoji, Fluent Emoji 3D). Лежит здесь, как и theme-tokens.test.ts:
// тесты сервера не проходят проверку типов приложения, поэтому могут читать файлы с диска.
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { emojiFileName, emojiIconPath } from "../../web/src/lib/emojiIcon";
import { homeEmojiList } from "../../web/src/lib/homeEmoji";

const files = new Set(readdirSync(new URL("../../web/public/emoji/", import.meta.url)));

describe("эмодзи главной картинками", () => {
  it("имя файла: коды символов без fe0f", () => {
    expect(emojiFileName("🐾")).toBe("1f43e.webp");
    expect(emojiFileName("🍽️")).toBe("1f37d.webp");
    expect(emojiFileName("👨‍👩‍👧")).toBe("1f468-200d-1f469-200d-1f467.webp");
    expect(emojiIconPath("☀️")).toBe("/emoji/2600.webp");
  });

  it("у каждого эмодзи главной есть картинка", () => {
    const missing = homeEmojiList().filter((e) => !files.has(emojiFileName(e)));
    expect(missing, "запустите npm run emoji:icons (docs/IMAGES.md, «Иконки главной»)").toEqual([]);
  });

  it("лишних картинок нет", () => {
    const used = new Set(homeEmojiList().map(emojiFileName));
    expect([...files].filter((f) => !used.has(f)), "запустите npm run emoji:icons: он удалит лишние").toEqual([]);
  });
});
