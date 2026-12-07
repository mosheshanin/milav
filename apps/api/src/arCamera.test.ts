// Выключатель «Камера: найди и назови» (07.12.2026, docs/superpowers/specs/2026-12-07-ar-camera-design.md).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AMBIGUOUS_LABELS, COLOR_IDS, COLOR_WORD_IDS, CLASS_LABELS, OBJECT_LABELS } from "@milav/shared";
import { beforeEach, describe, expect, it } from "vitest";
import type { Bindings } from "./env";
import { api, ctx, resetHarness } from "./test-utils/harness";

const OWNER = 9001;
const STUDENT = 9002;
beforeEach(() => resetHarness());

const env = (): Bindings => ({ ...ctx.env, ADMIN_IDS: `${OWNER}` });
const json = { "Content-Type": "application/json" };
const meOf = async (as: number) => (await (await api("/api/me", { as }, env())).json()) as any;
const setMode = (key: string, value: string) =>
  api("/api/admin/config", { method: "PUT", as: OWNER, body: JSON.stringify({ key, value }), headers: json }, env());

describe("выключатель arCamera", () => {
  it("по умолчанию «команда»: ученику выключено, владельцу включено", async () => {
    expect((await meOf(STUDENT)).play.features.arCamera).toBe(false);
    expect((await meOf(OWNER)).play.features.arCamera).toBe(true);
  });

  it("«все» открывает ученику, «выкл.» закрывает всем, включая владельца", async () => {
    await setMode("arCamera", "all");
    expect((await meOf(STUDENT)).play.features.arCamera).toBe(true);
    await setMode("arCamera", "off");
    expect((await meOf(STUDENT)).play.features.arCamera).toBe(false);
    expect((await meOf(OWNER)).play.features.arCamera).toBe(false);
  });

  it("камера не зависит от выключателя повторения слов", async () => {
    await setMode("arCamera", "all");
    await setMode("repeat", "off");
    expect((await meOf(STUDENT)).play.features.arCamera).toBe(true);
  });
});

describe("слова цветов для камеры", () => {
  it("у каждого цвета есть слово в уроке colors-1", () => {
    const file = fileURLToPath(new URL("../../../content/lessons/colors-1.json", import.meta.url));
    const lesson = JSON.parse(readFileSync(file, "utf8")) as { words: { id: string }[] };
    const ids = new Set(lesson.words.map((w) => w.id));
    for (const color of COLOR_IDS) expect(ids.has(COLOR_WORD_IDS[color]), color).toBe(true);
  });
});

describe("слова предметов для камеры", () => {
  it("каждое слово таблицы есть в своём уроке, неоднозначные метки в таблице не стоят", () => {
    for (const entry of [...OBJECT_LABELS, ...CLASS_LABELS]) {
      const file = fileURLToPath(new URL(`../../../content/lessons/${entry.lessonId}.json`, import.meta.url));
      const lesson = JSON.parse(readFileSync(file, "utf8")) as { id: string; words: { id: string }[] };
      expect(lesson.id).toBe(entry.lessonId);
      expect(lesson.words.some((w) => w.id === entry.wordId), entry.label).toBe(true);
      expect(Object.keys(AMBIGUOUS_LABELS)).not.toContain(entry.label);
    }
  });
});
