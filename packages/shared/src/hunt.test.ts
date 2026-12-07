import { describe, expect, it } from "vitest";
import { CAMERA_CATALOG, buildHunt } from "./hunt";
import { COLOR_WORD_IDS } from "./colorName";

const learned = (n: number) => CAMERA_CATALOG.filter((id) => !Object.values(COLOR_WORD_IDS).includes(id)).slice(0, n);

describe("buildHunt", () => {
  it("пять разных заданий, тот же ученик и день дают тот же набор, другой день другой", () => {
    const l = learned(20);
    const a = buildHunt({ userId: 7, day: "20000", learnedWordIds: l, catalog: CAMERA_CATALOG });
    expect(a).toHaveLength(5);
    expect(new Set(a).size).toBe(5);
    expect(buildHunt({ userId: 7, day: "20000", learnedWordIds: l, catalog: CAMERA_CATALOG })).toEqual(a);
    expect(buildHunt({ userId: 7, day: "20001", learnedWordIds: l, catalog: CAMERA_CATALOG })).not.toEqual(a);
  });

  it("невыученное слово не попадает, слова не из каталога тоже", () => {
    const l = learned(8);
    const set = buildHunt({ userId: 1, day: "1", learnedWordIds: [...l, "nope-1-x"], catalog: CAMERA_CATALOG });
    for (const id of set) expect(l).toContain(id);
  });

  it("при трёх выученных словах набор добирается цветами без повторов", () => {
    const l = learned(3);
    const set = buildHunt({ userId: 3, day: "5", learnedWordIds: l, catalog: CAMERA_CATALOG });
    expect(set).toHaveLength(5);
    expect(new Set(set).size).toBe(5);
    for (const id of l) expect(set).toContain(id);
    expect(set.filter((id) => !l.includes(id)).every((id) => Object.values(COLOR_WORD_IDS).includes(id))).toBe(true);
  });

  it("совсем без выученных слов задания это цвета", () => {
    const set = buildHunt({ userId: 3, day: "5", learnedWordIds: [], catalog: CAMERA_CATALOG });
    expect(set).toHaveLength(5);
    expect(set.every((id) => Object.values(COLOR_WORD_IDS).includes(id))).toBe(true);
  });
});
