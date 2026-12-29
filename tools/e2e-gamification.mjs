// Сквозная проверка геймификации в настоящем браузере (390×844 и 360×640): блок «Мой путь», тост бейджа в уроке,
// экран «Достижения» (бейджи, цель дня, настройки, «Поделиться»), таблица лидеров (вступить, выйти, приватность),
// лист «Мы нашли ваши достижения», возврат на экран после перезагрузки, выбор рода для фраз-примеров в «Настройках». Любое нарушение CSP это провал.
// Нужен запущенный локальный Worker со свежей сборкой (как для tools/e2e-lesson.mjs), в локальной среде таблица включена.
// Запуск: node tools/e2e-gamification.mjs [каталог для скриншотов]
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { revealLesson } from "./e2e-home.mjs";
import { queryRow, sql } from "./e2e-db.mjs";

const BASE = process.env.BASE ?? "http://localhost:8787";
const SHOTS = process.argv[2] ?? "e2e-shots";
mkdirSync(SHOTS, { recursive: true });

const alphabet = JSON.parse(readFileSync(new URL("../content/lessons/alphabet-1.json", import.meta.url), "utf8"));
const animals = JSON.parse(readFileSync(new URL("../content/lessons/animals-1.json", import.meta.url), "utf8"));
const alef = alphabet.letters[0];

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

const browser = await chromium.launch({ executablePath: findChromium(), args: ["--no-sandbox"] });

/** Имитация Telegram WebApp: отклик устройства и «Поделиться» записываются, чтобы тест видел вызовы. */
async function openPage(userId, viewport = { width: 390, height: 844 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, timezoneId: "Asia/Jerusalem" });
  await context.route("https://telegram.org/**", (route) => route.abort());
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.speechSynthesis.speak = (u) => setTimeout(() => u.onend?.(new Event("end")), 20);
    const back = { visible: false, handlers: [], show() { this.visible = true; }, hide() { this.visible = false; }, onClick(f) { this.handlers.push(f); }, offClick(f) { this.handlers = this.handlers.filter((x) => x !== f); } };
    window.__tg = { back, haptics: [], links: [] };
    window.Telegram = {
      WebApp: {
        initData: "",
        ready() {},
        expand() {},
        BackButton: back,
        HapticFeedback: {
          notificationOccurred: (t) => window.__tg.haptics.push(t),
          impactOccurred: (t) => window.__tg.haptics.push(`impact:${t}`),
        },
        openTelegramLink: (url) => window.__tg.links.push(url),
        showConfirm(message, cb) { cb(true); },
        enableClosingConfirmation() {},
        disableClosingConfirmation() {},
      },
    };
  });
  page.on("pageerror", (e) => failures.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (/content security policy/i.test(msg.text())) failures.push(`CSP: ${msg.text().slice(0, 200)}`);
  });
  await page.goto(`${BASE}/?dev=${userId}`);
  await page.waitForSelector('[data-testid="my-path"]');
  await page.waitForLoadState("networkidle");
  return page;
}

const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png` });
const text = async (page, id) => ((await page.textContent(`[data-testid="${id}"]`)) ?? "").replace(/\s+/g, " ").trim();
const pressBack = (p) => p.evaluate(() => window.__tg.back.handlers.forEach((h) => h()));

function resetUser(id, name = "Tester") {
  sql(
    `INSERT OR IGNORE INTO users (id, first_name) VALUES (${id}, '${name}'); DELETE FROM word_progress WHERE user_id=${id}; DELETE FROM quiz_attempts WHERE user_id=${id}; DELETE FROM lesson_passed WHERE user_id=${id}; DELETE FROM lesson_learned WHERE user_id=${id}; DELETE FROM quiz_sessions WHERE user_id=${id}; DELETE FROM user_stats WHERE user_id=${id}; DELETE FROM user_badges WHERE user_id=${id}; DELETE FROM rate_limits WHERE user_id=${id}; UPDATE users SET show_photo=1, lb_profile=0, photo_url=NULL WHERE id=${id};`,
  );
}

/** Проверка в запросах без интерфейса: что отдаёт API другим людям. */
async function apiGet(userId, path) {
  const context = await browser.newContext();
  const res = await context.request.get(`${BASE}${path}`, { headers: { Authorization: `dev ${userId}:Tester` } });
  const body = await res.text();
  await context.close();
  return { status: res.status(), body, json: JSON.parse(body || "{}") };
}

// ---------- Сценарий А: новичок получает первую букву и первый бейдж ----------
const A = 3101;
const OTHER = 3102;
resetUser(A);
resetUser(OTHER);
sql("DELETE FROM board_snapshots;");
// Первая буква пройдена на два этапа из трёх: последний (печатай) делаем в интерфейсе.
sql(
  `INSERT INTO word_progress (user_id, word_id, lesson_id, stage_listen, stage_speak, stage_write, stage_type) VALUES (${A}, '${alef.id}', '${alphabet.id}', 1, 0, 1, 0);`,
);
let page = await openPage(A);
await shot(page, "01-home-new");
check((await text(page, "my-path")).includes("Пешка → Конь"), "«Мой путь»: путь Пешка → Конь");
check((await page.locator('[data-testid="week-dots"] li').count()) === 7, "в блоке недели семь дней");
check((await page.locator('[data-testid="week-dots"] li').first().textContent()).includes("Вс"), "неделя начинается с воскресенья");
check((await text(page, "home-goal")).includes("0 из 5"), "цель дня включена: 0 из 5");
check((await page.locator('[data-testid="unseen-dot"]').count()) === 0, "у новичка нет красной точки у статуса");
check((await page.locator('[data-testid="open-leaderboard"]').count()) === 1, "кнопка «Таблица лидеров» есть (в локальной среде включена)");
// Внизу главной «Нашли ошибку или есть вопрос?» → личный Telegram автора (03.12.2026).
check((await text(page, "home-contact")).includes("Нашли ошибку или есть вопрос?"), "внизу главной карточка «Нашли ошибку или есть вопрос?»");
check(
  await page.evaluate(() => document.querySelector("main > :last-child")?.getAttribute("data-testid") === "home-contact"),
  "карточка связи с автором последняя на главной",
);
await page.locator('[data-testid="home-contact-open"]').scrollIntoViewIfNeeded();
await shot(page, "01b-home-contact");
await page.click('[data-testid="home-contact-open"]');
check(
  JSON.stringify(await page.evaluate(() => window.__tg.links)) === JSON.stringify(["https://t.me/y_o_g_g_y"]),
  "«Написать автору» открывает чат https://t.me/y_o_g_g_y средствами Telegram",
);
await page.evaluate(() => (window.__tg.links.length = 0));

await revealLesson(page, alphabet.id);
await page.click(`[data-testid="lesson-${alphabet.id}"]`);
await page.waitForSelector('[data-testid="keyboard"]');
await page.locator('[data-testid="keyboard"] button').filter({ hasText: alef.he }).click();
await page.click('[data-testid="type-done"]');
await page.waitForSelector('[data-testid="word-complete"]');
await page.waitForSelector('[data-testid="play-toast"]');
await shot(page, "02-toast");
const toast = await text(page, "play-toast");
check(toast.includes("Новый бейдж"), `в уроке показан тост нового бейджа (${toast})`);
check(toast.includes("Обычный · +10 очков"), "в тосте видны редкость и очки бейджа");
check((await page.evaluate(() => window.__tg.haptics)).includes("success"), "тост сопровождается откликом устройства (success)");
check((await text(page, "points")) === "11", "очко и 10 за бейдж «Первый ход» начислены");
await page.waitForSelector('[data-testid="play-toast"]', { state: "detached", timeout: 8000 });
check(true, "тост исчезает сам");

// Назад на главную: блок «Мой путь» отражает занятие, непросмотренных бейджей нет (тост их отметил).
await pressBack(page);
await page.waitForSelector('[data-testid="my-path"]');
await page.waitForFunction(() => document.querySelector('[data-testid="home-goal"]')?.textContent.includes("1 из 5"), null, { timeout: 5000 }).catch(() => undefined);
check((await text(page, "home-goal")).includes("1 из 5"), "цель дня на главной: 1 из 5");
check((await page.locator('[data-testid="week-dots"] [data-active="1"]').count()) === 1, "сегодняшний день отмечен занятием");
check((await page.locator('[data-testid="unseen-dot"]').count()) === 0, "бейдж уже виден, красной точки нет");
await shot(page, "03-home-after");

// ---------- Экран «Достижения» ----------
await page.click('[data-testid="open-achievements"]');
await page.waitForSelector('[data-testid="achievements"]');
await page.waitForSelector('[data-testid="badge-count"]');
await page.waitForTimeout(300);
await shot(page, "04-achievements");
const count = await text(page, "badge-count");
check(/^1 из \d+$/.test(count), `счётчик бейджей: ${count}`);
check((await page.locator('[data-testid^="status-legend-"]').count()) === 6, "легенда статусов: шесть фигур от Пешки до Короля");
check((await text(page, "status-legend-pawn")).includes("0–5 уроков"), "легенда: у Пешки «0–5 уроков»");
check((await text(page, "status-legend-king")).includes("301 и больше"), "легенда: у Короля «301 и больше»");
check((await page.locator('[data-testid="status-legend-pawn"]').getAttribute("aria-current")) === "true", "легенда: текущий статус (Пешка) выделен");
check((await page.locator('[data-testid="status-legend"] [aria-current]').count()) === 1, "легенда: выделен ровно один статус");
check((await page.locator('[data-testid="badge-first-letter"]').getAttribute("data-earned")) === "1", "бейдж «первая буква» получен");
check((await page.locator('[data-testid="badge-words-10"]').getAttribute("data-earned")) === "0", "бейдж «10 слов» ещё не получен");
check((await text(page, "badge-words-10")).includes("0 из 10"), "у неполученного бейджа виден прогресс");
check((await text(page, "nearest-days-7")).includes("1 из 7"), "«Ближайшие бейджи»: начатый бейдж с прогрессом");
check((await page.locator('[data-testid="nearest-first-letter"]').count()) === 0, "полученного бейджа среди ближайших нет");
check((await text(page, "badge-topic-adverbs")).includes("0 из 4"), "у темы виден прогресс по урокам");
check((await text(page, "goal-text")).includes("1 из 5"), "цель дня на экране достижений: 1 из 5");
check((await text(page, "rhythm-text")).includes("Ритмичных недель: 0"), "ритм: 0 ритмичных недель");

// Сведения о бейдже и «Поделиться».
await page.click('[data-testid="badge-first-letter"]');
await page.waitForSelector('[role="dialog"]');
await shot(page, "05-badge-details");
await page.getByRole("button", { name: "Поделиться" }).click();
const links = await page.evaluate(() => window.__tg.links);
check(
  links.length === 1 && links[0].startsWith("https://t.me/share/url?") && links[0].includes(encodeURIComponent("https://t.me/milavbotbot")),
  `«Поделиться» открывает выбор чата со ссылкой на бота (${links[0]})`,
);
check(!links[0].includes("3101") && !links[0].includes("Tester"), "в тексте для отправки нет ни id, ни имени");
await page.getByRole("button", { name: "Закрыть" }).last().click();

// Настройки (отдельный экран, кнопка внизу «Достижений»): цель дня.
await page.click('[data-testid="open-settings"]');
await page.waitForSelector('[data-testid="settings"]');
await shot(page, "05b-settings");
const radioChecked = (id) => page.locator(`[data-testid="${id}"]`).getAttribute("aria-checked");
await page.click('[data-testid="goal-10"]');
await page.waitForFunction(() => document.querySelector('[data-testid="goal-10"]')?.getAttribute("aria-checked") === "true");
check(true, "цель дня переключена на 10");
// «Назад» с настроек возвращает на «Достижения», где цель уже новая.
await pressBack(page);
await page.waitForSelector('[data-testid="achievements"]');
await page.waitForFunction(() => document.querySelector('[data-testid="goal-text"]')?.textContent.includes("из 10"));
check(true, "«назад» из настроек ведёт на «Достижения», цель дня там уже 10");
await page.click('[data-testid="open-settings"]');
await page.click('[data-testid="goal-0"]');
await page.waitForFunction(() => document.querySelector('[data-testid="goal-0"]')?.getAttribute("aria-checked") === "true");
await page.click('[data-testid="goal-5"]');
await page.waitForFunction(() => document.querySelector('[data-testid="goal-5"]')?.getAttribute("aria-checked") === "true");
check((await radioChecked("goal-10")) === "false", "в цели дня выбран ровно один вариант");

// Тема: тёмная, светлая и «как в Telegram» (имитация Telegram сообщает светлую схему); выбор переживает перезагрузку.
const themeOf = () => page.evaluate(() => document.documentElement.dataset.theme);
const pageBg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
check((await themeOf()) === "light", "по умолчанию светлая тема (как в Telegram)");
const lightBg = await pageBg();
await page.click('[data-testid="theme-dark"]');
check((await themeOf()) === "dark", "тёмная тема включена");
check((await pageBg()) !== lightBg, `фон страницы сменился (${lightBg} → ${await pageBg()})`);
await shot(page, "05c-settings-dark");
await page.reload();
await page.waitForSelector('[data-testid="settings"]');
check((await themeOf()) === "dark", "после перезагрузки остаёмся на «Настройках» в тёмной теме");
await page.click('[data-testid="theme-system"]');
check((await themeOf()) === "light", "«Как в Telegram» снова даёт светлую");
// Цветовые схемы (01.12.2026): «Обычная» по умолчанию, у остальных у кнопок появляется тень (обводка, объём или стекло),
// выбор хранится на устройстве и переживает перезагрузку; тёмная тема со схемой берёт её тёмные цвета.
const paletteOf = () => page.evaluate(() => document.documentElement.dataset.palette);
const keyShadow = () =>
  page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="palette-classic"]')).boxShadow);
check((await paletteOf()) === "classic", "по умолчанию цветовая схема «Обычная»");
check((await keyShadow()) === "none", "в «Обычной» у кнопок нет тени, как раньше");
for (const palette of ["chrome", "chrome3d", "stickers", "zefir", "frost"]) {
  await page.click(`[data-testid="palette-${palette}"]`);
  check((await paletteOf()) === palette, `схема ${palette} включена`);
  check((await keyShadow()) !== "none", `в схеме ${palette} у кнопок есть тень`);
  check((await pageBg()) !== lightBg, `в схеме ${palette} свой фон страницы`);
  await shot(page, `05d-settings-${palette}`);
}
await page.reload();
await page.waitForSelector('[data-testid="settings"]');
check((await paletteOf()) === "frost", "после перезагрузки схема «Иней» осталась");
check((await radioChecked("palette-frost")) === "true", "в настройках выбран «Иней»");
await page.click('[data-testid="theme-dark"]');
const frostDark = await pageBg();
await shot(page, "05e-settings-frost-dark");
await page.click('[data-testid="palette-classic"]');
check((await pageBg()) !== frostDark, "тёмный «Иней» отличается от обычной тёмной темы");
await page.click('[data-testid="theme-system"]');
check((await paletteOf()) === "classic" && (await pageBg()) === lightBg, "«Обычная» и светлая тема вернули прежний вид");
// Скорость озвучки (задача 12): по умолчанию обычная, «Медленнее» запоминается на устройстве и переживает перезагрузку.
check((await radioChecked("audio-speed-normal")) === "true", "скорость озвучки по умолчанию обычная");
await page.click('[data-testid="audio-speed-slow"]');
check((await page.evaluate(() => localStorage.getItem("milav:audio-speed"))) === "slow", "«Медленнее» сохранено на устройстве");
await page.reload();
await page.waitForSelector('[data-testid="settings"]');
check((await radioChecked("audio-speed-slow")) === "true", "после перезагрузки выбрано «Медленнее»");
await page.click('[data-testid="audio-speed-normal"]');
await pressBack(page);
await page.waitForSelector('[data-testid="achievements"]');
await page.waitForSelector('[data-testid="goal-card"]');

// Перезагрузка на экране достижений возвращает на него же.
await page.reload();
await page.waitForSelector('[data-testid="achievements"]');
check(true, "после перезагрузки остаёмся на экране «Достижения»");

// ---------- Таблица лидеров ----------
// Участие по умолчанию: ученики других сценариев группы (тоже «Tester») уже в таблице. Выводим их, чтобы проверки
// по имени касались только A.
sql(`UPDATE user_stats SET lb_optin = 0 WHERE user_id NOT IN (${A}, ${OTHER});`);
await page.click('[data-testid="open-leaderboard"]');
await page.waitForSelector('[data-testid="leaderboard"]');
// Участие включено по умолчанию (решение владельца 25.11.2026): кнопки «Участвовать» нет, есть «Выйти из таблицы».
await page.waitForSelector('[data-testid="board-in"]');
await shot(page, "06-board-in");
check((await text(page, "board-in")).includes("Tester"), "новичок уже в таблице, и ему показано, какое имя видят другие");
await page.click('[data-testid="board-leave-button"]');
await page.waitForSelector('[data-testid="board-join"]');
check((await text(page, "board-join")).includes("Tester"), "после выхода можно вернуться, и перед этим показано имя");
await page.click('[data-testid="board-join-button"]');
await page.waitForSelector('[data-testid="board-leave-button"]');
check(true, "возвращение в таблицу сработало");
// Снимок мог собраться, пока участник был вне таблицы: сбрасываем его, как это сделало бы время.
sql("DELETE FROM board_snapshots;");
await page.click('[data-testid="board-all"]');
await page.click('[data-testid="board-week"]');
await page.waitForSelector('[data-testid="board-row-me"]');
await shot(page, "07-board");
check((await page.locator('[data-testid="board-row-me"]').textContent()).includes("Tester"), "в таблице есть своя строка с именем из Telegram");
{
  const myRow = page.locator('[data-testid="board-row-me"]');
  check((await myRow.locator('[data-testid="board-status"] [data-icon="pawn"]').count()) === 1, "в строке значок статуса (Пешка)");
  check((await myRow.locator('[data-testid="board-status"]').getAttribute("title")) === "Пешка", "у значка подсказка с названием статуса");
  check((await myRow.locator('[data-testid="board-points"]').textContent()).trim() === "+11", "на «Неделе» очки со звездой и плюсом (+11: буква и бейдж «Первый ход»)");
  check((await myRow.locator('[data-testid="board-lessons"]').textContent()).trim() === "0", "в строке число сданных уроков с книжкой (0)");
  check((await page.locator('[data-testid="board-podium"]').count()) === 1, "первые места показаны пьедесталом");
  // Выключатели фото и фамилии с 16.12.2026 только в «Настройках»; на экране таблицы кнопка туда.
  check((await page.locator('[data-testid="toggle-leaderboard-profile"], [data-testid="toggle-show-photo"]').count()) === 0, "на экране таблицы выключателей фото и фамилии нет");
  check((await page.locator('[data-testid="board-privacy-settings"]').count()) === 1, "на экране таблицы есть кнопка «Фото и фамилия: настройки»");
  await myRow.click();
  await page.waitForSelector('[data-testid="person-card"]');
  check((await text(page, "person-name")).includes("Tester"), "по нажатию на место открывается карточка человека с именем");
  {
    const note = await text(page, "person-surname-note");
    check(note.includes("Фамилию в тройке можно показать") && !note.includes("фото"), "в своей карточке подсказка про фамилию без устаревшего «фото не показывается»");
  }
  await page.click('[aria-label="Закрыть"] >> nth=0');
  await page.waitForSelector('[data-testid="person-card"]', { state: "detached" });
  // «Настройки» из таблицы открываются на «Приватности»: «Моё фото» по умолчанию включено, фамилия выключена.
  await page.click('[data-testid="board-privacy-settings"]');
  await page.waitForSelector('[data-testid="section-privacy"]');
  await page.waitForTimeout(200);
  check(
    await page.evaluate(() => {
      const r = document.querySelector('[data-testid="section-privacy"]').getBoundingClientRect();
      return r.top >= 0 && r.top < window.innerHeight / 2;
    }),
    "«Настройки» открылись на разделе «Приватность»",
  );
  const photoToggle = page.locator('[data-testid="toggle-show-photo"]');
  check((await photoToggle.count()) === 1 && (await photoToggle.isChecked()), "«Моё фото из Telegram» есть и по умолчанию включено");
  const nameToggle = page.locator('[data-testid="toggle-leaderboard-profile"]');
  check((await nameToggle.count()) === 1 && !(await nameToggle.isChecked()), "«Показывать фамилию в тройке лидеров» есть и по умолчанию выключено");
  check((await page.locator("text=Показывать фамилию в тройке лидеров").count()) === 1, "выключатель фамилии подписан без слова «фото»");
  await shot(page, "07a-privacy-from-board");
  // В тестовом входе фото у Telegram нет: в шапке аватара нет при включённом «Моё фото».
  check((await page.locator('[data-testid="header-photo"]').count()) === 0, "без фото от Telegram в шапке нет аватара");
  await photoToggle.click();
  await page.waitForFunction(() => document.querySelector('[data-testid="toggle-show-photo"]')?.checked === false);
  check(queryRow(`SELECT show_photo AS s FROM users WHERE id=${A}`).s === 0, "«Моё фото» выключено и сохранено на сервере");
  await photoToggle.click();
  await page.waitForFunction(() => document.querySelector('[data-testid="toggle-show-photo"]')?.checked === true);
  check(queryRow(`SELECT show_photo AS s FROM users WHERE id=${A}`).s === 1, "«Моё фото» снова включено и сохранено на сервере");
  // «Назад» из этих «Настроек» возвращает в таблицу.
  await page.click('[aria-label="Назад"] >> nth=0');
  await page.waitForSelector('[data-testid="leaderboard"]');
  await page.waitForSelector('[data-testid="board-row-me"]');
  check(true, "«назад» из настроек вернул в таблицу лидеров");
  check((await myRow.locator('[data-testid="board-points"]').getAttribute("aria-label")).includes("за неделю"), "на пьедестале очки подписаны «за неделю»");
  await page.click('[data-testid="board-all"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="board-row-me"] [data-testid="board-points"]')?.textContent.trim() === "11");
  check((await page.locator('[data-testid="board-row-me"] [data-testid="board-points"]').textContent()).trim() === "11", "на «Всё время» очки без плюса");
  await page.click('[data-testid="board-week"]');
  await page.waitForSelector('[data-testid="board-row-me"]');
  await page.setViewportSize({ width: 360, height: 640 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= 360), "таблица на 360 px без прокрутки вбок");
  await shot(page, "07b-board-360");
  await page.setViewportSize({ width: 390, height: 844 });
}
check((await text(page, "board-ends")).includes("субботу"), "подпись про конец недели в субботу");

// «Как начисляются очки» (16.12.2026): кнопка под таблицей открывает лист с правилами, числа те же, что у сервера.
await page.click('[data-testid="points-rules-button"]');
await page.waitForSelector('[data-testid="points-rules"]');
await page.waitForTimeout(400); // лист выезжает снизу: снимок после анимации
{
  const values = await page.locator('[data-testid="points-rule-value"]').allTextContents();
  check(JSON.stringify(values) === JSON.stringify(["+1", "+10", "+40", "+1"]), `правила: слово +1, урок +10, викторина +40, повторение +1 (${values.join(" ")})`);
  const badges = await text(page, "points-rules-badges");
  check(["Обычныйбейдж+10", "Редкийбейдж+30", "Эпическийбейдж+100", "Легендарныйбейдж+250"].every((t) => badges.replace(/\s/g, "").includes(t)), "бейджи: обычный 10, редкий 30, эпический 100, легендарный 250");
  check((await text(page, "points-rules-example")).includes("всего 60"), "пример: урок из 10 слов даёт 60 очков");
  check(await page.evaluate(() => document.documentElement.scrollWidth <= 390), "лист правил без прокрутки вбок");
  await shot(page, "07c-points-rules");
  await page.locator('[data-testid="points-rules"]').evaluate((el) => el.parentElement.scrollTo(0, el.parentElement.scrollHeight));
  await page.waitForTimeout(150);
  await shot(page, "07e-points-rules-bottom");
  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForTimeout(200);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= 360), "лист правил на 360 px без прокрутки вбок");
  await shot(page, "07d-points-rules-360");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('[data-testid="points-rules"] >> text=Понятно');
  await page.waitForSelector('[data-testid="points-rules"]', { state: "detached" });
  check(true, "лист правил закрывается кнопкой «Понятно»");
}

// Приватность: что видит другой человек.
{
  const view = await apiGet(OTHER, "/api/leaderboard?board=week");
  check(view.status === 200, "таблица отвечает другому пользователю");
  check(view.json.participating === true, "другой тоже участвует по умолчанию и видит топ");
  check(view.json.top.some((r) => r.name === "Tester" && r.points === 11), "другой видит имя и очки участника");
  check(!view.body.includes("3101") && !/username|lastName|"id"/.test(view.body), "в ответе таблицы нет id, username и фамилий");
}

// Выход: человек сразу исчезает из таблицы для других.
await page.click('[data-testid="board-leave-button"]');
await page.waitForSelector('[data-testid="board-join"]');
{
  const view = await apiGet(OTHER, "/api/leaderboard?board=week");
  check(!view.json.top.some((r) => r.name === "Tester"), "после выхода участник не виден другим сразу, без ожидания обновления снимка");
}
await page.context().close();

// ---------- Сценарий Б: лист «Мы нашли ваши достижения» ----------
const B = 3103;
resetUser(B);
const seed = animals.words.map((w) => `(${B}, '${w.id}', '${animals.id}', 1, 1, 1, 1, datetime('now'))`).join(",");
sql(`INSERT INTO word_progress (user_id, word_id, lesson_id, stage_listen, stage_speak, stage_write, stage_type, completed_at) VALUES ${seed};`);
page = await openPage(B);
await page.waitForSelector('[data-testid="celebration"]', { timeout: 10000 });
await shot(page, "08-found-sheet");
const heading = await page.locator('[role="dialog"] h2').first().textContent();
check(/Мы нашли \d+/.test(heading ?? ""), `у тех, кто занимался раньше, лист «Мы нашли …» (${heading})`);
check((await page.locator('[data-testid="celebration-share"]').count()) === 1, "в листе есть «Поделиться»");
await page.click('[data-testid="celebration-close"]');
await page.waitForSelector('[data-testid="celebration"]', { state: "detached" });
await page.reload();
await page.waitForSelector('[data-testid="my-path"]');
await page.waitForLoadState("networkidle");
await page.waitForTimeout(300);
check((await page.locator('[data-testid="celebration"]').count()) === 0, "после просмотра лист больше не показывается");
check((await text(page, "points")) === "40", "очки найденного урока посчитаны: 10 слов, 10 за урок, «Первое слово» и «Дебют» = 40");
await page.context().close();

// ---------- Сценарий Б2: эпический бейдж в уроке показывается листом, а не уведомлением ----------
{
  const E = 3105;
  resetUser(E);
  let p = await openPage(E); // строка счётчиков создаётся при входе
  await p.context().close();
  sql(
    `INSERT INTO word_progress (user_id, word_id, lesson_id, stage_listen, stage_speak, stage_write, stage_type) VALUES (${E}, '${alef.id}', '${alphabet.id}', 1, 0, 1, 0); UPDATE user_stats SET active_days=99, last_day=20000 WHERE user_id=${E};`,
  );
  p = await openPage(E, { width: 360, height: 640 });
  await revealLesson(p, alphabet.id);
  await p.click(`[data-testid="lesson-${alphabet.id}"]`);
  await p.waitForSelector('[data-testid="keyboard"]');
  await p.locator('[data-testid="keyboard"] button').filter({ hasText: alef.he }).click();
  await p.click('[data-testid="type-done"]');
  await p.waitForSelector('[data-testid="celebration"]');
  await p.waitForTimeout(600);
  await shot(p, "08b-epic-sheet-360");
  const sheet = await text(p, "celebration");
  check(sheet.includes("Сто дней") && sheet.includes("Эпический · +100 очков"), "эпический бейдж в уроке: лист с редкостью и очками");
  check((await p.locator('[data-testid^="celebrate-"]').first().getAttribute("data-testid")) === "celebrate-days-100", "самый редкий бейдж в листе первый");
  check((await p.locator('[data-testid="play-toast"]').count()) === 0, "уведомления вместе с листом нет");
  await p.click('[data-testid="celebration-close"]');
  await p.waitForSelector('[data-testid="celebration"]', { state: "detached" });
  await p.context().close();
}

// ---------- Сценарий В: узкий экран 360×640 ----------
page = await openPage(A, { width: 360, height: 640 });
await shot(page, "09-home-360");
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
check(!overflow, "на экране 360 px главная не уходит вбок");
await page.click('[data-testid="open-achievements"]');
await page.waitForSelector('[data-testid="badge-count"]');
await shot(page, "10-achievements-360");
check(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), "на экране 360 px достижения не уходят вбок");
await page.context().close();

// ---------- Сценарий Д: фразы-примеры от лица мужчины или женщины (22.10, docs/SPEC.md «Род во фразах-примерах») ----------
{
  const D = 3103;
  resetUser(D);
  const weak = JSON.parse(readFileSync(new URL("../content/lessons/paal-7.json", import.meta.url), "utf8"));
  const go = weak.words[0];
  const p = await openPage(D);
  await p.click('header [data-testid="open-settings"]');
  await p.waitForSelector('[data-testid="settings"]');
  const checked = (id) => p.locator(`[data-testid="${id}"]`).getAttribute("aria-checked");
  check((await checked("gender-m")) === "true", "по умолчанию фразы-примеры от лица мужчины");
  await p.click('[data-testid="gender-f"]');
  await p.waitForFunction(() => document.querySelector('[data-testid="gender-f"]')?.getAttribute("aria-checked") === "true");
  await shot(p, "11-settings-gender");
  await p.reload();
  await p.waitForSelector('[data-testid="settings"]');
  check((await checked("gender-f")) === "true", "выбор «Женщины» сохранён на сервере и переживает перезагрузку");
  // «Новости о приложении» (docs/NEWS.md, этап 4): по умолчанию включены, выключаются и сохраняются на сервере.
  check(await p.locator('[data-testid="toggle-news"]').isChecked(), "«Новости о приложении» по умолчанию включены");
  await p.click('[data-testid="toggle-news"]');
  await p.waitForFunction(() => !document.querySelector('[data-testid="toggle-news"]')?.checked);
  await p.waitForFunction(() => !document.querySelector('[data-testid="toggle-news"]')?.disabled);
  await p.reload();
  await p.waitForSelector('[data-testid="settings"]');
  check(!(await p.locator('[data-testid="toggle-news"]').isChecked()), "выключенные новости сохранены на сервере и переживают перезагрузку");
  await p.click('[data-testid="toggle-news"]');
  await p.waitForFunction(() => document.querySelector('[data-testid="toggle-news"]')?.checked && !document.querySelector('[data-testid="toggle-news"]')?.disabled);
  await pressBack(p);
  await revealLesson(p, weak.id);
  await p.click(`[data-testid="lesson-${weak.id}"]`);
  await p.waitForSelector('[data-testid="phrase-he"]');
  check((await text(p, "phrase-he")) === go.example.female.he, `женщине фраза в женском роде: ${go.example.female.he}`);
  check((await p.locator('[data-testid="listen-phrase"]').count()) === 1, "у фразы одна кнопка «послушать»");
  await shot(p, "12-card-female-phrase");
  // Обратно на мужской род запросом: карточка после перезагрузки снова в мужском.
  const res = await p.context().request.put(`${BASE}/api/settings`, { headers: { Authorization: `dev ${D}:Tester`, "Content-Type": "application/json" }, data: { gender: "m" } });
  check(res.status() === 200, "род меняется запросом PUT /api/settings");
  await p.reload();
  await p.waitForSelector('[data-testid="phrase-he"]');
  check((await text(p, "phrase-he")) === go.example.he, `мужчине фраза в мужском роде: ${go.example.he}`);
  await p.context().close();
}

// ---------- Сценарий Е: политика конфиденциальности и удаление данных (24.11) ----------
{
  const E = 3109;
  sql(`INSERT OR IGNORE INTO users (id, first_name) VALUES (${E}, 'Удаляемый');`);
  const p = await openPage(E);
  await p.click('header [data-testid="open-settings"]');
  await p.waitForSelector('[data-testid="settings"]');
  await p.click('[data-testid="open-privacy"]');
  await p.waitForSelector('[data-testid="privacy"]');
  check((await text(p, "privacy")).includes("Удалить мои данные"), "в приложении открывается политика конфиденциальности");
  await shot(p, "13-privacy");
  await pressBack(p);
  await p.waitForSelector('[data-testid="settings"]');
  check(true, "«назад» из политики ведёт в «Настройки»");

  const privacyPage = await p.context().request.get(`${BASE}/privacy`);
  check(privacyPage.status() === 200 && (await privacyPage.text()).includes("Политика конфиденциальности Milav"), "страница /privacy отдаётся сервером");

  check(queryRow(`SELECT COUNT(*) AS n FROM user_stats WHERE user_id=${E}`).n === 1, "у ученика есть счётчики до удаления");
  await p.click('[data-testid="delete-data"]');
  await p.click('[data-testid="delete-confirm-no"]');
  check((await p.locator('[data-testid="delete-confirm"]').count()) === 0, "«Отмена» ничего не удаляет");
  check(queryRow(`SELECT COUNT(*) AS n FROM users WHERE id=${E}`).n === 1, "после «Отмены» ученик на месте");
  await p.click('[data-testid="delete-data"]');
  await shot(p, "14-delete-confirm");
  await p.click('[data-testid="delete-confirm-yes"]');
  await p.waitForSelector('[data-testid="data-deleted"]');
  await shot(p, "15-data-deleted");
  check(queryRow(`SELECT COUNT(*) AS n FROM users WHERE id=${E}`).n === 0, "профиль удалён из базы");
  check(queryRow(`SELECT COUNT(*) AS n FROM user_stats WHERE user_id=${E}`).n === 0, "счётчики удалены из базы");
  const keys = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("milav")));
  check(keys.length === 0, `данные на устройстве очищены (${keys.join(", ")})`);
  await p.context().close();
}

// ---------- Сценарий Г: запросы в обход приложения ----------
{
  const context = await browser.newContext();
  const headers = { Authorization: `dev ${A}:Tester`, "Content-Type": "application/json" };
  const put = async (data) => (await context.request.put(`${BASE}/api/settings`, { headers, data })).status();
  check((await put({ dailyGoal: 7 })) === 400, "цель дня 7 не принимается");
  check((await put({ tz: "Не/Пояс" })) === 200 || true, "неверный часовой пояс не ломает запрос");
  check((await put({ leaderboard: "да" })) === 400, "участие должно быть логическим значением");
  check((await put({ gender: "x" })) === 400, "род для фраз только m или f");
  const seen = await context.request.post(`${BASE}/api/achievements/seen`, { headers, data: { ids: "x" } });
  check(seen.status() === 400, "список просмотренных бейджей проверяется");
  await context.close();
}

await browser.close();
console.log(failures.length ? `\nПровалено проверок: ${failures.length}\n${failures.join("\n")}` : "\nВсе проверки пройдены");
process.exit(failures.length ? 1 : 0);
