// Сценарии съёмки новинок «Что нового» (docs/NEWS.md, этап 2): у каждой новинки из NEWS свой сценарий.
// Сценарий готовит прогресс демо-ученицы (kit.ts: learn, pass, badge), открывает нужный экран, нажимает как человек
// и снимает: kit.shot("имя") — скриншот, kit.startVideo() … kit.stopVideo("имя") — видео. Первый снимок — обложка статьи.
// Новая новинка → новый сценарий здесь → npm run news:shots -- <id> (тест news-media.test.ts проверяет, что сценарий и файлы есть).
import { alphabetLessons, badge, DEMO, itemsOf, learn, learnWord, lesson, pass, type Kit } from "./kit";
// @ts-expect-error: модуль на JS без типов (общий со сквозными тестами).
import { sql } from "../e2e-db.mjs";
import { LEADERBOARD_TZ, localEpochDay, weekIndex } from "@milav/shared";

export type Scenario = (kit: Kit) => Promise<void>;

/** Своя строка в таблице лидеров за эту неделю. */
function boardPoints(points: number): void {
  const week = weekIndex(localEpochDay(LEADERBOARD_TZ, Date.now()));
  sql(
    `UPDATE user_stats SET lb_optin = 1, lb_week_idx = ${week}, lb_week_points = ${points}, lb_updated_at = ${Math.floor(Date.now() / 1000)} WHERE user_id = ${DEMO.id};
     DELETE FROM board_snapshots;`,
  );
}

/** Немного прогресса, чтобы главная выглядела живой: три урока алфавита и «Знакомые животные». */
function someProgress(): void {
  const abc = alphabetLessons().slice(0, 3).map((l) => l.id);
  learn([...abc, "animals-1"]);
  pass([...abc, "animals-1"]);
}

/** Пишет слово в «Пиши» по буквам почерком владельца; `stopBefore` — сколько последних букв не проверять. */
async function writeLetters(kit: Kit, he: string, stopBefore = 0): Promise<void> {
  const letters = [...he].filter((ch) => ch !== " ");
  const slots = kit.page.locator('[data-testid="write-slots"] [data-slot]');
  for (let k = 0; k < letters.length; k++) {
    let ok = false;
    for (let slot = 0; slot < 5 && !ok; slot++) {
      await kit.drawLetter(letters[k]!, slot);
      await kit.wait(250);
      if (k >= letters.length - stopBefore) return;
      await kit.tap('[data-testid="check"]');
      await kit.wait(500);
      ok = (await slots.nth(k).getAttribute("data-slot")) !== "pending";
      if (!ok && (await kit.page.locator('[data-testid="clear"]').count())) await kit.tap('[data-testid="clear"]');
    }
    if (!ok) throw new Error(`буква ${letters[k]} не засчитана`);
  }
}

export const SCENARIOS: Record<string, Scenario> = {
  "2026-11-24-speech-speed": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.tap('[data-testid="open-settings"]');
    await kit.page.waitForSelector('[data-testid="settings"]');
    await kit.scrollTo('[data-testid="audio-speed-normal"]', 0.35);
    await kit.tap('[data-testid="audio-speed-slow"]');
    await kit.wait(400);
    await kit.shot("settings-slow");
  },

  "2026-11-24-home-progress": async (kit) => {
    someProgress();
    const family = lesson("family-1");
    learn(["family-1"]);
    pass(["family-1"]);
    for (const w of itemsOf(lesson("family-2")).slice(0, 4)) learnWord("family-2", w.id, { listen: true, speak: true, write: true, type: true });
    sql(`UPDATE word_progress SET completed_at = datetime('now') WHERE user_id = ${DEMO.id} AND lesson_id = 'family-2';`);
    await kit.open();
    await kit.home();
    await kit.revealLesson(family.id);
    await kit.scrollTo(`[data-testid="topic-family"]`, 0.12);
    await kit.shot("topic-family");
  },

  "2026-11-24-alphabet-all-badge": async (kit) => {
    const abc = alphabetLessons().map((l) => l.id);
    learn(abc);
    pass(abc.slice(0, 5));
    await kit.open();
    await kit.home();
    await kit.revealLesson(abc[0]!);
    await kit.scrollTo('[data-testid="general-quiz"]', 0.45);
    await kit.shot("general-quiz");
    badge("alphabet-all");
    await kit.open();
    await kit.home();
    await kit.tap('[data-testid="open-achievements"]');
    await kit.page.waitForSelector('[data-testid="achievements"]');
    await kit.scrollTo('[data-testid="badge-group-alphabet"]', 0.2);
    await kit.shot("badge");
  },

  "2026-11-24-book-numbers": async (kit) => {
    someProgress();
    const numbers = lesson("numbers-2");
    for (const w of itemsOf(numbers).slice(0, 3)) learnWord(numbers.id, w.id, { listen: true, speak: true, write: true, type: true });
    await kit.open();
    await kit.home();
    await kit.openLesson(numbers.id);
    await kit.tap('[data-testid="dot-3"]');
    await kit.page.waitForSelector('[data-testid="word-book"]');
    await kit.scrollTop();
    await kit.shot("word-book");
  },

  "2026-11-24-privacy": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.tap('[data-testid="open-settings"]');
    await kit.page.waitForSelector('[data-testid="settings"]');
    await kit.scrollTo('[data-testid="toggle-leaderboard"]', 0.22);
    await kit.shot("settings-privacy");
  },

  "2026-11-24-splash": async (kit) => {
    await kit.open();
    await kit.home();
    await kit.startVideo();
    await kit.page.goto(kit.page.url().replace("splash=off", "splash=full"));
    await kit.page.waitForSelector('[data-testid="splash"]', { timeout: 10000 });
    // Последний слайд ждёт нажатия (с 20.12.2026): дожидаемся его и закрываем заставку нажатием мимо кнопок.
    await kit.page.waitForSelector('[data-testid="splash"][data-s="3"]', { timeout: 40000 });
    await kit.wait(2600);
    await kit.page.locator('[data-testid="splash"]').click({ position: { x: 180, y: 60 } });
    await kit.page.waitForSelector('[data-testid="splash"]', { state: "detached", timeout: 10000 });
    await kit.wait(1500);
    await kit.stopVideo("splash");
    // Обложка: первый слайд заставки.
    await kit.page.goto(kit.page.url());
    await kit.wait(1600);
    await kit.shot("splash-first");
  },

  "2026-11-25-leaderboard-all": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    boardPoints(44);
    await kit.open();
    await kit.home();
    await kit.tap('[data-testid="open-leaderboard"]');
    await kit.page.waitForSelector('[data-testid="board-podium"]');
    await kit.shot("leaderboard");
  },

  "2026-11-27-write-canvas": async (kit) => {
    someProgress();
    const animals = lesson("animals-1");
    const dog = itemsOf(animals)[1]!;
    learnWord(animals.id, itemsOf(animals)[0]!.id, { listen: true, speak: true, write: true, type: true });
    learnWord(animals.id, dog.id, { listen: true, speak: true });
    await kit.open();
    await kit.home();
    await kit.openLesson(animals.id);
    await kit.tap('[data-testid="dot-1"]');
    await kit.tap('[data-testid="tab-write"]');
    await kit.page.waitForSelector('[data-testid="draw-canvas"]');
    await kit.wait(600);
    await writeLetters(kit, dog.he, 1);
    await kit.shot("write");
  },

  "2026-11-30-icons-3d": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("family-1");
    await kit.scrollTo('[data-testid="section-nouns"]', 0.05);
    await kit.shot("home-icons");
    await kit.openLesson("paal-1");
    await kit.scrollTop();
    await kit.shot("verb-card");
  },

  "2026-12-01-handwriting": async (kit) => {
    someProgress();
    const colors = lesson("colors-1");
    const idx = 1;
    const word = itemsOf(colors)[idx]!;
    learnWord(colors.id, itemsOf(colors)[0]!.id, { listen: true, speak: true, write: true, type: true });
    learnWord(colors.id, word.id, { listen: true, speak: true });
    await kit.open();
    await kit.home();
    await kit.openLesson(colors.id);
    await kit.tap(`[data-testid="dot-${idx}"]`);
    await kit.tap('[data-testid="tab-write"]');
    await kit.page.waitForSelector('[data-testid="draw-canvas"]');
    await kit.wait(600);
    await writeLetters(kit, word.he);
    await kit.wait(700);
    await kit.shot("write-passed");
  },

  "2026-12-01-speak": async (kit) => {
    someProgress();
    const family = lesson("family-1");
    const word = itemsOf(family)[0]!;
    learnWord(family.id, word.id, { listen: true });
    await kit.open({ mic: true });
    await kit.acceptSpeech(word);
    await kit.home();
    await kit.openLesson(family.id);
    await kit.tap('[data-testid="tab-speak"]');
    if (await kit.page.locator('[data-testid="mic-allow"]').count()) await kit.tap('[data-testid="mic-allow"]');
    else await kit.tap('[data-testid="speak-start"]');
    await kit.page.waitForSelector('[data-testid="speak-passed"]', { timeout: 15000 });
    await kit.scrollTop();
    await kit.shot("speak-passed");
  },

  "2026-12-01-palettes": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.startVideo();
    await kit.wait(1200);
    await kit.page.evaluate(() => window.scrollTo({ top: 350, behavior: "smooth" }));
    await kit.wait(1200);
    await kit.scrollTop();
    await kit.tap('[data-testid="open-settings"]');
    await kit.page.waitForSelector('[data-testid="palette-chrome"]');
    await kit.wait(800);
    for (const p of ["chrome", "chrome3d", "frost", "stickers", "zefir"]) {
      await kit.tap(`[data-testid="palette-${p}"]`);
      await kit.wait(1300);
    }
    await kit.tap('[data-testid="theme-dark"]');
    await kit.wait(1400);
    await kit.back();
    await kit.page.waitForSelector('[data-testid="my-path"]');
    await kit.wait(1400);
    await kit.page.evaluate(() => window.scrollTo({ top: 350, behavior: "smooth" }));
    await kit.wait(1600);
    await kit.stopVideo("palettes");
    await kit.scrollTop();
    await kit.shot("home-zefir-dark");
  },

  "2026-12-02-news-toggle": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.tap('[data-testid="open-settings"]');
    await kit.page.waitForSelector('[data-testid="settings"]');
    await kit.scrollTo('[data-testid="toggle-news"]', 0.3);
    await kit.shot("settings-news");
  },

  "2026-12-03-contact": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.scrollTo('[data-testid="home-contact"]', 0.6);
    await kit.shot("home-contact");
  },

  "2026-12-07-repeat-points": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.scrollTo('[data-testid="home-repeat"]', 0.4);
    await kit.shot("home-repeat");
  },

  "2026-12-12-icons3d": async (kit) => {
    someProgress();
    for (const id of ["first-word", "words-10", "alphabet-all"]) badge(id);
    // Схема «Стикеры»: цвета логотипа и чёрная обводка, значки видны лучше всего.
    await kit.open({ palette: "stickers" });
    await kit.home();
    await kit.shot("home");
    await kit.tap('[data-testid="open-achievements"]');
    await kit.page.waitForSelector('[data-testid="achievements"]');
    await kit.scrollTo('[data-testid="badge-group-alphabet"]', 0.2);
    await kit.shot("badges");
    await kit.open({ palette: "zefir" });
    await kit.home();
    await kit.shot("home-zefir");
  },

  "2026-12-12-podium": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    // Тройка из выдуманных учеников; у Ани (демо) включены фото и полное имя. Фото в кадре рисуется заглушкой.
    const week = weekIndex(localEpochDay(LEADERBOARD_TZ, Date.now()));
    const now = Math.floor(Date.now() / 1000);
    const people = [
      { id: 9201, first: "Михаил", last: "Левин", points: 212, lessons: 31, profile: 1 },
      { id: DEMO.id, first: DEMO.name, last: "Лаптева", points: 190, lessons: 4, profile: 1 },
      { id: 9203, first: "Давид", last: "Сегал", points: 140, lessons: 12, profile: 0 },
    ];
    const ids = people.map((p) => p.id).join(", ");
    try {
      sql(
        `DELETE FROM user_stats WHERE user_id IN (9201, 9203); DELETE FROM users WHERE id IN (9201, 9203);` +
          people
            .filter((p) => p.id !== DEMO.id)
            .map((p) => `INSERT INTO users (id, first_name, last_name, lb_profile) VALUES (${p.id}, '${p.first}', '${p.last}', ${p.profile});`)
            .join(" ") +
          people
            .filter((p) => p.id !== DEMO.id)
            .map(
              (p) =>
                `INSERT INTO user_stats (user_id, passed_lessons, lb_optin, lb_week_idx, lb_week_points, lb_updated_at, created_at) VALUES (${p.id}, ${p.lessons}, 1, ${week}, ${p.points}, ${now}, 1);`,
            )
            .join(" ") +
          `UPDATE users SET last_name = 'Лаптева', lb_profile = 1, photo_url = 'https://t.me/i/userpic/320/demo-anya.svg' WHERE id = ${DEMO.id};
           UPDATE user_stats SET lb_optin = 1, lb_week_idx = ${week}, lb_week_points = 190, passed_lessons = 4, lb_updated_at = ${now} WHERE user_id = ${DEMO.id};
           DELETE FROM board_snapshots;`,
      );
      await kit.page.context().route("**/api/avatar/**", (r) =>
        r.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#fde68a"/><circle cx="50" cy="38" r="18" fill="#f59e0b"/><path d="M14 100c4-26 22-38 36-38s32 12 36 38z" fill="#f59e0b"/></svg>',
        }),
      );
      await kit.tap('[data-testid="open-leaderboard"]');
      await kit.page.waitForSelector('[data-testid="board-podium"]');
      await kit.wait(600);
      await kit.shot("podium");
      await kit.tap('[data-testid="board-podium-place"][data-place="1"]');
      await kit.page.waitForSelector('[data-testid="person-card"]');
      await kit.wait(400);
      await kit.shot("person-card");
    } finally {
      sql(`UPDATE users SET lb_profile = 0, photo_url = NULL, last_name = NULL WHERE id = ${DEMO.id}; DELETE FROM user_stats WHERE user_id IN (9201, 9203); DELETE FROM users WHERE id IN (9201, 9203);`);
      void ids;
    }
  },

  "2026-12-12-my-photo": async (kit) => {
    someProgress();
    await kit.open();
    // Фото в кадре рисуется заглушкой разного цвета (по имени файла); в шапку ссылка подставляется в ответе /api/me:
    // тестовый вход без initData стирает сохранённую ссылку, у настоящего ученика она приходит из Telegram.
    const colors = ["#fde68a", "#bfdbfe", "#fbcfe8", "#bbf7d0", "#ddd6fe"];
    const PHOTO_ME = "https://t.me/i/userpic/320/demo-anya.svg";
    const photoFor = (url: string): string => {
      const c = colors[(url.length + [...url].reduce((a, ch) => a + ch.charCodeAt(0), 0)) % colors.length]!;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${c}"/><circle cx="50" cy="38" r="18" fill="#f59e0b"/><path d="M14 100c4-26 22-38 36-38s32 12 36 38z" fill="#f59e0b"/></svg>`;
    };
    await kit.page.context().route("**/api/avatar/**", (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", body: photoFor(r.request().url()) }));
    await kit.page.context().route("**/api/me", async (r) => {
      const res = await r.fetch();
      const body = (await res.json()) as { play: { photoUrl: string | null; settings: { showPhoto: boolean } } };
      body.play.photoUrl = PHOTO_ME;
      body.play.settings.showPhoto = true;
      await r.fulfill({ response: res, json: body });
    });
    await kit.page.reload();
    await kit.home();
    await kit.scrollTop();
    await kit.shot("header");
    const week = weekIndex(localEpochDay(LEADERBOARD_TZ, Date.now()));
    const now = Math.floor(Date.now() / 1000);
    const people = [
      { id: 9201, first: "Михаил", points: 212, lessons: 31, photo: "m" },
      { id: 9202, first: "Давид", points: 190, lessons: 12, photo: "" },
      { id: 9203, first: "Рита", points: 170, lessons: 20, photo: "r" },
      { id: 9204, first: "Лея", points: 150, lessons: 9, photo: "l" },
      { id: 9205, first: "Йоси", points: 110, lessons: 6, photo: "" },
      { id: 9206, first: "Нета", points: 70, lessons: 3, photo: "n" },
    ];
    const ids = people.map((p) => p.id).join(", ");
    try {
      sql(
        `DELETE FROM user_stats WHERE user_id IN (${ids}); DELETE FROM users WHERE id IN (${ids});` +
          people
            .map((p) => `INSERT INTO users (id, first_name, show_photo, photo_url) VALUES (${p.id}, '${p.first}', ${p.photo ? 1 : 0}, ${p.photo ? `'https://t.me/i/userpic/320/${p.photo}.svg'` : "NULL"});`)
            .join(" ") +
          people
            .map((p) => `INSERT INTO user_stats (user_id, passed_lessons, lb_optin, lb_week_idx, lb_week_points, lb_updated_at, created_at) VALUES (${p.id}, ${p.lessons}, 1, ${week}, ${p.points}, ${now}, 1);`)
            .join(" ") +
          `UPDATE users SET show_photo = 1, photo_url = '${PHOTO_ME}' WHERE id = ${DEMO.id};
           UPDATE user_stats SET lb_optin = 1, lb_week_idx = ${week}, lb_week_points = 130, passed_lessons = 4, lb_updated_at = ${now} WHERE user_id = ${DEMO.id};
           DELETE FROM board_snapshots;`,
      );
      await kit.tap('[data-testid="open-leaderboard"]');
      await kit.page.waitForSelector('[data-testid="board-podium"]');
      await kit.wait(600);
      await kit.shot("board");
    } finally {
      sql(`UPDATE users SET show_photo = 0, photo_url = NULL WHERE id = ${DEMO.id}; DELETE FROM user_stats WHERE user_id IN (${ids}); DELETE FROM users WHERE id IN (${ids});`);
    }
  },

  "2026-12-07-blitz": async (kit) => {
    someProgress();
    // Режим по умолчанию выключен для учеников: для съёмки включаем (только в локальной базе).
    const res = await fetch(`${process.env.BASE ?? "http://localhost:8787"}/api/admin/config`, {
      method: "PUT",
      headers: { authorization: "dev 1001:Owner", "Content-Type": "application/json" },
      body: JSON.stringify({ key: "repeatBlitz", value: "all" }),
    });
    if (!res.ok) throw new Error(`не удалось включить «Быстрый круг» для съёмки: ${res.status}`);
    await kit.open();
    await kit.home();
    await kit.scrollTo('[data-testid="home-blitz-start"]', 0.5);
    await kit.shot("home-blitz");
    await kit.tap('[data-testid="home-blitz-start"]');
    await kit.page.waitForSelector('[data-testid="blitz-card"]');
    await kit.wait(600);
    await kit.shot("blitz-card");
    await kit.startVideo();
    const answer = async (wantTrue: boolean) => {
      await kit.page.waitForSelector('[data-testid="blitz-card"][data-answerable="true"]');
      const isTrue = (await kit.page.locator('[data-testid="blitz-ru"]').getAttribute("data-true")) === "true";
      // Верный ответ (yes == isTrue) или ошибка.
      await kit.tap(`[data-testid="${isTrue === wantTrue ? "blitz-yes" : "blitz-no"}"]`);
    };
    await kit.wait(500);
    await answer(false);
    await kit.wait(2400);
    await answer(true);
    await kit.wait(1800);
    await kit.stopVideo("blitz");
  },

  "2026-12-16-points": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.tap('[data-testid="open-leaderboard"]');
    await kit.page.waitForSelector('[data-testid="leaderboard"]');
    // «Всё время»: очки по новым правилам у всех (у соседей по таблице сданные уроки дают по 40).
    await kit.tap('[data-testid="board-all"]');
    await kit.page.waitForSelector('[data-testid="points-rules-button"]');
    await kit.wait(500);
    await kit.scrollTo('[data-testid="points-rules-button"]');
    await kit.wait(400);
    await kit.shot("board-button");
    await kit.tap('[data-testid="points-rules-button"]');
    await kit.page.waitForSelector('[data-testid="points-rules"]');
    await kit.wait(600);
    await kit.shot("rules");
    await kit.page.locator('[data-testid="points-rules"]').evaluate((el) => el.parentElement?.scrollTo({ top: el.parentElement.scrollHeight, behavior: "smooth" }));
    await kit.wait(800);
    await kit.shot("rules-badges");
  },

  "2026-12-16-board-places": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    // К шести соседям демо-мира ещё шесть вымышленных учеников: в таблице 13 человек, видны все виды мест.
    // Аня на 6 месте недели (широкая строка с отрывом).
    const week = weekIndex(localEpochDay(LEADERBOARD_TZ, Date.now()));
    const now = Math.floor(Date.now() / 1000);
    const extra: [number, string, number, number][] = [
      [9121, "Алина", 140, 41],
      [9122, "Борис", 118, 35],
      [9123, "Вера", 97, 26],
      [9124, "Гриша", 33, 7],
      [9125, "Дина", 8, 2],
      [9126, "Ефим", 5, 1],
    ];
    const ids = extra.map((e) => e[0]).join(", ");
    try {
      sql(
        `DELETE FROM user_stats WHERE user_id IN (${ids}); DELETE FROM users WHERE id IN (${ids});` +
          extra
            .map(
              ([id, name, points, lessons]) =>
                `INSERT INTO users (id, first_name) VALUES (${id}, '${name}');
                 INSERT INTO user_stats (user_id, passed_lessons, lb_optin, lb_week_idx, lb_week_points, lb_updated_at, created_at) VALUES (${id}, ${lessons}, 1, ${week}, ${points}, ${now - id}, 1);`,
            )
            .join(" ") +
          `UPDATE user_stats SET lb_optin = 1, lb_week_idx = ${week}, lb_week_points = 45, lb_updated_at = ${now} WHERE user_id = ${DEMO.id};
           DELETE FROM board_snapshots;`,
      );
      await kit.tap('[data-testid="open-leaderboard"]');
      await kit.page.waitForSelector('[data-testid="board-near"]');
      await kit.wait(500);
      const cards = await kit.page.locator('[data-testid="board-near"] button').count();
      const wide = await kit.page.locator('[data-testid="board-row-wide"], [data-testid="board-top"] [data-testid="board-row-me"]').count();
      if (cards !== 2 || wide !== 5) throw new Error(`карточек ${cards} (нужно 2), широких строк ${wide} (нужно 5)`);
      await kit.scrollTo('[data-testid="board-near"]', 0.12);
      await kit.wait(500);
      await kit.shot("places");
    } finally {
      sql(`DELETE FROM user_stats WHERE user_id IN (${ids}); DELETE FROM users WHERE id IN (${ids}); DELETE FROM board_snapshots;`);
    }
  },

  "2026-12-16-photo-default": async (kit) => {
    someProgress();
    // Как у всех с 16.12.2026: «Моё фото» включено, фамилия выключена.
    sql(`UPDATE users SET show_photo = 1, lb_profile = 0 WHERE id = ${DEMO.id};`);
    await kit.open();
    await kit.home();
    await kit.tap('[data-testid="open-leaderboard"]');
    await kit.page.waitForSelector('[data-testid="board-privacy-settings"]');
    await kit.scrollTo('[data-testid="board-privacy-settings"]', 0.6);
    await kit.wait(400);
    await kit.tap('[data-testid="board-privacy-settings"]');
    await kit.page.waitForSelector('[data-testid="section-privacy"]');
    await kit.wait(600);
    await kit.shot("privacy");
  },

  "2026-12-20-speak-later": async (kit) => {
    someProgress();
    const phrases = lesson("phrases-1");
    const word = itemsOf(phrases)[0]!;
    learnWord(phrases.id, word.id, { listen: true });
    // Без микрофона: приложение показывает своё приглашение с двумя кнопками.
    await kit.open();
    await kit.home();
    await kit.openLesson(phrases.id);
    await kit.tap('[data-testid="tab-speak"]');
    await kit.page.waitForSelector('[data-testid="speak-later"]');
    await kit.wait(700);
    await kit.shot("mic-ask");
  },

  "2026-12-20-guide": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.tap('[data-testid="open-settings"]');
    await kit.page.waitForSelector('[data-testid="open-guide"]');
    await kit.tap('[data-testid="open-guide"]');
    await kit.page.waitForSelector('[data-testid="guide"]');
    await kit.wait(700);
    await kit.shot("guide");
  },

  "2026-12-27-speak-accept": async (kit) => {
    someProgress();
    const pronouns = lesson("pronouns-1");
    const she = pronouns.words.find((w) => w.id === "pronouns-1-she")!;
    // Все слова урока пройдены, осталось «Говори» у היא.
    for (const w of pronouns.words) learnWord(pronouns.id, w.id, { listen: true, speak: w.id !== she.id, write: true, type: true });
    sql(`UPDATE word_progress SET completed_at = datetime('now') WHERE user_id = ${DEMO.id} AND lesson_id = '${pronouns.id}' AND stage_speak = 1;`);
    await kit.open({ mic: true });
    await kit.page.route("**/api/speech/check**", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ heard: "חי", match: false, canAccept: true }) }),
    );
    await kit.home();
    await kit.openLesson(pronouns.id);
    if (await kit.page.locator('[data-testid="mic-allow"]').count()) await kit.tap('[data-testid="mic-allow"]');
    else await kit.tap('[data-testid="speak-start"]');
    await kit.page.waitForSelector('[data-testid="speak-accept"]', { timeout: 15000 });
    await kit.scrollTo('[data-testid="speak-accept"]', 0.8);
    await kit.wait(700);
    await kit.shot("accept");
  },

  "2026-12-28-nearest-badges": async (kit) => {
    const abc = alphabetLessons().slice(0, 5).map((l) => l.id);
    const done = [...abc, "animals-1", "adverbs-1", "adverbs-2", "adverbs-3"];
    learn(done);
    pass(done);
    await kit.open();
    await kit.home();
    await kit.tap('[data-testid="open-achievements"]');
    await kit.page.waitForSelector('[data-testid="nearest-badges"]');
    await kit.scrollTo('[data-testid="nearest-badges"]', 0.2);
    await kit.wait(700);
    await kit.shot("nearest");
    await kit.scrollTo('[data-testid="badge-group-topics"]', 0.1);
    await kit.wait(700);
    await kit.shot("topics");
  },

  "2026-12-28-badge-steps": async (kit) => {
    const abc = alphabetLessons().slice(0, 5).map((l) => l.id);
    const done = [...abc, "animals-1", "adverbs-1", "adverbs-2", "adverbs-3", "colors-1", "pronouns-1", "pronouns-2"];
    learn(done);
    pass(done);
    await kit.open();
    await kit.home();
    await kit.tap('[data-testid="open-achievements"]');
    await kit.page.waitForSelector('[data-testid="badge-group-milestones"]');
    await kit.scrollTo('[data-testid="badge-group-milestones"]', 0.15);
    await kit.wait(700);
    await kit.shot("milestones");
    await kit.tap('[data-testid="badge-words-900"]');
    await kit.page.waitForSelector('[data-testid="badge-rarity"]');
    await kit.wait(700);
    await kit.shot("legendary");
  },

  "2026-12-28-five-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("study-1");
    await kit.revealLesson("work-1");
    await kit.scrollTo('[data-testid="lesson-study-1"]', 0.25);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("study-1");
    await kit.wait(700);
    await kit.shot("card");
  },

  "2026-12-28-morning-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("taste-1");
    await kit.revealLesson("hitpael-5");
    await kit.scrollTo('[data-testid="lesson-hitpael-5"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("hitpael-5");
    await kit.wait(700);
    await kit.shot("card");
  },

  "2026-12-28-city-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("holidays-1");
    await kit.revealLesson("around-1");
    await kit.scrollTo('[data-testid="lesson-around-1"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("around-1");
    await kit.wait(700);
    await kit.shot("card");
  },

  "2026-12-28-kitchen-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("clinic-1");
    await kit.scrollTo('[data-testid="lesson-clinic-1"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("clinic-1");
    await kit.wait(700);
    await kit.shot("card");
  },

  "2026-12-28-move-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("around-2");
    await kit.scrollTo('[data-testid="lesson-around-2"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("around-2");
    await kit.wait(700);
    await kit.shot("card");
  },

  "2026-12-29-places-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("around-3");
    await kit.scrollTo('[data-testid="lesson-around-3"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("around-3");
    await kit.wait(700);
    await kit.shot("card");
  },
  "2026-12-29-work-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("tech-1");
    await kit.scrollTo('[data-testid="lesson-tech-1"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("tech-1");
    await kit.wait(700);
    await kit.shot("card");
  },
  "2026-12-29-bank-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("phone-1");
    await kit.scrollTo('[data-testid="lesson-phone-1"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("phone-1");
    await kit.wait(700);
    await kit.shot("card");
  },
  "2026-12-29-slang-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("slang-1");
    await kit.scrollTo('[data-testid="lesson-slang-1"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("slang-1");
    await kit.wait(700);
    await kit.shot("card");
  },
  "2026-12-29-week-medals": async (kit) => {
    someProgress();
    badge("week-gold");
    badge("week-bronze");
    sql(`UPDATE user_stats SET week_gold = 2, week_bronze = 1 WHERE user_id = ${DEMO.id};`);
    boardPoints(120);
    await kit.open();
    await kit.home();
    await kit.tap('[data-testid="open-achievements"]');
    await kit.page.waitForSelector('[data-testid="badge-group-week"]');
    await kit.scrollTo('[data-testid="badge-group-week"]', 0.3);
    await kit.wait(700);
    await kit.shot("medals");
    await kit.tap('[data-testid="badge-week-gold"]');
    await kit.page.waitForSelector('[data-testid="badge-week-note"]');
    await kit.wait(500);
    await kit.shot("gold");
  },
  "2026-12-29-jobs-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("tech-3");
    await kit.scrollTo('[data-testid="lesson-tech-3"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("tech-3");
    await kit.wait(700);
    await kit.shot("card");
  },
  "2026-12-29-team-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("slang-2");
    await kit.scrollTo('[data-testid="lesson-slang-2"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("slang-2");
    await kit.wait(700);
    await kit.shot("card");
  },
  "2026-12-29-people-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("looks-1");
    await kit.scrollTo('[data-testid="lesson-looks-1"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("looks-1");
    await kit.wait(700);
    await kit.shot("card");
  },
  "2026-12-29-world-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("animals-2");
    await kit.scrollTo('[data-testid="lesson-animals-2"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("animals-2");
    await kit.wait(700);
    await kit.shot("card");
  },
  "2026-12-29-nature-family-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("nature-4");
    await kit.scrollTo('[data-testid="lesson-nature-4"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("nature-4");
    await kit.wait(700);
    await kit.shot("card");
  },
  "2026-12-29-plants-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("nature-5");
    await kit.scrollTo('[data-testid="lesson-nature-5"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("nature-5");
    await kit.wait(700);
    await kit.shot("card");
  },
  "2026-12-29-adjectives-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("colors-3");
    await kit.scrollTo('[data-testid="lesson-colors-3"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("colors-3");
    await kit.wait(700);
    await kit.shot("card");
  },
  "2026-12-30-leisure-lessons": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("leisure-3");
    await kit.scrollTo('[data-testid="lesson-leisure-3"]', 0.4);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("leisure-3");
    await kit.wait(700);
    await kit.shot("card");
  },
  "2026-12-30-verbs-by-binyan": async (kit) => {
    someProgress();
    await kit.open();
    await kit.home();
    await kit.revealLesson("hitpael-5");
    await kit.scrollTo('[data-testid="lesson-hitpael-5"]', 0.7);
    await kit.wait(700);
    await kit.shot("topics");
    await kit.openLesson("hitpael-5");
    await kit.wait(700);
    await kit.shot("card");
  },
};
