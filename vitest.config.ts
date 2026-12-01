import { readdirSync, readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

const INCLUDE = ["packages/**/*.test.ts", "apps/**/*.test.ts", "content/**/*.test.ts"];

/**
 * Скорость тестов (01.12.2026): по умолчанию vitest заново загружает модули для каждого файла тестов, и каждый файл
 * заново собирает реестр всех уроков (11 из 48 секунд уходили только на это). Поэтому большинство файлов идёт без изоляции
 * (`isolate: false`, общий поток): около 21 с вместо 48 на 2 ядрах, как у сборщика Cloudflare.
 *
 * Без изоляции подмена модуля или глобального объекта в одном файле может протечь в соседние. Поэтому отдельно, с
 * изоляцией, как раньше, идут файлы, где есть: подмена модуля (`vi.mock`, `vi.doMock`); прямое присваивание
 * `globalThis.x =` или `process.env.X =`; `vi.stubGlobal`, `vi.stubEnv` или `vi.useFakeTimers` без парного
 * `vi.unstubAllGlobals`, `vi.unstubAllEnvs` или `vi.useRealTimers` (их вызывают в `afterEach`). Файлы находятся здесь
 * автоматически: новый тест с подменой ничего настраивать не должен, он сам попадёт в изолированную группу.
 */
const ALWAYS_ISOLATE = /\bvi\.(mock|doMock)\(|\bglobalThis\.\w+\s*=[^=]|\bprocess\.env\.\w+\s*=[^=]|\bdelete\s+(globalThis|process\.env)\./;
const PAIRS: [RegExp, RegExp][] = [
  [/\bvi\.stubGlobal\(/, /\bvi\.unstubAllGlobals\(/],
  [/\bvi\.stubEnv\(/, /\bvi\.unstubAllEnvs\(/],
  [/\bvi\.useFakeTimers\(/, /\bvi\.useRealTimers\(/],
];
export const needsIsolation = (src: string) => ALWAYS_ISOLATE.test(src) || PAIRS.some(([use, undo]) => use.test(src) && !undo.test(src));

function testFiles(): string[] {
  const out: string[] = [];
  for (const top of ["packages", "apps", "content"]) {
    for (const rel of readdirSync(top, { recursive: true }) as string[]) {
      const path = `${top}/${rel.replaceAll("\\", "/")}`;
      if (path.endsWith(".test.ts") && !path.includes("node_modules/")) out.push(path);
    }
  }
  return out;
}

export const ISOLATED = testFiles().filter((f) => needsIsolation(readFileSync(f, "utf8")));

export default defineConfig({
  test: {
    include: INCLUDE,
    environment: "node",
    // Сборщик Cloudflare заметно медленнее GitHub Actions и наших машин: стандартных 5 с тяжёлым тестам не хватает,
    // а упавший по времени тест останавливает выкладку (16.10.2026). Запас с головой, зависший тест всё равно упадёт.
    testTimeout: 30_000,
    // Строки журнала сервера (apps/api/src/telemetry.ts) в выводе тестов не печатаем: их проверяют сами тесты.
    onConsoleLog: (log) => (log.startsWith('{"evt":') ? false : undefined),
    // Общий поток без изоляции; файлы с подменами (ISOLATED) идут в отдельных процессах с изоляцией. `poolMatchGlobs`
    // в vitest 3 помечен устаревшим (предупреждение в выводе), но работает; замена через `projects` проверена 01.12 и
    // изоляцию не выключила (48 с). При переходе на vitest 4 переделать на `projects` и сверить время.
    pool: "threads",
    poolOptions: { threads: { isolate: false }, forks: { isolate: true } },
    poolMatchGlobs: ISOLATED.map((f) => [`**/${f}`, "forks"]),
  },
});
