// Собирает apps/web/src/icons3d.generated.css из файлов apps/web/public/icons3d/<схема>/<имя>.webp.
// Объёмные значки (статусы, шестерёнка, награды) выбираются по цветовой схеме через CSS: `:root[data-palette="…"]`
// задаёт переменные `--i3d-<имя>`, а класс `.icon3d[data-icon="<имя>"]` берёт нужную. Схема «Хром 3D» использует набор «Хром».
// Запуск: `npm run icons3d:css` (после добавления или замены картинок). Подробно docs/IMAGES.md, «Объёмные значки».
import { readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "apps/web/public/icons3d");
/** Какой набор картинок берёт цветовая схема. */
const SETS = { classic: "classic", chrome: "chrome", chrome3d: "chrome", frost: "frost", stickers: "stickers", zefir: "zefir" };
const names = readdirSync(join(pub, "classic")).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)).sort();

let css = "/* Файл собирает tools/icons3d-css.mjs (npm run icons3d:css), руками не править. */\n";
css += ".icon3d { display: block; flex: none; background-repeat: no-repeat; background-position: center; background-size: contain; }\n";
for (const n of names) css += `.icon3d[data-icon="${n}"] { background-image: var(--i3d-${n}); }\n`;
const vars = (set) => names.map((n) => `--i3d-${n}: url("/icons3d/${set}/${n}.webp");`).join(" ");
css += `:root { ${vars("classic")} }\n`;
for (const [palette, set] of Object.entries(SETS)) css += `:root[data-palette="${palette}"] { ${vars(set)} }\n`;
// Набор «Стикеры» всегда: заставка при запуске (своя палитра, не зависит от выбранной схемы).
for (const n of names) css += `.icon3d[data-set="stickers"][data-icon="${n}"] { background-image: url("/icons3d/stickers/${n}.webp"); }\n`;
writeFileSync(join(root, "apps/web/src/icons3d.generated.css"), css);
console.log(`icons3d.generated.css: ${names.length} значков, ${Object.keys(SETS).length} схем`);
