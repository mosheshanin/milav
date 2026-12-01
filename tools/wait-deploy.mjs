// Ждёт, пока у коммита на GitHub закончатся «Типы, тесты, сборка» и выкладка Cloudflare (Workers Builds), и печатает
// итог одной строкой на проверку (01.12.2026). Нужен `gh` с доступом к репозиторию. Сайт milav.app из среды Claude
// недоступен, поэтому смотрим отметки у коммита (check runs): туда пишут и GitHub Actions, и Cloudflare.
//
// Запуск: node tools/wait-deploy.mjs [коммит, по умолчанию HEAD] [--e2e] [--timeout <минуты, по умолчанию 20>]
//   --e2e  ждать ещё «Сквозной тест (итог)» (в конце задачи, docs/DEPLOY.md, «Сквозной тест в CI»).
// Код выхода: 0 всё зелёное, 1 что-то упало, 2 не дождались.
//
// Если после последней выкладки менялись только документы (docs/, *.md), Cloudflare сборку не запускает (Build watch
// paths, docs/DEPLOY.md, «Настройка автодеплоя»), и выкладку тогда не ждём.
import { execFileSync } from "node:child_process";

const REPO = "mosheshanin/milav";
const CHECKS = "Типы, тесты, сборка";
const DEPLOY = "Workers Builds: milav";
const E2E = "Сквозной тест (итог)";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const positional = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--timeout");
const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
const sha = git("rev-parse", positional[0] ?? "HEAD");
const timeoutMs = Number(option("--timeout", "20")) * 60_000;

function checkRuns(commit) {
  const out = execFileSync("gh", ["api", `repos/${REPO}/commits/${commit}/check-runs?per_page=100`, "--jq", ".check_runs"], {
    encoding: "utf8",
  });
  return JSON.parse(out);
}

const onlyDocs = (files) => files.length > 0 && files.every((f) => f.startsWith("docs/") || f.endsWith(".md"));

/** Нужна ли выкладка: что изменилось после последнего коммита с успешной выкладкой (до 30 коммитов назад). */
function deployExpected() {
  let older = [];
  try {
    older = git("rev-list", "--max-count=30", `${sha}^`).split("\n").filter(Boolean);
  } catch {
    return true; // первый коммит или мелкая история: безопаснее ждать
  }
  for (const c of older) {
    const deployed = checkRuns(c).some((r) => r.name === DEPLOY && r.conclusion === "success");
    if (!deployed) continue;
    const files = git("diff", "--name-only", c, sha).split("\n").filter(Boolean);
    return !onlyDocs(files);
  }
  return true;
}

const wanted = [CHECKS, ...(flag("--e2e") ? [E2E] : [])];
const expectDeploy = deployExpected();
if (expectDeploy) wanted.push(DEPLOY);
else console.log("После последней выкладки менялись только документы: выкладку Cloudflare не ждём.");

const short = sha.slice(0, 7);
console.log(`Коммит ${short}: жду ${wanted.map((w) => `«${w}»`).join(", ")}`);
const started = Date.now();
let last = "";
for (;;) {
  const runs = checkRuns(sha);
  const byName = new Map(runs.map((r) => [r.name, r]));
  const state = wanted.map((w) => `${w}: ${byName.get(w)?.conclusion ?? byName.get(w)?.status ?? "ещё нет"}`).join(" | ");
  if (state !== last) {
    console.log(`${Math.round((Date.now() - started) / 1000)} с  ${state}`);
    last = state;
  }
  const failed = runs.filter((r) => r.conclusion && !["success", "skipped", "neutral", "cancelled"].includes(r.conclusion));
  if (failed.length) {
    for (const r of failed) console.log(`FAIL «${r.name}»: ${r.conclusion} ${r.html_url ?? ""}`);
    process.exit(1);
  }
  if (wanted.every((w) => ["success", "skipped", "neutral"].includes(byName.get(w)?.conclusion))) {
    console.log(`Готово за ${Math.round((Date.now() - started) / 1000)} с: всё зелёное.`);
    process.exit(0);
  }
  if (Date.now() - started > timeoutMs) {
    console.log(`Не дождался за ${timeoutMs / 60_000} мин.`);
    process.exit(2);
  }
  await new Promise((r) => setTimeout(r, 10_000));
}
