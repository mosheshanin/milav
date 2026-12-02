// Сборка дайджест-статьи «Что нового» (этап 3): вид, вступление, предел медиа, запасной текст, проверка запроса.
import { describe, expect, it } from "vitest";
import { NEWS, type NewsMediaFile } from "./news";
import {
  DIGEST_MEDIA_MAX,
  buildNewsDigest,
  digestButton,
  digestDay,
  digestFits,
  digestIntro,
  digestLabel,
  digestPostText,
  newsForChannel,
  parseDigestRequest,
  type DigestSource,
} from "./newsDigest";
import { EMPTY_NEWS_STATUS } from "./news";

const photo = (id: string, n: number): NewsMediaFile => ({ file: `news/${id}/0${n}-shot.png`, kind: "photo", width: 780, height: 1688, bytes: 1000 });
const video = (id: string): NewsMediaFile => ({ file: `news/${id}/01-clip.mp4`, kind: "video", width: 780, height: 1688, bytes: 5000 });
const source = (i: number, media: NewsMediaFile[]): DigestSource => ({ ...NEWS[i]!, media });

describe("дайджест: вступление и даты", () => {
  it("даты по-русски, вступление с диапазоном и числом новинок", () => {
    expect(digestDay("2026-12-01")).toBe("1 декабря");
    expect(digestDay("2026-11-24")).toBe("24 ноября");
    expect(digestIntro([{ date: "2026-12-01" }, { date: "2026-11-24" }])).toBe(
      "С 24 ноября по 1 декабря в Milav появилось 2 новинки. Рассказываем, что изменилось и где это найти.",
    );
    expect(digestIntro([{ date: "2026-12-01" }])).toMatch(/^1 декабря в Milav появилась 1 новинка\./);
    expect(digestIntro(Array.from({ length: 12 }, () => ({ date: "2026-12-02" })))).toMatch(/^2 декабря в Milav появилось 12 новинок\./);
    expect(digestIntro(Array.from({ length: 21 }, () => ({ date: "2026-12-02" })))).toMatch(/появилась 21 новинка/);
  });

  it("метка ссылки по израильскому дню: поздний вечер по UTC уже следующий день", () => {
    expect(digestLabel(new Date("2026-12-02T10:00:00Z"))).toBe("news-20261202");
    expect(digestLabel(new Date("2026-12-02T22:30:00Z"))).toBe("news-20261203");
    expect(digestButton(new Date("2026-12-02T10:00:00Z"))).toEqual({ text: "Открыть Milav", url: "https://t.me/milavbotbot?startapp=news-20261202" });
  });
});

describe("дайджест: вид статьи", () => {
  it("заголовок, вступление, оглавление, у новинки заголовок, снимок, текст и «Где найти», подпись внизу", () => {
    const a = source(0, [photo(NEWS[0]!.id, 1)]);
    const b = source(1, [photo(NEWS[1]!.id, 1), video(NEWS[1]!.id)]);
    const c = source(5, []);
    const d = buildNewsDigest([a, b, c], "https://milav.app");
    const types = d.blocks.map((x) => x.type);
    expect(types).toEqual([
      "heading", "paragraph", "list",
      "divider", "heading", "photo", "paragraph", "paragraph",
      "divider", "heading", "slideshow", "paragraph",
      "divider", "heading", "paragraph",
      "divider", "footer",
    ]);
    expect(d.blocks[2]).toEqual({ type: "list", items: [a, b, c].map((n) => ({ blocks: [{ type: "paragraph", text: n.title }] })) });
    expect(d.blocks[5]).toEqual({ type: "photo", photo: { type: "photo", media: `https://milav.app/${a.media[0]!.file}` } });
    expect(d.blocks[7]).toEqual({ type: "paragraph", text: [{ type: "bold", text: "Где найти: " }, a.where] });
    const show = d.blocks[10];
    expect(show?.type === "slideshow" && show.blocks.map((x) => x.type)).toEqual(["photo", "video"]);
    expect(show?.type === "slideshow" && show.blocks[1]).toEqual({
      type: "video",
      video: { type: "video", media: `https://milav.app/${b.media[1]!.file}`, width: 780, height: 1688, supports_streaming: true },
    });
    expect(d.media).toBe(3);
    expect(d.mediaDropped).toBe(0);
    expect(digestFits(d)).toBe(true);
  });

  it("одна новинка — без оглавления", () => {
    const d = buildNewsDigest([source(0, [])], "https://milav.app");
    expect(d.blocks.map((x) => x.type)).not.toContain("list");
  });

  it("медиа не больше 50: у каждой новинки остаётся обложка, лишнее отбрасывается с конца", () => {
    const items = NEWS.slice(0, 10).map((n, i) => source(i, Array.from({ length: 8 }, (_, k) => photo(n.id, k + 1))));
    const d = buildNewsDigest(items, "https://milav.app");
    expect(d.media).toBe(DIGEST_MEDIA_MAX);
    expect(d.mediaDropped).toBe(80 - DIGEST_MEDIA_MAX);
    // У последней новинки хотя бы обложка.
    const lastHeading = d.blocks.map((x, i) => (x.type === "heading" && x.text === items[9]!.title ? i : -1)).filter((i) => i >= 0).pop()!;
    expect(["photo", "slideshow"]).toContain(d.blocks[lastHeading + 1]!.type);
    expect(digestFits(d)).toBe(true);
  });

  it("длина считается по тексту, как у Telegram", () => {
    const d = buildNewsDigest([source(0, [])], "https://milav.app");
    const n = NEWS[0]!;
    const expected = "Что нового в Milav".length + digestIntro([n]).length + n.title.length + n.text.length + "Где найти: ".length + n.where!.length + "Milav — иврит для русскоязычных прямо в Telegram.".length;
    expect(d.length).toBe(expected);
  });
});

describe("дайджест: прочее", () => {
  it("в канал идут только не рассказанные там и не отмеченные «Не рассказываем»", () => {
    expect(newsForChannel(EMPTY_NEWS_STATUS)).toBe(true);
    expect(newsForChannel({ ...EMPTY_NEWS_STATUS, botAt: 1 })).toBe(true);
    expect(newsForChannel({ ...EMPTY_NEWS_STATUS, channelAt: 1 })).toBe(false);
    expect(newsForChannel({ ...EMPTY_NEWS_STATUS, skipped: true })).toBe(false);
  });

  it("запасной текст для «Пост в канал»: жирные заголовки и «Где найти»", () => {
    const text = digestPostText([NEWS[0]!, NEWS[1]!]);
    expect(text.startsWith("**Что нового в Milav**\n\n")).toBe(true);
    expect(text).toContain(`**${NEWS[0]!.title}**\n${NEWS[0]!.text}\nГде найти: ${NEWS[0]!.where}`);
    expect(text).toContain(`**${NEWS[1]!.title}**\n${NEWS[1]!.text}`);
  });

  it("проверка запроса панели", () => {
    expect(parseDigestRequest({ target: "me", ids: ["a"] })).toEqual({ target: "me", ids: ["a"] });
    expect(parseDigestRequest({ target: "channel", ids: ["a", "b"], channel: "@x", silent: true })).toEqual({ target: "channel", ids: ["a", "b"], channel: "@x", silent: true });
    expect(parseDigestRequest({ target: "me", ids: ["a"], silent: false })).toEqual({ target: "me", ids: ["a"] });
    for (const bad of [null, [], "x", { target: "me" }, { target: "me", ids: [] }, { target: "me", ids: [1] }, { target: "me", ids: ["a", "a"] }, { target: "bot", ids: ["a"] }, { target: "me", ids: ["a"], channel: 5 }]) {
      expect(parseDigestRequest(bad)).toBeNull();
    }
  });
});
