// Аватары Telegram через наш сервер (avatar.ts): только фото согласившихся, только картинки, чужие адреса не пускаем.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ctx, meOf, resetHarness } from "./test-utils/harness";

const PATH = "/api/avatar/320/AbC_123-xyz.svg";
const URL_T = "https://t.me/i/userpic/320/AbC_123-xyz.svg";

beforeEach(() => resetHarness());
afterEach(() => vi.unstubAllGlobals());

async function consent(photo: string | null, flags: { show?: number; lb?: number }) {
  await meOf(41);
  await ctx.env.DB.prepare("UPDATE users SET photo_url = ?, show_photo = ?, lb_profile = ? WHERE id = 41").bind(photo, flags.show ?? 0, flags.lb ?? 0).run();
}

function telegram(type: string, body = "x", extra: Record<string, string> = {}) {
  const fetchMock = vi.fn(async () => new Response(body, { status: 200, headers: { "content-type": type, ...extra } }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("аватар через сервер", () => {
  it("отдаёт картинку согласившегося и кэширует", async () => {
    await consent(URL_T, { show: 1 });
    const fetchMock = telegram("image/jpeg", "jpegdata");
    const res = await api(PATH);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toContain("max-age=86400");
    expect(await res.text()).toBe("jpegdata");
    expect(fetchMock).toHaveBeenCalledWith(URL_T, { redirect: "follow" });
  });

  it("согласие только на фамилию (lb_profile) фото не открывает: с 16.12.2026 фото только по «Моё фото»", async () => {
    await consent(URL_T, { lb: 1 });
    const fetchMock = telegram("image/png");
    expect((await api(PATH)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("без согласия, с чужим адресом и не по шаблону это 404, на Telegram не ходит", async () => {
    await consent(URL_T, {});
    const fetchMock = telegram("image/jpeg");
    expect((await api(PATH)).status).toBe(404);
    await consent(URL_T, { show: 1 });
    expect((await api("/api/avatar/320/other.svg")).status).toBe(404);
    expect((await api("/api/avatar/320/..%2F..%2Fsecret.svg")).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("не картинка, svg и слишком большой файл не отдаются; сбой Telegram это 502", async () => {
    await consent(URL_T, { show: 1 });
    telegram("text/html");
    expect((await api(PATH)).status).toBe(404);
    telegram("image/svg+xml");
    expect((await api(PATH)).status).toBe(404);
    telegram("image/jpeg", "x", { "content-length": "5000000" });
    expect((await api(PATH)).status).toBe(404);
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("net"))));
    expect((await api(PATH)).status).toBe(502);
  });
});
