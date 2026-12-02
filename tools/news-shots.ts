// Снимки и видео новинок «Что нового» (docs/NEWS.md, этап 2). Запуск: npm run news:shots [-- <id новинки> ...] [-- --all]
//   Без id: снимает новинки, у которых ещё нет файлов. С id: переснимает эти. --all: переснимает все.
//   Нужен запущенный локальный Worker со свежей сборкой (npm run build, миграции, npx wrangler dev --env local),
//   для видео ffmpeg. Сценарий каждой новинки: tools/news-shots/scenarios.ts.
//   Файлы: apps/web/public/news/<id>/NN-<имя>.png|mp4 (выходят с обычной выкладкой, https://milav.app/news/...),
//   список: packages/shared/src/newsMedia.json (по нему панель показывает снимки, а дайджест собирает статью).
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { NEWS, type NewsMediaIndex } from "@milav/shared";
import { BASE, Kit, resetDemo } from "./news-shots/kit";
import { SCENARIOS } from "./news-shots/scenarios";

const ROOT = new URL("../", import.meta.url).pathname;
const MEDIA_FILE = join(ROOT, "packages/shared/src/newsMedia.json");
const PUBLIC_NEWS = join(ROOT, "apps/web/public/news");

const { values, positionals } = parseArgs({ allowPositionals: true, options: { all: { type: "boolean", default: false } } });
const media = JSON.parse(readFileSync(MEDIA_FILE, "utf8")) as NewsMediaIndex;

const unknown = positionals.filter((id) => !NEWS.some((n) => n.id === id));
if (unknown.length) {
  console.error(`Нет таких новинок: ${unknown.join(", ")}`);
  process.exit(1);
}
const targets = values.all ? NEWS.map((n) => n.id) : positionals.length ? positionals : NEWS.filter((n) => !media[n.id]?.length).map((n) => n.id);
if (targets.length === 0) {
  console.log("Все новинки уже сняты. Переснять: npm run news:shots -- <id> или -- --all");
  process.exit(0);
}

try {
  const res = await fetch(`${BASE}/api/health`);
  if (!res.ok) throw new Error(String(res.status));
} catch {
  console.error(`Локальный Worker не отвечает (${BASE}/api/health). Запустите: npm run build && npx wrangler dev --env local`);
  process.exit(1);
}

mkdirSync(PUBLIC_NEWS, { recursive: true });
const failed: string[] = [];
for (const id of targets) {
  const scenario = SCENARIOS[id];
  if (!scenario) {
    console.error(`✗ ${id}: нет сценария в tools/news-shots/scenarios.ts`);
    failed.push(id);
    continue;
  }
  // Снимаем во временную папку: при ошибке прежние файлы новинки остаются как были.
  const tmp = join(PUBLIC_NEWS, `.tmp-${id}`);
  const kit = new Kit(id, tmp);
  const started = Date.now();
  try {
    resetDemo();
    await kit.start();
    await scenario(kit);
    if (kit.files.length === 0) throw new Error("сценарий ничего не снял");
    rmSync(join(PUBLIC_NEWS, id), { recursive: true, force: true });
    renameSync(tmp, join(PUBLIC_NEWS, id));
    media[id] = kit.files;
    const mb = (kit.files.reduce((s, f) => s + f.bytes, 0) / 1024 / 1024).toFixed(1);
    console.log(`✓ ${id}: ${kit.files.map((f) => f.file.split("/").pop()).join(", ")} (${mb} МБ, ${((Date.now() - started) / 1000).toFixed(0)} с)`);
  } catch (e) {
    console.error(`✗ ${id}: ${(e as Error).message}`);
    failed.push(id);
    await kit.page?.screenshot({ path: `/tmp/news-shots-${id}-fail.png` }).catch(() => {});
  } finally {
    await kit.close().catch(() => {});
    rmSync(tmp, { recursive: true, force: true });
  }
}
resetDemo();

// Новинки по порядку каталога; папки без новинки (переименованный id) удаляются.
const ordered: NewsMediaIndex = {};
for (const n of NEWS) if (media[n.id]?.length) ordered[n.id] = media[n.id]!;
writeFileSync(MEDIA_FILE, JSON.stringify(ordered, null, 2) + "\n");
for (const dir of readdirSync(PUBLIC_NEWS, { withFileTypes: true })) {
  if (dir.isDirectory() && !dir.name.startsWith(".") && !ordered[dir.name]) rmSync(join(PUBLIC_NEWS, dir.name), { recursive: true, force: true });
}

if (failed.length) {
  console.error(`\nНе сняты: ${failed.join(", ")} (кадр ошибки: /tmp/news-shots-<id>-fail.png)`);
  process.exit(1);
}
console.log(`\nГотово: ${targets.length}. Список файлов: packages/shared/src/newsMedia.json`);
