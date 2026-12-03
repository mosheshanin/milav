// Минимальная замена D1 на настоящем SQLite (node:sqlite) для тестов: SQL выполняется как в D1,
// схема берётся из боевой миграции.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";

type Params = (string | number | null)[];

/**
 * Предел настоящего D1: не больше 100 параметров на запрос (https://developers.cloudflare.com/d1/platform/limits/,
 * сверено 03.12.2026). SQLite в тестах принимает тысячи, поэтому без этой проверки запрос со списком учеников
 * проходил бы тесты и падал бы только в проде.
 */
export const D1_MAX_BOUND_PARAMS = 100;

class Statement {
  constructor(
    private readonly db: DatabaseSync,
    readonly sql: string,
    private readonly params: Params = [],
  ) {}

  bind(...params: unknown[]): Statement {
    if (params.length > D1_MAX_BOUND_PARAMS) {
      throw new Error(`D1: too many SQL variables (${params.length} > ${D1_MAX_BOUND_PARAMS}): ${this.sql.slice(0, 80)}`);
    }
    return new Statement(this.db, this.sql, params.map((p) => (p === undefined ? null : p)) as Params);
  }

  private isSelect(): boolean {
    return this.sql.trimStart().toUpperCase().startsWith("SELECT");
  }

  /** Синхронное выполнение, нужно для batch. */
  execute() {
    const stmt = this.db.prepare(this.sql);
    if (this.isSelect()) {
      const rows = stmt.all(...this.params) as unknown[];
      return { success: true, results: rows, meta: { changes: 0 } };
    }
    const info = stmt.run(...this.params);
    return {
      success: true,
      results: [] as unknown[],
      meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
    };
  }

  async first<T>(): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...this.params);
    return (row as T | undefined) ?? null;
  }

  async all<T>() {
    const rows = this.db.prepare(this.sql).all(...this.params) as T[];
    return { success: true, results: rows, meta: { changes: 0 } };
  }

  async run() {
    return this.execute();
  }
}

export function createTestDb(): D1Database {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  // Все боевые миграции по порядку, как их применяет wrangler.
  const migrationsDir = new URL("../../../../migrations/", import.meta.url);
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    sqlite.exec(readFileSync(new URL(file, migrationsDir), "utf8"));
  }

  const d1 = {
    prepare: (sql: string) => new Statement(sqlite, sql),
    batch: async (statements: Statement[]) => {
      sqlite.exec("BEGIN");
      try {
        const results = statements.map((s) => s.execute());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return d1 as unknown as D1Database;
}
