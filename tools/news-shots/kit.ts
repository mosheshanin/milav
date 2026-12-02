// Набор для съёмки новинок «Что нового» (docs/NEWS.md, этап 2): браузер на размере телефона, демо-ученица с прогрессом,
// кружок на месте касания, скриншоты и видео в настоящем разрешении (×2), почерк владельца для «Пиши», микрофон.
// Нужен запущенный локальный Worker со свежей сборкой, как для сквозных тестов (docs/DEPLOY.md, «Сквозные тесты»).
// Снимаем только локальную копию: в кадр не попадают настоящие ученики.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type BrowserContext, type CDPSession, type Page } from "playwright-core";
import { LEADERBOARD_TZ, localEpochDay, weekIndex, type NewsMediaFile } from "@milav/shared";
// @ts-expect-error: модуль на JS без типов (общий со сквозными тестами).
import { sql } from "../e2e-db.mjs";

const ROOT = new URL("../../", import.meta.url).pathname;
export const BASE = process.env.BASE ?? "http://localhost:8787";

/** Демо-ученица: от её лица снимаются все сцены. */
export const DEMO = { id: 9101, name: "Аня" };
/** Соседи по таблице лидеров: вымышленные имена, только для снимков. */
const NEIGHBORS: [id: number, name: string, weekPoints: number, words: number, passed: number][] = [
  [9111, "Марина", 64, 310, 31],
  [9112, "Давид", 51, 240, 22],
  [9113, "Ольга", 38, 190, 18],
  [9114, "Илья", 27, 120, 11],
  [9115, "Светлана", 19, 95, 9],
  [9116, "Михаил", 12, 60, 6],
];

export interface Lesson {
  id: string;
  section: string;
  topic: string;
  title: string;
  free?: boolean;
  words?: { id: string; he: string; book?: boolean; image?: string; verb?: unknown }[];
  letters?: { id: string; he: string }[];
}

export const lessons: Lesson[] = readdirSync(join(ROOT, "content/lessons"))
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(join(ROOT, "content/lessons", f), "utf8")) as Lesson);

export function lesson(id: string): Lesson {
  const found = lessons.find((l) => l.id === id);
  if (!found) throw new Error(`нет урока ${id}`);
  return found;
}
export const itemsOf = (l: Lesson) => (l.words ?? l.letters ?? []) as { id: string; he: string }[];
export const alphabetLessons = () => lessons.filter((l) => l.section === "alphabet").sort((a, b) => a.id.localeCompare(b.id));

/** Рисунки владельца (data/handwriting/own-strokes.json): живой почерк для этапа «Пиши». */
const ownStrokes = JSON.parse(readFileSync(join(ROOT, "data/handwriting/own-strokes.json"), "utf8")) as {
  letter: string;
  slot: number;
  strokes: { x: number; y: number }[][];
}[];

function findChromium(): string {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? "/opt/pw-browsers";
  for (const dir of readdirSync(root)) {
    if (!dir.startsWith("chromium-")) continue;
    for (const sub of ["chrome-linux", "chrome-linux64"]) {
      const exe = join(root, dir, sub, "chrome");
      if (existsSync(exe)) return exe;
    }
  }
  throw new Error(`Chromium не найден в ${root} (npx playwright-core install chromium)`);
}

export function ffmpegAvailable(): boolean {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

// ---------- Демо-мир в локальной базе ----------

const q = (s: string) => s.replaceAll("'", "''");

/** Чистая демо-ученица: прогресса нет, настройки по умолчанию, соседи по таблице на месте. */
export function resetDemo(): void {
  const ids = [DEMO.id, ...NEIGHBORS.map((n) => n[0])].join(",");
  sql(
    [
      `DELETE FROM word_progress WHERE user_id IN (${ids})`,
      `DELETE FROM lesson_passed WHERE user_id IN (${ids})`,
      `DELETE FROM quiz_attempts WHERE user_id IN (${ids})`,
      `DELETE FROM quiz_sessions WHERE user_id IN (${ids})`,
      `DELETE FROM user_badges WHERE user_id IN (${ids})`,
      `DELETE FROM user_stats WHERE user_id IN (${ids})`,
      `DELETE FROM rate_limits WHERE user_id IN (${ids})`,
      `DELETE FROM repeat_state WHERE user_id IN (${ids})`,
      `DELETE FROM board_snapshots`,
      `INSERT OR IGNORE INTO users (id, first_name) VALUES (${DEMO.id}, '${q(DEMO.name)}')`,
      `UPDATE users SET first_name = '${q(DEMO.name)}' WHERE id = ${DEMO.id}`,
    ].join(";\n") + ";",
  );
  const week = weekIndex(localEpochDay(LEADERBOARD_TZ, Date.now()));
  const now = Math.floor(Date.now() / 1000);
  sql(
    NEIGHBORS.map(
      ([id, name, weekPoints, words, passed]) =>
        `INSERT OR IGNORE INTO users (id, first_name) VALUES (${id}, '${q(name)}');
         INSERT INTO user_stats (user_id, words_done, passed_lessons, lb_optin, lb_week_idx, lb_week_points, lb_updated_at, created_at)
         VALUES (${id}, ${words}, ${passed}, 1, ${week}, ${weekPoints}, ${now - id}, ${now});`,
    ).join("\n"),
  );
}

/** Слова уроков пройдены по этапам (по умолчанию все четыре). Статистика ученицы пересчитается при входе. */
export function learn(lessonIds: string[], stages: Partial<Record<"listen" | "speak" | "write" | "type", boolean>> = {}): void {
  const s = { listen: true, speak: true, write: true, type: true, ...stages };
  const rows = lessonIds.flatMap((id) => {
    const l = lesson(id);
    const speak = l.section === "alphabet" ? 0 : s.speak ? 1 : 0;
    const done = s.listen && s.write && s.type && (l.section === "alphabet" || s.speak);
    return itemsOf(l).map(
      (w) =>
        `(${DEMO.id}, '${w.id}', '${l.id}', ${s.listen ? 1 : 0}, ${speak}, ${s.write ? 1 : 0}, ${s.type ? 1 : 0}, ${done ? "datetime('now')" : "NULL"})`,
    );
  });
  if (rows.length === 0) return;
  sql(
    `INSERT OR REPLACE INTO word_progress (user_id, word_id, lesson_id, stage_listen, stage_speak, stage_write, stage_type, completed_at) VALUES ${rows.join(",")};
     DELETE FROM user_stats WHERE user_id = ${DEMO.id};`,
  );
}

/** Одно слово пройдено частично (для сцены «этап урока»). */
export function learnWord(lessonId: string, wordId: string, stages: { listen?: boolean; speak?: boolean; write?: boolean; type?: boolean }): void {
  const b = (v?: boolean) => (v ? 1 : 0);
  sql(
    `INSERT OR REPLACE INTO word_progress (user_id, word_id, lesson_id, stage_listen, stage_speak, stage_write, stage_type, completed_at)
     VALUES (${DEMO.id}, '${wordId}', '${lessonId}', ${b(stages.listen)}, ${b(stages.speak)}, ${b(stages.write)}, ${b(stages.type)}, NULL);
     DELETE FROM user_stats WHERE user_id = ${DEMO.id};`,
  );
}

/** Уроки сданы (викторина пройдена). */
export function pass(lessonIds: string[]): void {
  if (lessonIds.length === 0) return;
  sql(
    `INSERT OR IGNORE INTO lesson_passed (user_id, lesson_id) VALUES ${lessonIds.map((id) => `(${DEMO.id}, '${id}')`).join(",")};
     DELETE FROM user_stats WHERE user_id = ${DEMO.id};`,
  );
}

/** Бейдж уже получен и поздравление просмотрено. */
export function badge(id: string): void {
  sql(`INSERT OR REPLACE INTO user_badges (user_id, badge_id, earned_at, retro, seen) VALUES (${DEMO.id}, '${id}', ${Math.floor(Date.now() / 1000)}, 0, 1);`);
}

// ---------- Сцена: браузер, касания, кадры ----------

export interface OpenOptions {
  /** Путь и параметры после адреса (по умолчанию главная). */
  query?: string;
  theme?: "light" | "dark";
  palette?: string;
  /** Микрофон, который «слышит» голос (для сцены «Говори»). */
  mic?: boolean;
  viewport?: { width: number; height: number };
}

export interface Shot {
  name: string;
  kind: "photo" | "video";
}

export class Kit {
  private browser!: Browser;
  private context: BrowserContext | null = null;
  page!: Page;
  private cdp: CDPSession | null = null;
  private frames: { data: string; t: number }[] = [];
  private shotNo = 0;
  readonly files: NewsMediaFile[] = [];

  constructor(
    readonly newsId: string,
    private readonly outDir: string,
  ) {}

  async start(): Promise<void> {
    this.browser = await chromium.launch({ executablePath: findChromium(), args: ["--no-sandbox"] });
    rmSync(this.outDir, { recursive: true, force: true });
    mkdirSync(this.outDir, { recursive: true });
  }

  async close(): Promise<void> {
    await this.context?.close();
    await this.browser.close();
  }

  /** Новая вкладка от лица демо-ученицы. Прежняя закрывается. */
  async open(opts: OpenOptions = {}): Promise<Page> {
    await this.context?.close();
    const viewport = opts.viewport ?? { width: 390, height: 844 };
    this.context = await this.browser.newContext({ viewport, deviceScaleFactor: 2, timezoneId: "Asia/Jerusalem", locale: "ru-RU" });
    await this.context.route("https://telegram.org/**", (r) => r.abort());
    const page = await this.context.newPage();
    await page.addInitScript(
      ({ theme, palette, mic }) => {
        try {
          localStorage.setItem("milav:theme", theme);
          if (palette) localStorage.setItem("milav:palette", palette);
          else localStorage.removeItem("milav:palette");
        } catch {
          // Хранилище недоступно: тема по умолчанию.
        }
        window.speechSynthesis.speak = (u: SpeechSynthesisUtterance) => setTimeout(() => u.onend?.(new Event("end") as SpeechSynthesisEvent), 20);
        const back = {
          handlers: [] as (() => void)[],
          show() {},
          hide() {},
          onClick(f: () => void) {
            this.handlers.push(f);
          },
          offClick(f: () => void) {
            this.handlers = this.handlers.filter((x) => x !== f);
          },
        };
        (window as unknown as { __tg: unknown }).__tg = { back };
        (window as unknown as { Telegram: unknown }).Telegram = {
          WebApp: {
            initData: "",
            ready() {},
            expand() {},
            BackButton: back,
            HapticFeedback: { notificationOccurred() {}, impactOccurred() {}, selectionChanged() {} },
            openTelegramLink() {},
            showConfirm(_m: string, cb: (ok: boolean) => void) {
              cb(true);
            },
            enableClosingConfirmation() {},
            disableClosingConfirmation() {},
          },
        };
        if (mic) {
          // Микрофон с ровным тоном: громкий, приложение считает его голосом и отправляет запись.
          navigator.mediaDevices.getUserMedia = async () => {
            const ac = new AudioContext();
            const osc = ac.createOscillator();
            const gain = ac.createGain();
            gain.gain.value = 0.3;
            const dest = ac.createMediaStreamDestination();
            osc.connect(gain).connect(dest);
            osc.start();
            return dest.stream;
          };
        }
        // Кружок касания: в кадре видно, куда нажали.
        addEventListener(
          "pointerdown",
          (e) => {
            if (!(e as PointerEvent).isPrimary || (e.target as HTMLElement)?.closest?.('[data-testid="draw-canvas"]')) return;
            const d = document.createElement("div");
            d.style.cssText = `position:fixed;left:${e.clientX - 22}px;top:${e.clientY - 22}px;width:44px;height:44px;border-radius:50%;background:rgba(120,120,120,.35);border:2px solid rgba(255,255,255,.85);pointer-events:none;z-index:99999;transition:transform .45s,opacity .45s`;
            document.body.appendChild(d);
            requestAnimationFrame(() => {
              d.style.transform = "scale(1.6)";
              d.style.opacity = "0";
            });
            setTimeout(() => d.remove(), 500);
          },
          true,
        );
      },
      { theme: opts.theme ?? "light", palette: opts.palette ?? null, mic: !!opts.mic },
    );
    const sep = opts.query?.includes("?") ? "&" : "?";
    await page.goto(`${BASE}/${opts.query ?? ""}${sep}dev=${DEMO.id}&devname=${encodeURIComponent(DEMO.name)}${opts.query?.includes("splash=") ? "" : "&splash=off"}`);
    this.page = page;
    return page;
  }

  /** Ждёт главную и закрывает лист «Мы нашли ваши достижения» (он появляется после прогресса, записанного в базу). */
  async home(): Promise<void> {
    await this.page.waitForSelector('[data-testid="my-path"]', { timeout: 20000 });
    await this.page.waitForLoadState("networkidle");
    await this.wait(300);
    for (let i = 0; i < 3 && (await this.page.locator('[data-testid="celebration"]').count()); i++) {
      await this.page.click('[data-testid="celebration-close"]');
      await this.page.waitForSelector('[data-testid="celebration"]', { state: "detached" }).catch(() => {});
      await this.wait(200);
    }
    await this.settle();
  }

  wait(ms: number): Promise<void> {
    return this.page.waitForTimeout(ms);
  }

  /** Сеть затихла и картинки догрузились. */
  async settle(): Promise<void> {
    await this.page.waitForLoadState("networkidle").catch(() => {});
    await this.page.evaluate(() => Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => (i.onload = i.onerror = r)))));
    await this.wait(250);
  }

  /** Нажатие пальцем: кружок на месте касания, как у живого человека. */
  async tap(selector: string): Promise<void> {
    const el = this.page.locator(selector).first();
    await el.scrollIntoViewIfNeeded();
    const box = await el.boundingBox();
    if (!box) throw new Error(`не видно ${selector}`);
    await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await this.page.mouse.down();
    await this.wait(90);
    await this.page.mouse.up();
  }

  /** «Назад» Telegram. */
  async back(): Promise<void> {
    await this.page.evaluate(() => (window as unknown as { __tg: { back: { handlers: (() => void)[] } } }).__tg.back.handlers.forEach((h) => h()));
  }

  /** Плавно прокручивает так, чтобы элемент оказался на `at` высоты экрана (0 — верх, 0.5 — середина). */
  async scrollTo(selector: string, at = 0.3): Promise<void> {
    await this.page.evaluate(
      ({ selector, at }) => {
        const el = document.querySelector(selector);
        if (!el) throw new Error(`нет ${selector}`);
        const top = el.getBoundingClientRect().top + window.scrollY - window.innerHeight * at;
        window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      },
      { selector, at },
    );
    await this.wait(700);
  }

  async scrollTop(): Promise<void> {
    await this.page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    await this.wait(600);
  }

  /** Раскрывает раздел и тему урока на главной. */
  async revealLesson(lessonId: string): Promise<void> {
    const toggle = `[data-lessons~="${lessonId}"]`;
    await this.page.waitForSelector(toggle);
    for (let i = 0; i < 3; i++) {
      const closed = this.page.locator(`${toggle}[aria-expanded="false"]`).first();
      if ((await closed.count()) === 0) break;
      await closed.scrollIntoViewIfNeeded();
      await closed.click();
      await this.wait(250);
    }
    await this.page.waitForSelector(`[data-testid="lesson-${lessonId}"]`);
  }

  /** Открывает урок с главной. */
  async openLesson(lessonId: string): Promise<void> {
    await this.revealLesson(lessonId);
    await this.tap(`[data-testid="lesson-${lessonId}"]`);
    await this.page.waitForSelector('[data-testid^="tab-"]', { timeout: 15000 });
    await this.settle();
  }

  /** Скриншот экрана телефона: `01-<name>.png`. */
  async shot(name: string): Promise<void> {
    await this.settle();
    const file = this.fileName(name, "png");
    await this.page.screenshot({ path: join(this.outDir, file) });
    this.record(file, "photo");
  }

  /** Начало видео: кадры в настоящем разрешении через CDP (у recordVideo Playwright кадры мутные, в CSS-пикселях). */
  async startVideo(): Promise<void> {
    if (!ffmpegAvailable()) throw new Error("для видео нужен ffmpeg");
    this.frames = [];
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on("Page.screencastFrame", (f: { data: string; sessionId: number; metadata: { timestamp: number } }) => {
      this.frames.push({ data: f.data, t: f.metadata.timestamp });
      void this.cdp?.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
    });
    const vp = this.page.viewportSize()!;
    await this.cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: vp.width * 2, maxHeight: vp.height * 2, everyNthFrame: 1 });
  }

  /** Конец видео: mp4 H.264 без звука (в Telegram играет как анимация). */
  async stopVideo(name: string): Promise<void> {
    if (!this.cdp) throw new Error("видео не начато");
    await this.wait(400);
    await this.cdp.send("Page.stopScreencast");
    await this.cdp.detach().catch(() => {});
    this.cdp = null;
    const tmp = join(this.outDir, ".frames");
    mkdirSync(tmp, { recursive: true });
    const lines: string[] = [];
    this.frames.forEach((f, i) => {
      const frame = `f${String(i).padStart(5, "0")}.jpg`;
      writeFileSync(join(tmp, frame), Buffer.from(f.data, "base64"));
      const next = this.frames[i + 1]?.t ?? f.t + 0.5;
      lines.push(`file '${frame}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`);
    });
    if (this.frames.length === 0) throw new Error("в видео нет кадров");
    lines.push(`file 'f${String(this.frames.length - 1).padStart(5, "0")}.jpg'`);
    writeFileSync(join(tmp, "frames.txt"), lines.join("\n") + "\n");
    const vp = this.page.viewportSize()!;
    const file = this.fileName(name, "mp4");
    execFileSync(
      "ffmpeg",
      ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", join(tmp, "frames.txt"),
        "-vf", `fps=30,scale=${vp.width * 2}:${vp.height * 2}:flags=lanczos,format=yuv420p`,
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-movflags", "+faststart", "-an", join(this.outDir, file)],
      { stdio: "inherit" },
    );
    rmSync(tmp, { recursive: true, force: true });
    this.record(file, "video", { width: vp.width * 2, height: vp.height * 2 });
  }

  /** Рисует букву почерком владельца в поле «Пиши» (непрерывные штрихи, как пальцем). */
  async drawLetter(letter: string, slot = 0): Promise<void> {
    const sample = ownStrokes.find((s) => s.letter === letter && s.slot === slot) ?? ownStrokes.find((s) => s.letter === letter);
    if (!sample) throw new Error(`нет рисунка владельца для ${letter}`);
    const box = await this.page.locator('[data-testid="draw-canvas"]').boundingBox();
    if (!box) throw new Error("нет поля для письма");
    const pts = sample.strokes.flat();
    const [minX, maxX] = [Math.min(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.x))];
    const [minY, maxY] = [Math.min(...pts.map((p) => p.y)), Math.max(...pts.map((p) => p.y))];
    const scale = Math.min((box.width * 0.55) / Math.max(1, maxX - minX), (box.height * 0.55) / Math.max(1, maxY - minY));
    const ox = box.x + box.width / 2 - ((minX + maxX) / 2) * scale;
    const oy = box.y + box.height / 2 - ((minY + maxY) / 2) * scale;
    for (const stroke of sample.strokes) {
      const step = Math.max(1, Math.floor(stroke.length / 40));
      await this.page.mouse.move(ox + stroke[0]!.x * scale, oy + stroke[0]!.y * scale);
      await this.page.mouse.down();
      for (let i = step; i < stroke.length; i += step) await this.page.mouse.move(ox + stroke[i]!.x * scale, oy + stroke[i]!.y * scale);
      const last = stroke[stroke.length - 1]!;
      await this.page.mouse.move(ox + last.x * scale, oy + last.y * scale);
      await this.page.mouse.up();
    }
  }

  /** «Говори»: распознавателя в локальной среде нет, поэтому ответ сервера подменяется засчитанным словом. */
  async acceptSpeech(word: { id: string; he: string }): Promise<void> {
    await this.page.route("**/api/speech/check**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          heard: word.he,
          match: true,
          progress: { wordId: word.id, listen: true, speak: true, write: false, type: false, completed: false },
          pointsAwarded: 0,
        }),
      }),
    );
  }

  private fileName(name: string, ext: string): string {
    this.shotNo += 1;
    return `${String(this.shotNo).padStart(2, "0")}-${name}.${ext}`;
  }

  private record(file: string, kind: "photo" | "video", size?: { width: number; height: number }): void {
    const path = join(this.outDir, file);
    const bytes = statSync(path).size;
    const dims = size ?? pngSize(readFileSync(path));
    this.files.push({ file: `news/${this.newsId}/${file}`, kind, width: dims.width, height: dims.height, bytes });
  }
}

/** Ширина и высота PNG из заголовка IHDR. */
export function pngSize(buf: Buffer): { width: number; height: number } {
  if (buf.toString("ascii", 1, 4) !== "PNG") throw new Error("не PNG");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
