// Картинки эмодзи главной (Fluent Emoji 3D, Microsoft, лицензия MIT). Запуск: npm run emoji:icons [-- --dry-run]
//   Нужны пакеты (в package.json их нет, ставятся на один раз):
//   npm install --no-save sharp @lobehub/fluent-emoji-3d
//   Скрипт берёт все эмодзи из apps/web/src/lib/homeEmoji.ts, кладёт их картинки в apps/web/public/emoji/
//   (`<коды без fe0f>.webp`, 128 px) и удаляет картинки, которыми главная больше не пользуется.
//   Подробно: docs/IMAGES.md, «Иконки главной».
// Код возврата 1, если какого-то эмодзи нет в наборе.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { homeEmojiList } from "../apps/web/src/lib/homeEmoji";
import { emojiFileName } from "../apps/web/src/lib/emojiIcon";

const ICON_SIDE = 128;
const { values } = parseArgs({ options: { "dry-run": { type: "boolean", default: false } } });
const dry = values["dry-run"];
const outDir = new URL("../apps/web/public/emoji/", import.meta.url);

const require = createRequire(import.meta.url);
let assets: string;
try {
  assets = join(dirname(require.resolve("@lobehub/fluent-emoji-3d/package.json")), "assets");
} catch {
  console.error("Нет пакета набора: npm install --no-save sharp @lobehub/fluent-emoji-3d");
  process.exit(1);
}
type Sharp = (input: Buffer) => {
  resize: (o: { width: number; height: number; fit: "inside"; withoutEnlargement: true }) => ReturnType<Sharp>;
  webp: (o: { quality: number }) => ReturnType<Sharp>;
  toBuffer: () => Promise<Buffer>;
};
const sharp = ((await import("sharp")) as unknown as { default: Sharp }).default;

// В наборе файлы названы кодами с fe0f или без, сводим к нашему имени.
const byName = new Map<string, string>();
for (const f of readdirSync(assets)) {
  if (!f.endsWith(".webp")) continue;
  const name = `${f.slice(0, -5).split("-").filter((c) => c !== "fe0f").join("-")}.webp`;
  byName.set(name, join(assets, f));
}

const wanted = new Map(homeEmojiList().map((e) => [emojiFileName(e), e]));
const missing: string[] = [];
if (!dry) mkdirSync(outDir, { recursive: true });
const present = new Set(existsSync(outDir) ? readdirSync(outDir) : []);
let added = 0;
for (const [name, emoji] of wanted) {
  const src = byName.get(name);
  if (!src) {
    missing.push(`${emoji} (${name})`);
    continue;
  }
  if (present.has(name)) continue;
  added++;
  console.log(`${dry ? "[dry] " : ""}${emoji} → /emoji/${name}`);
  if (dry) continue;
  const out = await sharp(readFileSync(src))
    .resize({ width: ICON_SIDE, height: ICON_SIDE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 90 })
    .toBuffer();
  writeFileSync(new URL(name, outDir), out);
}
let removed = 0;
for (const f of present) {
  if (wanted.has(f)) continue;
  removed++;
  console.log(`${dry ? "[dry] " : ""}удалить /emoji/${f}: на главной больше не используется`);
  if (!dry) rmSync(new URL(f, outDir));
}
console.log(`Готово: эмодзи на главной ${wanted.size}, добавлено ${added}, удалено ${removed}.`);
if (missing.length) {
  console.error(`Нет в наборе Fluent Emoji 3D, выберите другое эмодзи в homeEmoji.ts: ${missing.join(", ")}`);
  process.exit(1);
}
