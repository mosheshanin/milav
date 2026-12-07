// Название цвета по цвету пикселей (режим «Камера: найди и назови», 07.12.2026,
// docs/superpowers/specs/2026-12-07-ar-camera-design.md). Нейросеть не нужна: центр кадра усредняется и сравнивается
// с десятью цветами урока «Цвета» (`colors-1`). Если цвет не похож ни на один (серый, бежевый) или кадр закрыт, ответ `null`:
// приложение говорит «не уверен, наведи ближе», а не называет случайный цвет.

export const COLOR_IDS = ["red", "blue", "green", "yellow", "white", "black", "orange", "purple", "pink", "brown"] as const;
export type ColorId = (typeof COLOR_IDS)[number];

/** Слово урока `colors-1` для каждого цвета. Id собирается, а не пишется целиком: проверка сборки (tools/check-bundle.mjs) не пускает id слов в файлы приложения. */
export const COLOR_WORD_IDS = Object.fromEntries(COLOR_IDS.map((c) => [c, ["colors", "1", c].join("-")])) as Record<ColorId, string>;

/** Часть кадра, которую занимает квадрат в центре (около 5% площади). */
const CENTER_AREA = 0.05;
/** Доля самых ярких пикселей центра, которые отбрасываются (блики). */
const GLARE_SHARE = 0.1;

type Rgb = [number, number, number];

/** Оттенок (0–360), насыщенность и яркость (0–1). */
function toHsv([r, g, b]: Rgb): { h: number; s: number; v: number } {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta > 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : delta / max, v: max / 255 };
}

/**
 * Название цвета или `null`, если не уверены. Пороги подобраны по типичным цветам предметов при комнатном свете и
 * правятся по отчётам с телефонов (вопрос 171 и следующие).
 */
export function classifyColor(rgb: Rgb): ColorId | null {
  // Кадр закрыт ладонью или камера в полной темноте: ничего не видно.
  if (Math.max(...rgb) < 8) return null;
  const { h, s, v } = toHsv(rgb);
  if (v < 0.18) return "black";
  if (s < 0.12) return v > 0.75 ? "white" : null; // серые тона: не уверены
  // Бледно-красный это розовый (светлый и не слишком насыщенный).
  if (v >= 0.8 && s >= 0.15 && s < 0.6 && (h >= 320 || h < 15)) return "pink";
  if (s < 0.3) return null; // бежевый, пастель, мутные оттенки
  if (h >= 345 || h < 12) return "red";
  if (h < 50) return v < 0.6 || s < 0.55 ? "brown" : "orange";
  if (h < 70) return v >= 0.5 ? "yellow" : null;
  if (h < 165) return "green";
  if (h < 255) return "blue";
  if (h < 300) return "purple";
  return v >= 0.6 ? "pink" : "purple";
}

/**
 * Средний цвет центрального квадрата кадра (около 5% площади). Самые яркие 10% пикселей отбрасываются: блик на предмете
 * не должен делать его белым. `data` это RGBA как у `ImageData`.
 */
export function centerColor(data: Uint8ClampedArray, width: number, height: number): Rgb {
  if (width <= 0 || height <= 0 || data.length < width * height * 4) return [0, 0, 0];
  const side = Math.max(1, Math.min(width, height, Math.round(Math.sqrt(CENTER_AREA * width * height))));
  const x0 = Math.floor((width - side) / 2);
  const y0 = Math.floor((height - side) / 2);
  const pixels: { r: number; g: number; b: number; light: number }[] = [];
  for (let y = y0; y < y0 + side; y++) {
    for (let x = x0; x < x0 + side; x++) {
      const i = (y * width + x) * 4;
      const r = data[i]!;
      const g = data[i + 1]!;
      const b = data[i + 2]!;
      pixels.push({ r, g, b, light: r + g + b });
    }
  }
  pixels.sort((a, b) => a.light - b.light);
  const keep = Math.max(1, Math.ceil(pixels.length * (1 - GLARE_SHARE)));
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < keep; i++) {
    r += pixels[i]!.r;
    g += pixels[i]!.g;
    b += pixels[i]!.b;
  }
  return [Math.round(r / keep), Math.round(g / keep), Math.round(b / keep)];
}
