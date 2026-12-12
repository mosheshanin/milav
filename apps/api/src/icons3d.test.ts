// Лежит в api, как emoji-icons.test.ts: тесты сервера могут читать файлы с диска.
// Объёмные значки: у каждого имени есть картинка в каждом наборе, CSS собран из этих файлов, статусы совпадают с фигурами.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { statusLegend } from "@milav/shared";
import { ICON3D_NAMES, statusIcon } from "../../web/src/components/Icon3D";
import { PALETTES } from "../../web/src/lib/theme";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const css = readFileSync(at("../../web/src/icons3d.generated.css"), "utf8");
const SETS = ["classic", "chrome", "frost", "stickers", "zefir"];

describe("объёмные значки", () => {
  it("у каждого имени есть картинка в каждом наборе", () => {
    for (const set of SETS) for (const name of ICON3D_NAMES) expect(existsSync(at(`../../web/public/icons3d/${set}/${name}.webp`)), `${set}/${name}.webp`).toBe(true);
  });
  it("CSS знает каждое имя и каждую цветовую схему (после новых картинок: npm run icons3d:css)", () => {
    for (const name of ICON3D_NAMES) expect(css, name).toContain(`.icon3d[data-icon="${name}"]`);
    for (const palette of PALETTES) expect(css, palette).toContain(`:root[data-palette="${palette}"]`);
  });
  it("у каждого статуса есть своя фигура", () => {
    for (const row of statusLegend()) expect(statusIcon(row.key)).toBe(row.key);
  });
});
