import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// Тесты идут на обычном SQLite, а D1 отвергает шаблоны LIKE и GLOB длиннее 50 байт: миграция падает только при выкладке.
it("в миграциях нет шаблонов LIKE длиннее 50 байт (предел D1)", () => {
  const dir = join(process.cwd(), "migrations");
  for (const file of readdirSync(dir)) {
    const sql = readFileSync(join(dir, file), "utf8").replace(/--.*$/gm, "");
    for (const [, pattern] of sql.matchAll(/\b(?:LIKE|GLOB)\s+'([^']*)'/gi)) {
      expect(Buffer.byteLength(pattern!), `${file}: ${pattern}`).toBeLessThanOrEqual(50);
    }
  }
});
