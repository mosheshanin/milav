// Лежит в api, как emoji-icons.test.ts: тесты сервера могут читать файлы с диска.
// Объёмные значки: у каждого имени есть картинка в каждом наборе, у каждого эмодзи главной и каждого бейджа есть своя модель.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BADGE_ICONS, statusLegend } from "@milav/shared";
import { homeEmojiList } from "../../web/src/lib/homeEmoji";
import { BADGE_ICON_MODEL, ICON3D_NAMES, iconForEmoji, iconSet, statusIcon } from "../../web/src/lib/icons3d";
import { PALETTES } from "../../web/src/lib/theme";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const SETS = ["classic", "chrome", "frost", "stickers", "zefir"];

describe("объёмные значки", () => {
  it("у каждого имени есть картинка в каждом наборе", () => {
    for (const set of SETS) for (const name of ICON3D_NAMES) expect(existsSync(at(`../../web/public/icons3d/${set}/${name}.webp`)), `${set}/${name}.webp`).toBe(true);
  });
  it("каждая цветовая схема берёт существующий набор", () => {
    for (const palette of PALETTES) expect(SETS, palette).toContain(iconSet(palette));
  });
  it("у каждого эмодзи главной есть своя модель (новое эмодзи: добавить в lib/icons3d.ts и отрисовать, tools/icons3d)", () => {
    for (const emoji of homeEmojiList()) expect(iconForEmoji(emoji), emoji).toBeTruthy();
  });
  it("у каждого бейджа есть своя модель", () => {
    for (const name of BADGE_ICONS) expect(ICON3D_NAMES, name).toContain(BADGE_ICON_MODEL[name]);
  });
  it("у каждого статуса есть своя фигура", () => {
    for (const row of statusLegend()) expect(statusIcon(row.key)).toBe(row.key);
  });
});
