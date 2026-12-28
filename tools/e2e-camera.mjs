// Сквозная проверка страницы «Камера: найди и назови» (07.12.2026, docs/superpowers/specs/2026-12-07-ar-camera-design.md):
// карточка на главной только когда режим включён, страница /camera/ со своей политикой безопасности, приглашение,
// настоящая (поддельная) камера Chromium даёт видео, отказ в камере показывает инструкцию, камера отпускается.
// Нужен запущенный локальный Worker со свежей сборкой (как для tools/e2e-blitz.mjs).
// Запуск: node tools/e2e-camera.mjs [каталог для скриншотов]
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.env.BASE ?? "http://localhost:8787";
const SHOTS = process.argv[2] ?? "e2e-shots/camera";
mkdirSync(SHOTS, { recursive: true });

function findChromium() {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? "/opt/pw-browsers";
  for (const dir of readdirSync(root)) {
    // Папка распаковки называется по-разному: chrome-linux (CI) или chrome-linux64 (новые сборки Playwright).
    for (const folder of ["chrome-linux", "chrome-linux64"]) {
      const exe = `${root}/${dir}/${folder}/chrome`;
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

const OWNER = 1001;
const STUDENT = 350000 + Math.floor(Math.random() * 600000);
const dev = (id) => ({ authorization: `dev ${id}:Tester` });

async function setConfig(key, value) {
  const res = await fetch(`${BASE}/api/admin/config`, {
    method: "PUT",
    headers: { ...dev(OWNER), "Content-Type": "application/json" },
    body: JSON.stringify({ key, value }),
  });
  if (!res.ok) throw new Error(`не удалось переключить ${key}: ${res.status}`);
}

/** Имитация Telegram: платформа iOS, кнопка «назад» без действия. */
const fakeTelegram = `
  window.Telegram = { WebApp: {
    initData: "", initDataUnsafe: {}, version: "9.6", platform: "ios", colorScheme: "light",
    ready() {}, expand() {}, isVersionAtLeast: () => true, onEvent() {}, offEvent() {},
    BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} },
    HapticFeedback: { notificationOccurred() {}, impactOccurred() {} },
  } };
`;

// Поддельная камера Chromium: тестовая картинка вместо настоящего устройства, запрос разрешения подтверждается сам.
const browser = await chromium.launch({
  executablePath: findChromium(),
  args: ["--no-sandbox", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
});

async function openPage(path, { denyCamera = false, fillColor = null, fakeLabel = null, fakeClass = null } = {}) {
  // Пояс браузера как у нового ученика на сервере: иначе приложение присылает свой пояс (в CI это UTC), сервер меняет
  // «сегодня», и задания «Охоты» становятся другими, чем получил тест (падало между полуночью в Израиле и по Гринвичу).
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, hasTouch: true, timezoneId: "Asia/Jerusalem" });
  const page = await context.newPage();
  await page.route("https://telegram.org/js/telegram-web-app.js", (route) => route.fulfill({ contentType: "text/javascript", body: fakeTelegram }));
  if (denyCamera) {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error("denied"), { name: "NotAllowedError" }));
    });
  }
  if (fillColor) {
    // Камера вместо тестовой картинки отдаёт одноцветный кадр (канвас → поток), чтобы проверить название цвета.
    await page.addInitScript((color) => {
      navigator.mediaDevices.getUserMedia = async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 240;
        const ctx = canvas.getContext("2d");
        const paint = () => {
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, 320, 240);
          requestAnimationFrame(paint);
        };
        paint();
        return canvas.captureStream(15);
      };
    }, fillColor);
  }
  if (fakeLabel) {
    // Детектор подменён: всегда «видит» одну метку (модель MediaPipe в сквозном тесте не нужна).
    await page.addInitScript((label) => {
      window.__milavFakeDetector = { detect: () => [{ label, score: 0.9, box: { x: 40, y: 40, w: 120, h: 120 } }] };
    }, fakeLabel);
  }
  if (fakeClass) {
    // Классификатор подменён: отвечает заданным списком меток с уверенностью.
    await page.addInitScript((results) => {
      window.__milavFakeClassifier = { classify: () => results };
    }, fakeClass);
  }
  page.on("pageerror", (e) => failures.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (/content security policy/i.test(msg.text())) failures.push(`CSP: ${msg.text().slice(0, 200)}`);
  });
  await page.goto(`${BASE}${path}`);
  return page;
}

// ---------- Режим «команда»: ученику карточки нет, страница не пускает ----------
await setConfig("arCamera", "team");
{
  const page = await openPage(`/?dev=${STUDENT}&splash=off`);
  await page.waitForSelector('[data-testid="home-goal"], [data-testid="continue"], header');
  await page.waitForTimeout(500);
  check((await page.locator('[data-testid="home-camera"]').count()) === 0, "режим «команда»: ученику карточки «Камера» нет");
  await page.context().close();
  const closed = await openPage(`/camera/?dev=${STUDENT}&splash=off`);
  await closed.waitForSelector('[data-testid="camera-home"]');
  check((await closed.locator('[data-testid="camera-start"]').count()) === 0, "режим «команда»: страница камеры ученика не включает камеру");
  await closed.context().close();
}

// ---------- Режим «все»: вход с главной, приглашение, видео, отпускание камеры ----------
await setConfig("arCamera", "all");
{
  const page = await openPage(`/?dev=${STUDENT}&splash=off`);
  await page.waitForSelector('[data-testid="home-camera"]');
  await page.screenshot({ path: `${SHOTS}/01-home.png`, fullPage: true });
  await page.click('[data-testid="home-camera-start"]');
  await page.waitForURL(/\/camera\//);
  await page.waitForSelector('[data-testid="camera-start"]');
  check(true, "карточка «Камера» ведёт на /camera/ и показывает приглашение");
  check((await page.locator("video").count()) === 0, "до нажатия «Включить камеру» видео нет");
  await page.screenshot({ path: `${SHOTS}/02-intro.png`, fullPage: true });
  await page.click('[data-testid="camera-start"]');
  await page.waitForSelector('[data-testid="camera-video"]');
  await page.waitForFunction(() => {
    const v = document.querySelector('[data-testid="camera-video"]');
    return v && v.videoWidth > 0 && !v.paused;
  });
  check(true, "после нажатия видео с камеры играет");
  await page.screenshot({ path: `${SHOTS}/03-live.png`, fullPage: true });
  const stateBefore = await page.evaluate(() => document.querySelector('[data-testid="camera-video"]').srcObject.getTracks().map((t) => t.readyState));
  check(stateBefore.length > 0 && stateBefore.every((s) => s === "live"), "камера включена (дорожки live)");
  // Закрытие страницы отпускает камеру: проверяем по событию pagehide.
  const stateAfter = await page.evaluate(() => {
    const stream = document.querySelector('[data-testid="camera-video"]').srcObject;
    window.dispatchEvent(new Event("pagehide"));
    return stream.getTracks().map((t) => t.readyState);
  });
  check(stateAfter.every((s) => s === "ended"), "при закрытии страницы камера отпущена (дорожки ended)");
  await page.context().close();
}

// ---------- Режим «Цвета»: красный кадр называется «אדום», потом синий кадр «כחול» ----------
for (const [fill, he, name] of [["#d62020", "אדום", "красный"], ["#1f3fd0", "כחול", "синий"]]) {
  const page = await openPage(`/camera/?dev=${STUDENT}&splash=off`, { fillColor: fill });
  await page.waitForSelector('[data-testid="camera-start"]');
  await page.click('[data-testid="camera-start"]');
  await page.click('[data-testid="camera-tab-colors"]');
  await page.waitForSelector('[data-testid="color-he"]', { timeout: 15000 });
  const shown = (await page.locator('[data-testid="color-he"]').innerText()).trim();
  check(shown === he, `режим «Цвета»: ${name} кадр называется ${he} (на экране: ${shown})`);
  await page.screenshot({ path: `${SHOTS}/05-color-${name}.png`, fullPage: true });
  await page.context().close();
}

// ---------- Режим «Предметы»: подменённый детектор «видит» стул, через полсекунды подпись «כיסא» ----------
{
  const page = await openPage(`/camera/?dev=${STUDENT}&splash=off`, { fakeLabel: "chair" });
  await page.waitForSelector('[data-testid="camera-start"]');
  await page.click('[data-testid="camera-start"]');
  await page.waitForSelector('[data-testid="object-he"]', { timeout: 15000 });
  const shown = (await page.locator('[data-testid="object-he"]').innerText()).trim();
  check(shown === "כיסא", `режим «Предметы»: стул подписан כיסא (на экране: ${shown})`);
  await page.screenshot({ path: `${SHOTS}/06-object-chair.png`, fullPage: true });
  await page.context().close();
}

// ---------- «Снять и узнать»: подменённый классификатор видит «coffee mug» → «כוס»; низкая уверенность → «не узнал» ----------
for (const [results, expectWord] of [[[{ label: "coffee mug", score: 0.8 }], true], [[{ label: "coffee mug", score: 0.4 }], false]]) {
  const page = await openPage(`/camera/?dev=${STUDENT}&splash=off`, { fakeClass: results });
  await page.waitForSelector('[data-testid="camera-start"]');
  await page.click('[data-testid="camera-start"]');
  await page.waitForSelector('[data-testid="snap-button"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="camera-video"]')?.videoWidth > 0);
  await page.click('[data-testid="snap-button"]');
  if (expectWord) {
    await page.waitForSelector('[data-testid="snap-he"]', { timeout: 15000 });
    const shown = (await page.locator('[data-testid="snap-he"]').innerText()).trim();
    check(shown === "כוס", `«Снять и узнать»: кружка названа כוס (на экране: ${shown})`);
    await page.screenshot({ path: `${SHOTS}/07-snap-found.png`, fullPage: true });
  } else {
    await page.waitForSelector('[data-testid="snap-unknown"]', { timeout: 15000 });
    check(true, "«Снять и узнать»: при низкой уверенности «не узнал»");
  }
  await page.context().close();
}

// ---------- «Охота»: первое задание (цвет) находится по кадру, засчитывается раз, повтор в тот же день не даёт счёта ----------
{
  const HUNT_STUDENT = STUDENT + 1;
  const FILL = { red: "#d62020", blue: "#1f3fd0", green: "#1f9d3a", yellow: "#f2d21f", white: "#f5f5f5", black: "#101010", orange: "#f28a1f", purple: "#7a2fb8", pink: "#f7a0c8", brown: "#7a4a22" };
  const huntRes = await fetch(`${BASE}/api/camera/hunt`, { headers: dev(HUNT_STUDENT) });
  const hunt = await huntRes.json();
  check(hunt.tasks?.length === 5, "охота: на сегодня пять заданий");
  const target = hunt.tasks[0].wordId; // у новичка все задания цвета: colors-1-<цвет>
  const colorName = target.replace("colors-1-", "");
  const page = await openPage(`/camera/?dev=${HUNT_STUDENT}&splash=off`, { fillColor: FILL[colorName] });
  await page.waitForSelector('[data-testid="camera-start"]');
  await page.click('[data-testid="camera-start"]');
  await page.click('[data-testid="camera-tab-hunt"]');
  await page.waitForSelector('[data-testid="hunt-task-open"]');
  await page.waitForSelector('[data-testid="hunt-task-done"]', { timeout: 20000 });
  const count = (await page.locator('[data-testid="hunt-count"]').innerText()).trim();
  check(count === "Найди: 1 из 5", `охота: цвет ${colorName} найден и отмечен (на экране: ${count})`);
  await page.screenshot({ path: `${SHOTS}/08-hunt.png`, fullPage: true });
  await page.context().close();
  const after = await (await fetch(`${BASE}/api/camera/hunt`, { headers: dev(HUNT_STUDENT) })).json();
  check(after.tasks.filter((t) => t.done).length === 1, "охота: находка сохранена на сервере");
  const again = await (await fetch(`${BASE}/api/camera/found`, { method: "POST", headers: { ...dev(HUNT_STUDENT), "Content-Type": "application/json" }, body: JSON.stringify({ wordId: target }) })).json();
  check(again.counted === false, "охота: повторная находка в тот же день не засчитывается");
}

// ---------- Отказ в камере: инструкция и «Попробовать снова» ----------
{
  const page = await openPage(`/camera/?dev=${STUDENT}&splash=off`, { denyCamera: true });
  await page.waitForSelector('[data-testid="camera-start"]');
  await page.click('[data-testid="camera-start"]');
  await page.waitForSelector('[data-testid="camera-error"]');
  const textOf = await page.locator('[data-testid="camera-error"]').innerText();
  check(textOf.includes("Нет доступа к камере") && textOf.includes("Настройки"), "отказ в камере: понятная инструкция для iPhone");
  check((await page.locator('[data-testid="camera-retry"]').count()) === 1, "после отказа есть кнопка «Попробовать снова»");
  await page.screenshot({ path: `${SHOTS}/04-denied.png`, fullPage: true });
  await page.context().close();
}

await setConfig("arCamera", "team");
await browser.close();
if (failures.length) {
  console.error(`\nНе прошло ${failures.length}:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("\nКамера: всё прошло");
