// «Моё фото из Telegram» по умолчанию включено (16.12.2026, решение владельца): миграция 0023 включает его всем нынешним
// ученикам; новых включает вход (db.ts), это проверяют тесты play.test.ts.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("миграция 0023: фото у всех по умолчанию", () => {
  it("включает «Моё фото» всем, фамилию не трогает, снимки таблицы сбрасывает", () => {
    const dir = new URL("../../../migrations/", import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    const db = new DatabaseSync(":memory:");
    for (const f of files.filter((f) => f < "0023")) db.exec(readFileSync(new URL(f, dir), "utf8"));
    db.exec("INSERT INTO users (id, first_name, show_photo, lb_profile) VALUES (1, 'А', 0, 0), (2, 'Б', 1, 1)");
    db.exec("INSERT INTO board_snapshots (board, week_idx, built_at, data) VALUES ('all', 0, 1, '[]')");
    for (const f of files.filter((f) => f.startsWith("0023"))) db.exec(readFileSync(new URL(f, dir), "utf8"));
    expect(db.prepare("SELECT id, show_photo, lb_profile FROM users ORDER BY id").all()).toEqual([
      { id: 1, show_photo: 1, lb_profile: 0 },
      { id: 2, show_photo: 1, lb_profile: 1 },
    ]);
    expect((db.prepare("SELECT COUNT(*) AS n FROM board_snapshots").get() as { n: number }).n).toBe(0);
  });
});
