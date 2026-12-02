// Снимки и видео новинок «Что нового» (docs/NEWS.md, этап 2): у каждой новинки есть сценарий съёмки и снятые файлы,
// файлы на месте и проходят по пределам Telegram. Новая новинка без снимков краснеет здесь: сценарий в
// tools/news-shots/scenarios.ts, затем npm run news:shots -- <id> при запущенном локальном Worker.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NEWS, NEWS_PHOTO_MAX_BYTES, NEWS_VIDEO_MAX_BYTES, type NewsMediaIndex } from "@milav/shared";
import { SCENARIOS } from "../../../tools/news-shots/scenarios";
import mediaIndex from "../../../packages/shared/src/newsMedia.json";

const media = mediaIndex as NewsMediaIndex;
const publicDir = new URL("../../web/public/", import.meta.url);
const newsDir = new URL("news/", publicDir);

function pngSize(path: URL): { width: number; height: number } {
  const buf = readFileSync(path);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe("снимки новинок", () => {
  it("у каждой новинки есть сценарий съёмки, лишних сценариев нет", () => {
    expect(Object.keys(SCENARIOS).sort()).toEqual(NEWS.map((n) => n.id).sort());
  });

  it("каждая новинка снята, и есть хотя бы один скриншот (обложка статьи)", () => {
    for (const n of NEWS) {
      const files = media[n.id] ?? [];
      expect(files.length, `${n.id}: нет снимков, запустите npm run news:shots -- ${n.id}`).toBeGreaterThan(0);
      expect(files.some((f) => f.kind === "photo"), `${n.id}: нет скриншота`).toBe(true);
    }
    expect(Object.keys(media).sort()).toEqual(NEWS.map((n) => n.id).filter((id) => media[id]).sort());
  });

  it("файлы на месте, размер и вид совпадают со списком, пределы Telegram соблюдены", () => {
    for (const [id, files] of Object.entries(media)) {
      for (const f of files) {
        expect(f.file.startsWith(`news/${id}/`), f.file).toBe(true);
        const path = new URL(f.file, publicDir);
        expect(existsSync(path), `${f.file}: файла нет`).toBe(true);
        expect(statSync(path).size, f.file).toBe(f.bytes);
        expect(f.kind, f.file).toBe(f.file.endsWith(".mp4") ? "video" : "photo");
        if (f.kind === "photo") {
          expect(f.file.endsWith(".png"), f.file).toBe(true);
          expect(pngSize(path), f.file).toEqual({ width: f.width, height: f.height });
          expect(f.bytes, f.file).toBeLessThanOrEqual(NEWS_PHOTO_MAX_BYTES);
        } else {
          expect(f.bytes, f.file).toBeLessThanOrEqual(NEWS_VIDEO_MAX_BYTES);
        }
        expect(f.width).toBeGreaterThan(0);
        expect(f.height).toBeGreaterThan(0);
      }
    }
  });

  it("в apps/web/public/news нет лишних папок и файлов", () => {
    if (!existsSync(newsDir)) return;
    const listed = new Set(Object.values(media).flatMap((files) => files.map((f) => f.file)));
    for (const dir of readdirSync(newsDir)) {
      expect(media[dir], `лишняя папка news/${dir}`).toBeDefined();
      for (const file of readdirSync(new URL(`${dir}/`, newsDir))) expect(listed.has(`news/${dir}/${file}`), `лишний файл news/${dir}/${file}`).toBe(true);
    }
  });
});
