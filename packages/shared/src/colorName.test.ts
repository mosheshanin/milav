// Определение цвета для режима «Камера» (07.12.2026, docs/superpowers/plans/2026-12-07-ar-camera.md, задача 2).
import { describe, expect, it } from "vitest";
import { centerColor, classifyColor, COLOR_IDS, COLOR_WORD_IDS } from "./colorName";

describe("classifyColor: 10 цветов урока", () => {
  const cases: [string, [number, number, number], string][] = [
    ["красный", [220, 30, 30], "red"],
    ["синий", [30, 60, 200], "blue"],
    ["зелёный", [40, 160, 60], "green"],
    ["жёлтый", [240, 220, 40], "yellow"],
    ["белый", [245, 245, 245], "white"],
    ["чёрный", [20, 20, 20], "black"],
    ["оранжевый", [250, 140, 20], "orange"],
    ["фиолетовый", [130, 60, 170], "purple"],
    ["розовый", [250, 150, 190], "pink"],
    ["коричневый", [120, 75, 40], "brown"],
  ];
  it.each(cases)("%s", (_name, rgb, id) => {
    expect(classifyColor(rgb)).toBe(id);
  });

  it("серый и бежевый: не уверен", () => {
    expect(classifyColor([128, 128, 128])).toBeNull();
    expect(classifyColor([200, 180, 150])).toBeNull();
  });

  it("тёмный шум это чёрный, а почти полная темнота (кадр закрыт) «не уверен»", () => {
    expect(classifyColor([25, 22, 24])).toBe("black");
    expect(classifyColor([4, 3, 5])).toBeNull();
  });

  it("светлый и тёмный оттенки того же цвета не меняют название", () => {
    expect(classifyColor([255, 120, 120])).not.toBe("red"); // розовый, не красный
    expect(classifyColor([150, 20, 20])).toBe("red");
    expect(classifyColor([100, 200, 100])).toBe("green");
  });
});

describe("COLOR_WORD_IDS", () => {
  it("десять разных цветов и десять разных слов (существование слов в уроке проверяет apps/api/src/arCamera.test.ts)", () => {
    expect(COLOR_IDS).toHaveLength(10);
    expect(new Set(COLOR_IDS.map((c) => COLOR_WORD_IDS[c])).size).toBe(10);
  });
});

/** Кадр width×height одного цвета. */
function frame(width: number, height: number, rgb: [number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([...rgb, 255], i * 4);
  return data;
}
function setPixel(data: Uint8ClampedArray, width: number, x: number, y: number, rgb: [number, number, number]) {
  data.set([...rgb, 255], (y * width + x) * 4);
}

describe("centerColor", () => {
  it("однородный кадр даёт свой цвет", () => {
    expect(centerColor(frame(64, 64, [30, 60, 200]), 64, 64)).toEqual([30, 60, 200]);
  });

  it("смотрит только в центр: красная рамка не мешает синему центру", () => {
    const data = frame(64, 64, [220, 30, 30]);
    for (let y = 24; y < 40; y++) for (let x = 24; x < 40; x++) setPixel(data, 64, x, y, [30, 60, 200]);
    expect(classifyColor(centerColor(data, 64, 64))).toBe("blue");
  });

  it("блик (около 5% белых пикселей в центре) не меняет цвет", () => {
    const data = frame(64, 64, [30, 60, 200]);
    for (let i = 0; i < 8; i++) setPixel(data, 64, 30 + i, 32, [255, 255, 255]);
    expect(classifyColor(centerColor(data, 64, 64))).toBe("blue");
  });

  it("пустой или слишком маленький кадр не падает", () => {
    expect(centerColor(new Uint8ClampedArray(0), 0, 0)).toEqual([0, 0, 0]);
    expect(centerColor(frame(1, 1, [10, 20, 30]), 1, 1)).toEqual([10, 20, 30]);
  });
});
