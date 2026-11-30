import { describe, expect, it } from "vitest";
import {
  buildHhdTemplates,
  decodeHhdBitmap,
  encodeHhdBitmap,
  evaluateSamples,
  hhdFeatures,
  hhdHeightScale,
  isPlausibleSample,
  medoids,
  type HhdImage,
  type HhdSample,
} from "./hhd";
import { buildTemplates } from "./templates";
import type { LetterFeatures } from "./types";

/** Картинка из строк вида "..##..": # — чернила. */
function image(letter: string, rows: string[], inkHeight = 100, split: HhdImage["split"] = "train", id = "x"): HhdImage {
  const width = rows[0]!.length;
  const height = rows.length;
  const bitmap = Uint8Array.from(rows.join(""), (c) => (c === "#" ? 1 : 0));
  return { split, letter, id: `${split}/${id}`, inkHeight, inkWidth: width, width, height, bits: encodeHhdBitmap(bitmap) };
}

const bar = (h: number) => Array.from({ length: h }, (_, y) => (y === 0 || y === h - 1 ? "........" : "...##..."));
const box = (n: number) =>
  Array.from({ length: n }, (_, y) => (y === 0 || y === n - 1 ? ".".repeat(n) : y === 1 || y === n - 2 ? "." + "#".repeat(n - 2) + "." : "." + "#" + ".".repeat(n - 4) + "#" + "."));

describe("картинки HHD", () => {
  it("биты раскладываются построчно, старший бит первый (как пакует convert.py: numpy.packbits + base64)", () => {
    // 1 0 1 0 0 1 -> 0b10100100 = 0xA4 -> "pA=="
    expect(encodeHhdBitmap(Uint8Array.from([1, 0, 1, 0, 0, 1]))).toBe("pA==");
    const img = image("ו", ["#.#", "..#"]);
    expect([...decodeHhdBitmap(img)]).toEqual([1, 0, 1, 0, 0, 1]);
  });

  it("base64 туда и обратно для любой длины", () => {
    for (const n of [1, 7, 8, 9, 16, 23, 24, 25, 100]) {
      const bitmap = Uint8Array.from({ length: n }, (_, i) => ((i * 7) % 3 === 0 ? 1 : 0));
      const img: HhdImage = { split: "train", letter: "א", id: "t", inkHeight: 1, inkWidth: n, width: n, height: 1, bits: encodeHhdBitmap(bitmap) };
      expect([...decodeHhdBitmap(img)]).toEqual([...bitmap]);
    }
  });

  it("высота считается от медианной «א» и подгоняется под шаблоны владельца", () => {
    const imgs = [image("א", box(10), 50), image("א", box(10), 50), image("ו", bar(12), 50), image("ן", bar(12), 100)];
    const scale = hhdHeightScale(imgs, [
      { letter: "א", heightRatio: 1.2 },
      { letter: "ו", heightRatio: 1.2 },
      { letter: "ן", heightRatio: 2.4 },
    ]);
    expect(scale.alefPx).toBe(50);
    expect(scale.factor).toBeCloseTo(1.2);
    expect(hhdFeatures(imgs[3]!, scale)!.heightRatio).toBeCloseTo(2.4);
    expect(hhdFeatures(imgs[2]!, scale)!.heightRatio).toBeCloseTo(1.2);
  });
});

describe("типичные начертания (k-медоиды)", () => {
  const cloud = (dx: number): LetterFeatures => ({ points: [{ x: dx, y: 0 }], aspect: 1, heightRatio: 1 });

  it("из двух групп берёт по середине каждой, результат повторяется", () => {
    const clouds = [cloud(0), cloud(0.01), cloud(0.02), cloud(1), cloud(1.01), cloud(1.02)];
    expect(medoids(clouds, 2)).toEqual([1, 4]);
    expect(medoids(clouds, 2)).toEqual(medoids(clouds, 2));
  });

  it("если картинок не больше k, берёт все", () => {
    expect(medoids([cloud(0), cloud(1)], 5)).toEqual([0, 1]);
  });
});

describe("отсев ошибок разметки", () => {
  const scale = { alefPx: 100, factor: 1 };
  const sample = (img: HhdImage): HhdSample => ({ image: img, features: hhdFeatures(img, scale)! });
  const reference = buildTemplates(
    buildHhdTemplates([sample(image("ו", bar(12))), sample(image("ס", box(10)))], [], 1).map((t) => ({ ...t, source: "font:test" })),
  );

  it("кружок с меткой ו при maxRank 1 не годится, палочка годится", () => {
    expect(isPlausibleSample(sample(image("ו", box(10))), reference, 1)).toBe(false);
    expect(isPlausibleSample(sample(image("ו", bar(14))), reference, 1)).toBe(true);
  });

  it("в шаблоны идут только обучающие и прошедшие отсев картинки", () => {
    const samples = [
      sample(image("ו", bar(14), 100, "train", "a")),
      sample(image("ו", box(10), 100, "train", "b")),
      sample(image("ו", bar(13), 100, "test", "c")),
    ];
    expect(buildHhdTemplates(samples, reference, 5, 1).map((t) => t.source)).toEqual(["hhd:train/a"]);
  });

  it("оценка на готовых признаках: своя буква принята, чужая нет", () => {
    const r = evaluateSamples([{ letter: "ו", features: sample(image("ו", bar(14))).features }], reference);
    expect(r.acceptRate).toBe(1);
    expect(r.topRate).toBe(1);
    expect(r.falseAcceptRate).toBe(0);
  });
});
