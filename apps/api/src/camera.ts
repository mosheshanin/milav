// Камера «Охота за словами» (07.12.2026, docs/superpowers/specs/2026-12-07-ar-camera-design.md): набор из 5 заданий на день
// и учёт находок. Находка слова из каталога камеры засчитывается один раз в сутки (день по поясу ученика) и даёт 1 верный
// ответ в счёт баллов за повторение (10 ответов = 1 балл, потолка нет: решение владельца). Кадры на сервер не приходят.
import { Hono } from "hono";
import {
  CAMERA_CATALOG,
  HUNT_SIZE,
  buildHunt,
  creditPoints,
  localEpochDay,
  type CameraFoundResponse,
  type CameraHuntResponse,
} from "@milav/shared";
import type { AppEnv } from "./env";
import { requireUser } from "./auth";
import { parseJson, readBodyLimited } from "./body";
import { loadLearned, creditStatement } from "./repeat";
import { nowSeconds, arCameraOn, statsFor } from "./play";
import { rateLimit } from "./rateLimit";
import { logEvent } from "./telemetry";

async function readJson<T>(request: Request): Promise<T | null> {
  const bytes = await readBodyLimited(request, 2 * 1024);
  return bytes ? parseJson<T>(bytes) : null;
}

export const cameraRoutes = new Hono<AppEnv>();
const CATALOG = new Set(CAMERA_CATALOG);

/** Набор дня и слова, найденные сегодня. Выученные слова ученика берутся одним запросом (до 100 параметров не доходит). */
async function huntFor(env: AppEnv["Bindings"], userId: number, day: string): Promise<CameraHuntResponse> {
  const learned = (await loadLearned(env.DB, userId)).map((i) => i.wordId);
  const ids = buildHunt({ userId, day, learnedWordIds: learned, catalog: CAMERA_CATALOG });
  const { results } = await env.DB.prepare("SELECT word_id FROM camera_finds WHERE user_id = ? AND day = ?").bind(userId, day).all<{ word_id: string }>();
  const done = new Set(results.map((r) => r.word_id));
  return { day, tasks: ids.map((wordId) => ({ wordId, done: done.has(wordId) })) };
}

cameraRoutes.get("/api/camera/hunt", requireUser, async (c) => {
  const user = c.get("user");
  if (!(await arCameraOn(c.env, user.id))) return c.json({ error: "feature_off" }, 403);
  const now = nowSeconds();
  const stats = await statsFor(c.env, user, now);
  const day = String(localEpochDay(stats.tz, now * 1000));
  return c.json(await huntFor(c.env, user.id, day));
});

cameraRoutes.post("/api/camera/found", requireUser, rateLimit("camera"), async (c) => {
  const user = c.get("user");
  if (!(await arCameraOn(c.env, user.id))) return c.json({ error: "feature_off" }, 403);
  const body = await readJson<{ wordId?: unknown }>(c.req.raw);
  const wordId = body?.wordId;
  if (typeof wordId !== "string" || wordId.length > 128 || !CATALOG.has(wordId)) return c.json({ error: "bad_word" }, 400);

  const now = nowSeconds();
  const stats = await statsFor(c.env, user, now);
  const day = String(localEpochDay(stats.tz, now * 1000));
  const db = c.env.DB;
  // Запись находки и начисление в одном пакете: счёт растёт, только если находка новая (changes() относится к INSERT).
  const [written] = await db.batch([
    db.prepare("INSERT OR IGNORE INTO camera_finds (user_id, day, word_id) VALUES (?, ?, ?)").bind(user.id, day, wordId),
    creditStatement(db, user.id, { repeats: 0, mastered: 0, credit: 1 }, now, true),
  ]);
  const counted = (written?.meta?.changes ?? 0) > 0;
  const hunt = await huntFor(c.env, user.id, day);
  const response: CameraFoundResponse = {
    counted,
    points: counted ? creditPoints(stats.repeatCredit + 1) - creditPoints(stats.repeatCredit) : 0,
    done: hunt.tasks.filter((t) => t.done).length,
  };
  logEvent("camera_found", { uid: user.id, word: wordId, counted, points: response.points, done: response.done, of: HUNT_SIZE });
  return c.json(response);
});
