// Аватары Telegram через наш сервер (12.12.2026). Ссылка `https://t.me/i/userpic/...` из initData при открытии
// перенаправляет на CDN Telegram, а политика безопасности приложения (CSP) такие картинки блокирует. Поэтому
// приложение просит картинку у нас (`/api/avatar/<размер>/<файл>`), сервер берёт её у Telegram и отдаёт с кэшем.
// Отдаём только фото тех, у кого включено «Моё фото из Telegram» (по умолчанию включено с 16.12.2026): это не открытый прокси.
import { Hono } from "hono";
import { cleanPhotoUrl } from "@milav/shared";
import type { AppEnv } from "./env";

export const avatarRoutes = new Hono<AppEnv>();

const MAX_BYTES = 1_000_000;
/** SVG не отдаём: из нашего адреса его можно было бы открыть как страницу. */
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

avatarRoutes.get("/api/avatar/:size/:file", async (c) => {
  const url = cleanPhotoUrl(`https://t.me/i/userpic/${c.req.param("size")}/${c.req.param("file")}`);
  if (!url) return c.json({ error: "not_found" }, 404);
  const allowed = await c.env.DB.prepare("SELECT 1 AS ok FROM users WHERE photo_url = ? AND show_photo = 1 LIMIT 1")
    .bind(url)
    .first<{ ok: number }>();
  if (!allowed) return c.json({ error: "not_found" }, 404);

  let upstream: Response;
  try {
    upstream = await fetch(url, { redirect: "follow" });
  } catch {
    return c.json({ error: "upstream_failed" }, 502);
  }
  const type = (upstream.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  const length = Number(upstream.headers.get("content-length") ?? 0);
  if (!upstream.ok || !IMAGE_TYPES.has(type) || length > MAX_BYTES) return c.json({ error: "not_found" }, 404);
  const body = await upstream.arrayBuffer();
  if (body.byteLength > MAX_BYTES) return c.json({ error: "not_found" }, 404);
  return new Response(body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
