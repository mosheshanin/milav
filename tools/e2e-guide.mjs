// Сквозная проверка тура для новичков, вариант В (20.12.2026, вопрос 184; docs/SPEC.md, «Тур для новичков»):
//   - новичку (ничего не начато) подсказка на главной не показывается, у него карточка «С чего начнём?»;
//   - тому, кто что-то начал и у кого мало очков, первой на главной идёт подсказка «Как тут всё устроено»;
//   - «Подробнее» открывает справку «Как устроено приложение» с числами из правил, подсказка больше не показывается;
//   - «Понятно» убирает подсказку, после перезагрузки её нет;
//   - опытному ученику (очков много) подсказки нет;
//   - кнопка «Как устроено приложение» вверху «Настроек» открывает ту же справку; на 360 px нет прокрутки вбок.
//   - в уроке: «Как устроен урок» до первого слова, «Очки и статус» сразу после него, во втором слове подсказок нет.
// Нужен запущенный локальный Worker со свежей сборкой (как для tools/e2e-lesson.mjs, см. docs/DEPLOY.md).
// Запуск: node tools/e2e-guide.mjs [каталог для скриншотов]
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { sql } from "./e2e-db.mjs";

const BASE = process.env.BASE ?? "http://localhost:8787";
const SHOTS = process.argv[2] ?? "e2e-shots/guide";
mkdirSync(SHOTS, { recursive: true });

function findChromium() {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? "/opt/pw-browsers";
  for (const dir of readdirSync(root)) {
    for (const sub of ["chrome-linux", "chrome-linux64"]) {
      const exe = `${root}/${dir}/${sub}/chrome`;
      if (dir.startsWith("chromium-") && existsSync(exe)) return exe;
    }
  }
  throw new Error("Chromium не найден");
}

const failures = [];
function check(condition, text) {
  console.log(`${condition ? "ok  " : "FAIL"} ${text}`);
  if (!condition) failures.push(text);
}

const browser = await chromium.launch({ executablePath: findChromium(), args: ["--no-sandbox"] });

function reset(id) {
  sql(
    `INSERT OR IGNORE INTO users (id, first_name) VALUES (${id}, 'Тестер'); DELETE FROM word_progress WHERE user_id=${id}; DELETE FROM user_stats WHERE user_id=${id}; DELETE FROM user_badges WHERE user_id=${id}; DELETE FROM quiz_attempts WHERE user_id=${id}; DELETE FROM lesson_passed WHERE user_id=${id}; DELETE FROM lesson_learned WHERE user_id=${id};`,
  );
}
/** Начатое слово: человек уже не новичок, очков ещё нет. */
const started = (id) =>
  sql(`INSERT INTO word_progress (user_id, word_id, lesson_id, stage_listen, stage_speak, stage_write, stage_type, completed_at) VALUES (${id}, 'phrases-1-hello', 'phrases-1', 1, 0, 0, 0, NULL);`);

async function openContext() {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.on("pageerror", (e) => failures.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (/content security policy/i.test(msg.text())) failures.push(`CSP: ${msg.text().slice(0, 200)}`);
  });
  return page;
}
async function home(page, user) {
  await page.goto(`${BASE}/?dev=${user}`);
  await page.waitForSelector('[data-testid="home-lessons"]');
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(200);
  // Лист «Мы нашли ваши достижения» появляется у тех, чей прогресс записан в базу напрямую: закрываем.
  if (await page.locator('[data-testid="celebration"]').count()) {
    await page.click('[data-testid="celebration-close"]');
    await page.waitForSelector('[data-testid="celebration"]', { state: "detached" });
  }
}
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const hint = '[data-testid="hint-home"]';
const guide = '[data-testid="guide"]';

// ---------- Новичок: подсказки на главной нет ----------
{
  const U = 3601;
  reset(U);
  const page = await openContext();
  await home(page, U);
  await page.waitForSelector('[data-testid="first-steps"]');
  check((await page.locator(hint).count()) === 0, "новичку подсказка на главной не показывается (у него «С чего начнём?»)");
  await page.context().close();
}

// ---------- Начал учиться: подсказка, «Подробнее», справка ----------
{
  const U = 3602;
  reset(U);
  started(U);
  const page = await openContext();
  await home(page, U);
  await page.waitForSelector(hint);
  const text = await page.textContent(hint);
  check(text.includes("Как тут всё устроено") && text.includes("«Мой путь»") && text.includes("«Продолжить»"), "начавшему первой показана подсказка «Как тут всё устроено»");
  const top = await page.locator(hint).evaluate((el) => el.getBoundingClientRect().top);
  const pathTop = await page.locator('[data-testid="my-path"]').evaluate((el) => el.getBoundingClientRect().top);
  check(top < pathTop, "подсказка стоит выше «Моего пути»");
  check(await noOverflow(page), "главная с подсказкой: нет прокрутки вбок на 360 px");
  await page.screenshot({ path: `${SHOTS}/1-hint-home.png` });

  await page.click('[data-testid="hint-home-more"]');
  await page.waitForSelector(guide);
  const g = await page.textContent(guide);
  check(g.includes("Как устроено приложение"), "«Подробнее» открывает справку");
  check(g.includes("25 вопросов, сдана при 20 верных"), "в справке правила викторины: 25 вопросов, сдана при 20");
  check(g.includes("за урок целиком +10") && g.includes("викторину +40"), "в справке очки: +10 за урок, +40 за викторину");
  check(g.includes("через 1, 3, 7, 14, 30 и 60 дней"), "в справке паузы повторения 1, 3, 7, 14, 30 и 60 дней");
  check(await noOverflow(page), "справка: нет прокрутки вбок на 360 px");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/2-guide.png` });
  await page.click('[data-testid="guide-close"]');
  await page.waitForSelector(guide, { state: "detached" });
  check((await page.locator(hint).count()) === 0, "после «Подробнее» подсказка больше не показывается");
  check((await page.evaluate(() => localStorage.getItem("milav:hint:home"))) === "1", "подсказка отмечена на устройстве");
  await page.reload();
  await page.waitForSelector('[data-testid="home-lessons"]');
  await page.waitForLoadState("networkidle");
  check((await page.locator(hint).count()) === 0, "после перезагрузки подсказки нет");
  await page.context().close();
}

// ---------- В уроке: «Как устроен урок» до первого слова, «Очки и статус» после него ----------
{
  const U = 3605;
  reset(U);
  // Первому слову осталось только «Печатай»: так первое слово засчитывается в самом приложении.
  sql(`INSERT INTO word_progress (user_id, word_id, lesson_id, stage_listen, stage_speak, stage_write, stage_type, completed_at) VALUES (${U}, 'phrases-1-hello', 'phrases-1', 1, 1, 1, 0, NULL);`);
  const page = await openContext();
  await home(page, U);
  await page.click('[data-testid="continue"]');
  await page.waitForSelector('[data-testid="keyboard"]');
  check((await page.textContent('[data-testid="hint-stages"]')).includes("четыре шага: слушай, говори, пиши, печатай"), "в уроке без очков показана подсказка «Как устроен урок»");
  for (const letter of "שלום") await page.locator('[data-testid="keyboard"] button').filter({ hasText: letter }).first().click();
  await page.click('[data-testid="type-done"]');
  await page.waitForSelector('[data-testid="word-complete"]');
  const text = await page.textContent('[data-testid="hint-points"]');
  check(text.includes("за урок целиком +10") && text.includes("викторину +40") && text.includes("от Пешки до Короля"), "после первого слова подсказка «Очки и статус» с числами из правил");
  check((await page.locator('[data-testid="hint-stages"]').count()) === 0, "подсказка про урок после первого слова ушла");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/4-hint-points.png` });
  await page.click('[data-testid="hint-points-ok"]');
  check((await page.locator('[data-testid="hint-points"]').count()) === 0, "«Понятно» убирает подсказку про очки");
  check(
    (await page.evaluate(() => [localStorage.getItem("milav:hint:stages"), localStorage.getItem("milav:hint:points")].join())) === "1,1",
    "обе подсказки отмечены на устройстве",
  );
  await page.click('[data-testid="next-word"]');
  await page.waitForSelector('[data-testid="listen"]');
  check((await page.locator('[data-testid="hint-stages"]').count()) === 0, "во втором слове подсказок нет");
  await page.context().close();
}

// ---------- «Понятно» ----------
{
  const U = 3603;
  reset(U);
  started(U);
  const page = await openContext();
  await home(page, U);
  await page.waitForSelector(hint);
  await page.click('[data-testid="hint-home-ok"]');
  check((await page.locator(hint).count()) === 0, "«Понятно» убирает подсказку");
  check((await page.locator(guide).count()) === 0, "и справку не открывает");
  await page.context().close();
}

// ---------- Опытному ученику подсказки нет; кнопка в «Настройках» ----------
{
  const U = 3604;
  reset(U);
  started(U);
  // 80 выученных слов: очков заведомо больше порога подсказки (60).
  sql(`INSERT OR REPLACE INTO user_stats (user_id, words_done, created_at) VALUES (${U}, 80, strftime('%s','now'));`);
  const page = await openContext();
  await home(page, U);
  // К 80 очкам за слова добавляются очки за найденные бейджи: важно только, что порог подсказки пройден.
  check(Number(await page.textContent('[data-testid="points"]')) >= 60, "у опытного ученика очков больше порога подсказки");
  check((await page.locator(hint).count()) === 0, "опытному ученику подсказка на главной не показывается");
  await page.click('[data-testid="open-settings"]');
  await page.waitForSelector('[data-testid="settings"]');
  const first = await page.locator('[data-testid="settings"] > *').first().getAttribute("data-testid");
  check(first === "open-guide", "кнопка «Как устроено приложение» стоит первой в «Настройках»");
  await page.click('[data-testid="open-guide"]');
  await page.waitForSelector(guide);
  check(true, "кнопка в «Настройках» открывает справку");
  await page.screenshot({ path: `${SHOTS}/3-settings-guide.png` });
  await page.click('[data-testid="guide-close"]');
  await page.waitForSelector(guide, { state: "detached" });
  check((await page.locator('[data-testid="settings"]').count()) === 1, "после справки остаёмся в «Настройках»");
  await page.context().close();
}

await browser.close();
if (failures.length) {
  console.error(`\nПРОВАЛ: ${failures.length}`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log("\nПодсказки и справка: все проверки пройдены");
