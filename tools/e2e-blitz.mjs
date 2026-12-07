// Сквозная проверка «Быстрого круга» и баллов за повторение (07.12.2026, docs/SPEC.md «Повторение слов») в браузере на размере телефона:
// кнопка на карточке «Повторение» (только когда режим включён), калибровка наклона с подменой акселерометра Telegram,
// ответ наклоном вправо и влево и кнопками, пачка ответов и баллы на сервере (10 верных = 1 балл), запасной путь без датчика,
// переключатель «Отвечать движением телефона», баллы в итоге обычного повторения.
// Нужен запущенный локальный Worker со свежей сборкой (как для tools/e2e-repeat.mjs).
// Запуск: node tools/e2e-blitz.mjs [каталог для скриншотов]
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { queryRow, sql } from "./e2e-db.mjs";

const BASE = process.env.BASE ?? "http://localhost:8787";
const SHOTS = process.argv[2] ?? "e2e-shots/blitz";
mkdirSync(SHOTS, { recursive: true });

const lesson = JSON.parse(readFileSync(new URL("../content/lessons/animals-1.json", import.meta.url), "utf8"));

function findChromium() {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? "/opt/pw-browsers";
  for (const dir of readdirSync(root)) {
    const exe = `${root}/${dir}/chrome-linux/chrome`;
    if (dir.startsWith("chromium-") && existsSync(exe)) return exe;
  }
  throw new Error("Chromium не найден");
}

const failures = [];
function check(condition, text) {
  console.log(`${condition ? "ok  " : "FAIL"} ${text}`);
  if (!condition) failures.push(text);
}

const OWNER = 1001;
// Свежий ученик на каждый запуск: так тест не зависит от остатков прошлого (в том числе от кэша статистики локального Worker).
const STUDENT = 340000 + Math.floor(Math.random() * 600000);
const dev = (id) => ({ authorization: `dev ${id}:Tester` });

async function setConfig(key, value) {
  const res = await fetch(`${BASE}/api/admin/config`, {
    method: "PUT",
    headers: { ...dev(OWNER), "Content-Type": "application/json" },
    body: JSON.stringify({ key, value }),
  });
  if (!res.ok) throw new Error(`не удалось переключить ${key}: ${res.status}`);
}

/** Чистый ученик, у которого все слова урока выучены 1 октября. */
sql(
  `DELETE FROM repeat_state WHERE user_id = ${STUDENT}; DELETE FROM word_progress WHERE user_id = ${STUDENT};` +
    ` DELETE FROM user_stats WHERE user_id = ${STUDENT}; DELETE FROM user_badges WHERE user_id = ${STUDENT};` +
    ` INSERT OR IGNORE INTO users (id, first_name) VALUES (${STUDENT}, 'Tester');` +
    lesson.words
      .map(
        (w) =>
          ` INSERT INTO word_progress (user_id, word_id, lesson_id, stage_listen, stage_speak, stage_write, stage_type, completed_at)` +
          ` VALUES (${STUDENT}, '${w.id}', '${lesson.id}', 1, 1, 1, 1, '2026-10-01 08:00:00');`,
      )
      .join(""),
);
await setConfig("repeat", "all");
await setConfig("repeatBlitz", "team");

/** Имитация Telegram с акселерометром: значения задаёт тест через window.__acc, событие идёт каждые 20 мс. */
const fakeTelegram = (sensor) => `
  window.__acc = [0, 9.8, 0]; window.__haptics = []; const handlers = {};
  window.Telegram = { WebApp: {
    initData: "", initDataUnsafe: {}, version: "9.6", platform: "ios", colorScheme: "light",
    ready() {}, expand() {}, isVersionAtLeast: () => true,
    onEvent(e, f) { (handlers[e] = handlers[e] || []).push(f); },
    offEvent(e, f) { handlers[e] = (handlers[e] || []).filter((x) => x !== f); },
    BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} },
    HapticFeedback: { notificationOccurred(t) { window.__haptics.push(t); }, impactOccurred(t) { window.__haptics.push(t); } },
    ${
      sensor
        ? `Accelerometer: { get x() { return window.__acc[0]; }, get y() { return window.__acc[1]; }, get z() { return window.__acc[2]; }, isStarted: false,
      start(p, cb) { this.isStarted = true; setInterval(() => (handlers.accelerometerChanged || []).forEach((f) => f()), 20); cb && cb(true); },
      stop() { this.isStarted = false; } },`
        : ""
    }
  } };
`;

const browser = await chromium.launch({ executablePath: findChromium(), args: ["--no-sandbox"] });

async function openPage(id, { sensor = true, silent = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, hasTouch: true });
  const page = await context.newPage();
  // Датчик «молчит» (как на компьютере): объект есть, а событий нет.
  const body = fakeTelegram(sensor).replace("setInterval(", silent ? "void (" : "setInterval(");
  await page.route("https://telegram.org/js/telegram-web-app.js", (route) => route.fulfill({ contentType: "text/javascript", body }));
  page.on("pageerror", (e) => failures.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (/content security policy/i.test(msg.text())) failures.push(`CSP: ${msg.text().slice(0, 200)}`);
  });
  await page.goto(`${BASE}/?dev=${id}&splash=off`);
  await page.waitForSelector('[data-testid="home-repeat"]');
  await closeCelebration(page);
  return page;
}

async function closeCelebration(page) {
  await page.waitForTimeout(700);
  const close = page.locator('[data-testid="celebration-close"]');
  if (await close.count()) {
    await close.first().click();
    await page.waitForSelector('[data-testid="celebration"]', { state: "detached" });
  }
}

const acc = (page, v, ms) => page.evaluate((x) => (window.__acc = x), v).then(() => page.waitForTimeout(ms));
const text = (page, id) => page.locator(`[data-testid="${id}"]`).first().innerText();
const rest = [0, 9.8, 0];
const rightLean = [3.4, 9.2, 0];
const leftLean = [-3.4, 9.2, 0];
const creditOf = () => Number(queryRow(`SELECT repeat_credit AS c FROM user_stats WHERE user_id = ${STUDENT}`)?.c ?? 0);

/** Верна ли показанная пара: приложение отдаёт признак в атрибуте (для проверки, пользователь его не видит). */
const isTruePair = (page) => page.locator('[data-testid="blitz-ru"]').getAttribute("data-true").then((v) => v === "true");

// ---------- Кнопки нет, пока режим выключен для учеников ----------
{
  const page = await openPage(STUDENT);
  check((await page.locator('[data-testid="home-blitz-start"]').count()) === 0, "режим «команда»: ученику кнопки «Быстрый круг» нет");
  await page.context().close();
}
await setConfig("repeatBlitz", "all");

// ---------- Наклон ----------
{
  const page = await openPage(STUDENT);
  await page.waitForSelector('[data-testid="home-blitz-start"]');
  await page.screenshot({ path: `${SHOTS}/01-home.png`, fullPage: true });
  await page.click('[data-testid="home-blitz-start"]');
  await page.waitForSelector('[data-testid="blitz-calibration"]');
  await acc(page, rest, 1700);
  await acc(page, rightLean, 1100);
  await acc(page, rest, 800);
  await page.waitForSelector('[data-testid="blitz-card"]');
  check((await text(page, "blitz-credit")).includes("0 из 10"), "после калибровки до балла 0 из 10");
  await page.screenshot({ path: `${SHOTS}/02-card.png`, fullPage: true });

  // Ответы наклоном: «верно» вправо на настоящей паре, «неверно» влево на подмене, пока верных не станет 10.
  // Сколько верных ответил ученик, считаем по подписи под карточкой: с этим числом потом сверяем сервер.
  let good = 0;
  let tilted = 0;
  for (let i = 0; i < 16 && good < 10; i++) {
    await page.waitForSelector('[data-testid="blitz-card"][data-answerable="true"]');
    const truePair = await isTruePair(page);
    await acc(page, truePair ? rightLean : leftLean, 450);
    await acc(page, rest, 250);
    await page.waitForFunction(() => /Верно|Ошибка/.test(document.querySelector('[data-testid="blitz-feedback"]')?.textContent ?? ""), null, { timeout: 5000 });
    tilted++;
    if ((await text(page, "blitz-feedback")).includes("Верно")) good++;
    await acc(page, rest, 1200);
  }
  check(good === 10 && tilted <= 12, `10 верных ответов наклоном (всего ответов ${tilted})`);
  check((await text(page, "blitz-earned")).trim().startsWith("1") || (await text(page, "blitz-earned")).includes("1"), "после 10 верных набран 1 балл");
  check((await page.evaluate(() => window.__haptics.filter((h) => h === "success").length)) >= 10, "верный ответ отзывается вибрацией");
  for (let i = 0; i < 20 && creditOf() < 10; i++) await page.waitForTimeout(250);
  check(creditOf() === 10, `сервер принял пачку: в базе ${creditOf()} верных из 10`);

  // Ошибка: наклон не в ту сторону даёт разбор с верным переводом, а балл не растёт.
  await page.waitForSelector('[data-testid="blitz-card"][data-answerable="true"]');
  const truePair = await isTruePair(page);
  await acc(page, truePair ? leftLean : rightLean, 450);
  await acc(page, rest, 250);
  await page.waitForFunction(() => document.querySelector('[data-testid="blitz-feedback"]')?.textContent?.includes("Ошибка"), null, { timeout: 5000 });
  check((await text(page, "blitz-feedback")).includes("="), "после ошибки показан верный перевод");
  check(!(await page.locator('[data-testid="blitz-card"]').evaluate((el) => el.classList.contains("blitz-wrong"))), "ошибка: запущен огонь (WebGL), а не запасной вид");
  await page.screenshot({ path: `${SHOTS}/03-wrong.png`, fullPage: true });

  // Кнопка работает так же.
  await page.waitForSelector('[data-testid="blitz-card"][data-answerable="true"]', { timeout: 5000 });
  const t2 = await isTruePair(page);
  await page.click(`[data-testid="${t2 ? "blitz-yes" : "blitz-no"}"]`);
  await page.waitForFunction(() => document.querySelector('[data-testid="blitz-feedback"]')?.textContent?.includes("Верно"));
  good++;
  check((await text(page, "blitz-credit")).includes(`${good % 10} из 10`), `ответ кнопкой засчитан: до балла ${good % 10} из 10`);

  // Заканчиваем круг: итог и сохранение остатка.
  await page.click('[data-testid="blitz-finish"]');
  await page.waitForSelector('[data-testid="blitz-result"]');
  check((await text(page, "blitz-result-points")).includes("Получено баллов: 1"), "итог: получен 1 балл");
  await page.waitForTimeout(800);
  check(creditOf() === good, `в базе ${creditOf()} верных, ожидалось ${good}: ошибка не считается`);
  await page.screenshot({ path: `${SHOTS}/04-result.png`, fullPage: true });
  const week = queryRow(`SELECT lb_week_points AS p FROM user_stats WHERE user_id = ${STUDENT}`);
  check(Number(week?.p) >= 1, "балл попал в недельные очки таблицы");

  // Ещё круг: остаток 1 из 10 сохранился.
  await page.click('[data-testid="blitz-again"]');
  await page.waitForSelector('[data-testid="blitz-calibration"]');
  await page.waitForTimeout(300);
  await page.click('[data-testid="blitz-skip-calibration"]');
  await page.waitForSelector('[data-testid="blitz-card"]');
  check((await text(page, "blitz-credit")).includes(`${good % 10} из 10`), "новый круг продолжает с остатка");
  check((await page.locator('[data-testid="blitz-recalibrate"]').count()) === 0, "без датчика нет кнопки «Откалибровать заново»");
  await page.context().close();
}

// ---------- Датчика нет: только кнопки, без калибровки ----------
{
  const page = await openPage(STUDENT, { sensor: false });
  await page.click('[data-testid="home-blitz-start"]');
  await page.waitForSelector('[data-testid="blitz-card"]');
  check((await page.locator('[data-testid="blitz-calibration"]').count()) === 0, "без датчика калибровки нет");
  check((await page.locator('[data-testid="blitz-yes"]').count()) === 1, "кнопки «Верно» и «Неверно» на месте");
  // Клавиши: стрелка вправо «верно», влево «неверно».
  const truePair = await isTruePair(page);
  await page.keyboard.press(truePair ? "ArrowRight" : "ArrowLeft");
  await page.waitForFunction(() => document.querySelector('[data-testid="blitz-feedback"]')?.textContent?.includes("Верно"));
  check(true, "стрелки на клавиатуре отвечают");
  await page.screenshot({ path: `${SHOTS}/05-buttons-only.png`, fullPage: true });
  await page.context().close();
}

// ---------- Датчик молчит: через 2,5 с играем кнопками ----------
{
  const page = await openPage(STUDENT, { silent: true });
  await page.click('[data-testid="home-blitz-start"]');
  await page.waitForSelector('[data-testid="blitz-card"]', { timeout: 6000 });
  check((await text(page, "blitz-feedback")).includes("Датчик движения не отвечает"), "молчащий датчик: сообщение и кнопки");
  await page.context().close();
}

// ---------- Переключатель в «Настройках» ----------
{
  const page = await openPage(STUDENT);
  await page.click('[aria-label="Настройки"]');
  await page.waitForSelector('[data-testid="toggle-motion"]');
  check((await page.getAttribute('[data-testid="tilt-level-normal"]', "aria-checked")) === "true", "чуткость наклона по умолчанию «Обычная»");
  await page.click('[data-testid="tilt-level-low"]');
  check((await page.getAttribute('[data-testid="tilt-level-low"]', "aria-checked")) === "true", "чуткость наклона переключается на «Спокойная»");
  await page.click('[data-testid="toggle-motion"]');
  await page.click('[aria-label="Назад"]');
  await page.click('[data-testid="home-blitz-start"]');
  await page.waitForSelector('[data-testid="blitz-card"]');
  check((await page.locator('[data-testid="blitz-calibration"]').count()) === 0, "движение выключено в «Настройках»: калибровки нет");
  await page.context().close();
}

// ---------- Баллы в обычном повторении ----------
{
  sql(`UPDATE user_stats SET repeat_credit = 9 WHERE user_id = ${STUDENT}; DELETE FROM repeat_state WHERE user_id = ${STUDENT};`);
  const page = await openPage(STUDENT, { sensor: false });
  await page.click('[data-testid="home-repeat-start"]');
  for (let i = 0; i < 10; i++) {
    await page.waitForSelector('[data-testid="repeat-question"]');
    const type = await page.getAttribute('[data-testid="repeat-question"]', "data-type");
    if (type === "type") await page.click('[data-testid="repeat-give-up"]').catch(() => undefined);
    else await page.locator('[data-testid="repeat-option"][data-correct="true"]').first().click();
    await page.waitForSelector('[data-testid="repeat-next"]');
    await page.click('[data-testid="repeat-next"]');
  }
  await page.waitForSelector('[data-testid="repeat-result"]');
  const line = await text(page, "repeat-credit");
  check(/До следующего балла/.test(line), "итог повторения показывает «До следующего балла»");
  check((await page.getAttribute('[data-testid="repeat-credit"]', "data-points")) !== "0", "при 9 + верных ответах получен балл");
  await page.screenshot({ path: `${SHOTS}/06-repeat-credit.png`, fullPage: true });
  await page.context().close();
}

await setConfig("repeatBlitz", "team");
await browser.close();
if (failures.length) {
  console.log(`\nПровалено: ${failures.length}`);
  process.exit(1);
}
console.log("\nвсё в порядке");
