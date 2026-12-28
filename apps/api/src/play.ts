// Геймификация: достижения, настройки, таблица лидеров, сравнение (docs/GAMIFICATION.md, раздел 10).
// Клиент присылает только свои настройки и часовой пояс: очки, бейджи, дни и места считает сервер.
import { Hono } from "hono";
import {
  cleanPhotoUrl,
  DAILY_GOAL_OPTIONS,
  featureOn,
  MAX_SEEN_IDS,
  RHYTHM_DAYS_PER_WEEK,
  isGender,
  isValidTimeZone,
  localEpochDay,
  statusPath,
  topicProgress,
  viewPlay,
  type AchievementsResponse,
  type PlayInfo,
  type SettingsRequest,
} from "@milav/shared";
import { catalog } from "@milav/content";
import { requireUser } from "./auth";
import type { AuthUser } from "./auth";
import { loadConfig, staffOf } from "./admin";
import { buildLeaderboard, type Board } from "./board";
import { parseJson, readBodyLimited } from "./body";
import { buildCohort } from "./cohort";
import { ensureUser, syncPhoto } from "./db";
import type { AppEnv, Bindings } from "./env";
import { rateLimit } from "./rateLimit";
import { logEvent } from "./telemetry";
import { INFO, ensureStats, loadPassedIds, loadStats, metricsOf, nextTimezone, reconcileBadges, type Stats } from "./stats";

export const nowSeconds = () => Math.floor(Date.now() / 1000);

/** Включена ли таблица лидеров для этого человека: настройка из панели («выкл», «команда», «все») и его роль. */
export async function leaderboardOn(env: Bindings, userId: number): Promise<boolean> {
  const { leaderboard } = await loadConfig(env);
  if (leaderboard !== "team") return leaderboard === "all";
  return featureOn(leaderboard, await staffOf(env, userId));
}

/** Включено ли повторение слов для этого человека (настройка «Повторение слов» в панели и его роль). */
export async function repeatOn(env: Bindings, userId: number): Promise<boolean> {
  const { repeat } = await loadConfig(env);
  if (repeat !== "team") return repeat === "all";
  return featureOn(repeat, await staffOf(env, userId));
}

/** Включён ли тренажёр «Числа на слух» для этого человека (настройка в панели и его роль). */
export async function numbersTrainerOn(env: Bindings, userId: number): Promise<boolean> {
  const { numbersTrainer } = await loadConfig(env);
  if (numbersTrainer !== "team") return numbersTrainer === "all";
  return featureOn(numbersTrainer, await staffOf(env, userId));
}

/** Включён ли «Быстрый круг» для этого человека (настройка в панели и его роль). Нужно ещё и включённое повторение. */
export async function repeatBlitzOn(env: Bindings, userId: number): Promise<boolean> {
  const { repeatBlitz } = await loadConfig(env);
  if (repeatBlitz !== "team") return repeatBlitz === "all";
  return featureOn(repeatBlitz, await staffOf(env, userId));
}

/** Включена ли «Камера: найди и назови» для этого человека (настройка в панели и его роль). */
export async function arCameraOn(env: Bindings, userId: number): Promise<boolean> {
  const { arCamera } = await loadConfig(env);
  if (arCamera !== "team") return arCamera === "all";
  return featureOn(arCamera, await staffOf(env, userId));
}

/** Какие функции включены для человека (приложение прячет кнопки выключенных). */
export async function featuresFor(env: Bindings, userId: number): Promise<PlayInfo["features"]> {
  const [leaderboard, repeat, numbersTrainer, repeatBlitz, arCamera] = await Promise.all([
    leaderboardOn(env, userId),
    repeatOn(env, userId),
    numbersTrainerOn(env, userId),
    repeatBlitzOn(env, userId),
    arCameraOn(env, userId),
  ]);
  return { leaderboard, repeat, numbersTrainer, repeatBlitz: repeat && repeatBlitz, arCamera };
}

/**
 * Сколько бейджей человек ещё не видел (поздравление не показано или ответ потерялся). Бейджи, которых в каталоге больше
 * нет, не считаются: на экране их нет, отметить их нечем, и точка у статуса горела бы всегда.
 */
export async function countUnseen(db: D1Database, userId: number): Promise<number> {
  const { results } = await db
    .prepare("SELECT badge_id FROM user_badges WHERE user_id = ? AND seen = 0")
    .bind(userId)
    .all<{ badge_id: string }>();
  return results.filter((r) => catalog.byId.has(r.badge_id)).length;
}

/** Согласия: фамилия в тройке лидеров (`lb_profile`) и «Моё фото из Telegram» (`show_photo`, по умолчанию включено с 16.12.2026), плюс сохранённая ссылка на аватар. */
export interface ProfileInfo {
  leaderboardProfile: boolean;
  showPhoto: boolean;
  photoUrl: string | null;
}

export async function profileConsent(db: D1Database, userId: number): Promise<ProfileInfo> {
  const row = await db
    .prepare("SELECT lb_profile, show_photo, photo_url FROM users WHERE id = ?")
    .bind(userId)
    .first<{ lb_profile: number; show_photo: number; photo_url: string | null }>();
  const showPhoto = row?.show_photo === 1;
  return { leaderboardProfile: row?.lb_profile === 1, showPhoto, photoUrl: showPhoto ? cleanPhotoUrl(row?.photo_url) : null };
}

/** Блок «Мой путь» для приложения. */
export function buildPlayInfo(stats: Stats, unseenBadges: number, now: number, features: PlayInfo["features"], profile: ProfileInfo = { leaderboardProfile: false, showPhoto: false, photoUrl: null }): PlayInfo {
  const view = viewPlay(stats.play, localEpochDay(stats.tz, now * 1000), stats.dailyGoal);
  return {
    tz: stats.tz,
    statusPath: statusPath(stats.passedLessons),
    week: {
      days: view.days,
      todayIndex: view.todayIndex,
      daysThisWeek: view.daysThisWeek,
      target: RHYTHM_DAYS_PER_WEEK,
      wordsThisWeek: view.wordsThisWeek,
      rhythmWeeks: view.rhythmWeeks,
      rhythmLast8: view.rhythmLast8,
    },
    goal: view.goal,
    activeDays: stats.play.activeDays,
    unseenBadges,
    photoUrl: profile.photoUrl,
    recap: view.recap,
    settings: { dailyGoal: stats.dailyGoal, leaderboard: stats.lbOptin && !stats.lbBanned, cohortExcluded: stats.cohortExcluded, gender: stats.gender, news: !stats.newsOff, leaderboardProfile: profile.leaderboardProfile, showPhoto: profile.showPhoto },
    features,
  };
}

/** Счётчики пользователя; строка создаётся, если её ещё нет (в том числе пользователь в users). */
export async function statsFor(env: Bindings, user: AuthUser, now: number, tz?: string): Promise<Stats> {
  const existing = await loadStats(env.DB, user.id);
  if (existing) return existing;
  await ensureUser(env.DB, user);
  return ensureStats(env.DB, user.id, { now, tz, dailyGoal: (await loadConfig(env)).defaultDailyGoal });
}

/** Меняет часовой пояс, если приложение прислало другой и сегодня его ещё не меняли. */
export async function applyTimezone(db: D1Database, stats: Stats, requested: unknown, now: number): Promise<Stats> {
  const next = nextTimezone(stats, requested, now);
  if (!next) return stats;
  await db.prepare("UPDATE user_stats SET tz = ?, tz_changed_day = ? WHERE user_id = ?").bind(next.tz, next.changedDay, stats.userId).run();
  return { ...stats, tz: next.tz, tzChangedDay: next.changedDay };
}

async function readJson<T>(request: Request): Promise<T | null> {
  const bytes = await readBodyLimited(request, 16 * 1024);
  return bytes ? parseJson<T>(bytes) : null;
}

export const playRoutes = new Hono<AppEnv>();

// Полученные бейджи и счётчики для полос «7 из 10». Заодно лечит потерянную выдачу: недостающие бейджи выдаются здесь.
playRoutes.get("/api/achievements", requireUser, async (c) => {
  const user = c.get("user");
  const now = nowSeconds();
  const stats = await statsFor(c.env, user, now);
  const passed = await loadPassedIds(c.env.DB, user.id);
  await reconcileBadges(c.env.DB, stats, { now, retro: false, passed });
  const { results } = await c.env.DB
    .prepare("SELECT badge_id, earned_at, retro, seen FROM user_badges WHERE user_id = ?")
    .bind(user.id)
    .all<{ badge_id: string; earned_at: number; retro: number; seen: number }>();
  const body: AchievementsResponse = {
    earned: results
      .filter((r) => catalog.byId.has(r.badge_id))
      .map((r) => ({ id: r.badge_id, earnedAt: r.earned_at, seen: !!r.seen, retro: !!r.retro })),
    counters: metricsOf(stats),
    topics: topicProgress(INFO, passed),
    catalogVersion: catalog.version,
  };
  return c.json(body);
});

// Человек увидел поздравление: отметка только по своим бейджам.
playRoutes.post("/api/achievements/seen", requireUser, rateLimit("seen"), async (c) => {
  const body = await readJson<{ ids?: unknown }>(c.req.raw);
  if (!body || !Array.isArray(body.ids) || body.ids.length > MAX_SEEN_IDS || body.ids.some((id) => typeof id !== "string" || id.length > 64)) {
    return c.json({ error: "bad_request" }, 400);
  }
  const ids = [...new Set(body.ids as string[])];
  if (ids.length === 0) return c.json({ ok: true, marked: 0 });
  const marks = ids.map(() => "?").join(", ");
  const res = await c.env.DB
    .prepare(`UPDATE user_badges SET seen = 1 WHERE user_id = ? AND seen = 0 AND badge_id IN (${marks})`)
    .bind(c.get("user").id, ...ids)
    .run();
  return c.json({ ok: true, marked: res.meta?.changes ?? 0 });
});

const SETTING_KEYS = new Set(["leaderboard", "dailyGoal", "tz", "cohortExcluded", "gender", "news", "leaderboardProfile", "showPhoto"]);

// Настройки: цель дня, участие в таблице, учёт в сравнении, часовой пояс, род для фраз-примеров, новости о приложении.
playRoutes.put("/api/settings", requireUser, rateLimit("settings"), async (c) => {
  const user = c.get("user");
  const body = await readJson<Record<string, unknown>>(c.req.raw);
  if (typeof body !== "object" || body === null || Array.isArray(body)) return c.json({ error: "bad_request" }, 400);
  if (Object.keys(body).some((key) => !SETTING_KEYS.has(key))) return c.json({ error: "bad_request" }, 400);
  const req = body as SettingsRequest;

  if (req.leaderboard !== undefined && typeof req.leaderboard !== "boolean") return c.json({ error: "bad_request" }, 400);
  if (req.cohortExcluded !== undefined && typeof req.cohortExcluded !== "boolean") return c.json({ error: "bad_request" }, 400);
  if (req.news !== undefined && typeof req.news !== "boolean") return c.json({ error: "bad_request" }, 400);
  if (req.leaderboardProfile !== undefined && typeof req.leaderboardProfile !== "boolean") return c.json({ error: "bad_request" }, 400);
  if (req.showPhoto !== undefined && typeof req.showPhoto !== "boolean") return c.json({ error: "bad_request" }, 400);
  if (req.gender !== undefined && !isGender(req.gender)) return c.json({ error: "bad_request" }, 400);
  if (req.dailyGoal !== undefined && !(DAILY_GOAL_OPTIONS as readonly unknown[]).includes(req.dailyGoal)) {
    return c.json({ error: "bad_goal" }, 400);
  }
  if (req.tz !== undefined && !isValidTimeZone(req.tz)) return c.json({ error: "bad_tz" }, 400);
  // Вступить в таблицу можно только когда она включена; выйти можно всегда.
  if (req.leaderboard === true && !(await leaderboardOn(c.env, user.id))) return c.json({ error: "feature_disabled" }, 403);

  const now = nowSeconds();
  let stats = await statsFor(c.env, user, now);
  if (req.tz !== undefined) stats = await applyTimezone(c.env.DB, stats, req.tz, now);

  // Имена столбцов фиксированы здесь, значения идут параметрами.
  const sets: string[] = [];
  const values: (number | string)[] = [];
  if (req.leaderboard !== undefined) {
    sets.push("lb_optin = ?");
    values.push(req.leaderboard ? 1 : 0);
  }
  if (req.dailyGoal !== undefined) {
    sets.push("daily_goal = ?");
    values.push(req.dailyGoal);
  }
  if (req.cohortExcluded !== undefined) {
    sets.push("cohort_excluded = ?");
    values.push(req.cohortExcluded ? 1 : 0);
  }
  if (req.gender !== undefined) {
    sets.push("gender = ?");
    values.push(req.gender);
  }
  if (req.news !== undefined) {
    sets.push("news_off = ?");
    values.push(req.news ? 0 : 1);
  }
  // «Фамилия в тройке» (lb_profile) и «Моё фото из Telegram» (show_photo, по умолчанию включено с 16.12.2026). Ссылку на
  // аватар берём из подписанных данных входа и храним, пока фото включено.
  if (req.leaderboardProfile !== undefined || req.showPhoto !== undefined) {
    await c.env.DB.prepare("UPDATE users SET lb_profile = COALESCE(?, lb_profile), show_photo = COALESCE(?, show_photo) WHERE id = ?")
      .bind(req.leaderboardProfile === undefined ? null : req.leaderboardProfile ? 1 : 0, req.showPhoto === undefined ? null : req.showPhoto ? 1 : 0, user.id)
      .run();
    await syncPhoto(c.env.DB, user.id, user.photoUrl ?? null);
  }
  if (sets.length > 0) {
    await c.env.DB.prepare(`UPDATE user_stats SET ${sets.join(", ")} WHERE user_id = ?`).bind(...values, user.id).run();
  }
  // «Новости о приложении» (docs/NEWS.md, этап 4): сколько выключают, видно в журналах Cloudflare.
  if (req.news !== undefined && req.news === stats.newsOff) logEvent(req.news ? "news_on" : "news_off", { uid: user.id, where: "app" });

  const fresh = (await loadStats(c.env.DB, user.id)) ?? stats;
  return c.json({ play: buildPlayInfo(fresh, await countUnseen(c.env.DB, user.id), now, await featuresFor(c.env, user.id), await profileConsent(c.env.DB, user.id)) });
});

// Таблица лидеров: «неделя» или «всё время». Выключатель в панели администратора (настройка «Таблица лидеров»).
playRoutes.get("/api/leaderboard", requireUser, async (c) => {
  if (!(await leaderboardOn(c.env, c.get("user").id))) return c.json({ error: "feature_disabled" }, 404);
  const board = c.req.query("board") ?? "week";
  if (board !== "week" && board !== "all") return c.json({ error: "bad_request" }, 400);
  const now = nowSeconds();
  const viewer = await statsFor(c.env, c.get("user"), now);
  return c.json(await buildLeaderboard(c.env.DB, board as Board, viewer, now));
});

// Сравнение с теми, кто начал учиться в то же время: только числа, без имён.
playRoutes.get("/api/cohort", requireUser, async (c) => {
  const now = nowSeconds();
  const viewer = await statsFor(c.env, c.get("user"), now);
  return c.json(await buildCohort(c.env.DB, viewer, now));
});
