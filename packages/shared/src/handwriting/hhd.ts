// Шаблоны из датасета рукописных букв HHD (Rabaev et al., ICFHR 2020, CC BY 3.0): около 5000 букв, написанных
// разными людьми ручкой на бумаге (курсив, как подсказка Gveret Levin). Картинки утончаются до линии тем же кодом,
// что шрифты (skeleton.ts), и сравниваются как облака точек; порядок штрихов распознавателю не нужен.
// Чистый TypeScript: используется инструментом tools/own-templates.ts (команды hhd) и тестами.
// Как получить картинки: docs/DEPLOY.md, «Шаблоны букв», «Датасет HHD».
import { HEBREW_LETTERS } from "../constants";
import { CLOUD_SIZE, RECOGNIZER, chamfer, featuresFromPoints, rank } from "./recognizer";
import { bitmapPoints, samplePoints, thin } from "./skeleton";
import type { RawTemplate } from "./templates";
import type { LetterFeatures, Template } from "./types";

/** Картинка из hhd-bitmaps.json (делает tools/hhd/convert.py): буква обрезана по чернилам, длинная сторона 100 px. */
export interface HhdImage {
  /** Часть датасета: обучающая (из неё берутся шаблоны) или проверочная (только для оценки). */
  split: "train" | "test";
  letter: string;
  /** `<часть>/<файл в датасете>`. */
  id: string;
  /** Высота и ширина чернил на исходном скане, px (до масштабирования). */
  inkHeight: number;
  inkWidth: number;
  width: number;
  height: number;
  /** Пиксели построчно, по биту на пиксель (1 = чернила), старший бит первый, base64. */
  bits: string;
}

/**
 * Шаблонов HHD на форму. Подобрано 01.12.2026 (`npm run templates -- hhd sweep`, slack 1.15, отсев HHD_MAX_RANK = 2):
 * 7 на форму дают на проверочной части HHD 70.1% верных и 4.9% чужих, на рисунках владельца 97.0% и 1.4%
 * (без шаблонов HHD: 58.0% и 7.0%, 94.1% и 1.7%). 10 на форму и больше уже хуже для рисунков владельца.
 */
export const HHD_TEMPLATES_PER_LETTER = 7;

// base64 вручную: общий код собирается без DOM и без типов Node (atob, Buffer недоступны всем сборкам).
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/=+$/, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let o = 0;
  for (const c of clean) {
    const v = B64.indexOf(c);
    if (v < 0) throw new Error("hhd-bitmaps.json: испорченный base64");
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (buffer >> bits) & 0xff;
    }
  }
  return out;
}

function toBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!;
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63]! : "=";
    out += i + 2 < bytes.length ? B64[n & 63]! : "=";
  }
  return out;
}

export function decodeHhdBitmap(image: HhdImage): Uint8Array {
  const raw = fromBase64(image.bits);
  const bitmap = new Uint8Array(image.width * image.height);
  for (let i = 0; i < bitmap.length; i++) bitmap[i] = (raw[i >> 3]! >> (7 - (i & 7))) & 1;
  return bitmap;
}

/** Обратное к decodeHhdBitmap (так же пакует tools/hhd/convert.py): по биту на пиксель, старший первый, base64. */
export function encodeHhdBitmap(bitmap: Uint8Array): string {
  const bytes = new Uint8Array(Math.ceil(bitmap.length / 8));
  bitmap.forEach((v, i) => {
    if (v) bytes[i >> 3]! |= 1 << (7 - (i & 7));
  });
  return toBase64(bytes);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 1;
}

/**
 * Как перевести высоту буквы на скане в `heightRatio` (высота относительно строки холста).
 * Строки на сканах нет, поэтому за единицу берётся медианная высота «א» в датасете, а масштаб подгоняется под
 * шаблоны владельца: медиана по формам отношения «высота у владельца / высота в HHD». Так ו, י, ן и конечные формы
 * сохраняют свою высоту относительно обычных букв.
 */
export interface HhdHeightScale {
  /** Медианная высота «א» на скане, px. */
  alefPx: number;
  /** Множитель к `inkHeight / alefPx`. */
  factor: number;
}

export function hhdHeightScale(images: HhdImage[], reference: { letter: string; heightRatio: number }[]): HhdHeightScale {
  const alefPx = median(images.filter((i) => i.letter === "א").map((i) => i.inkHeight));
  const ratios = HEBREW_LETTERS.flatMap((letter) => {
    const mine = reference.filter((t) => t.letter === letter).map((t) => t.heightRatio);
    const theirs = images.filter((i) => i.letter === letter).map((i) => i.inkHeight / alefPx);
    return mine.length && theirs.length ? [median(mine) / median(theirs)] : [];
  });
  return { alefPx, factor: ratios.length ? median(ratios) : 1 };
}

/** Признаки буквы с картинки: те же, что у шрифтовых шаблонов, высота по `hhdHeightScale`. */
export function hhdFeatures(image: HhdImage, scale: HhdHeightScale): LetterFeatures | null {
  const skeleton = thin(decodeHhdBitmap(image), image.width, image.height);
  const points = samplePoints(bitmapPoints(skeleton, image.width, image.height), CLOUD_SIZE);
  // Высота строки здесь не важна: heightRatio ниже заменяется на высоту со скана.
  const features = featuresFromPoints(points, image.height);
  if (!features) return null;
  const heightRatio = (image.inkHeight / scale.alefPx) * scale.factor;
  return { ...features, heightRatio: Math.min(5, Math.max(0.02, heightRatio)) };
}

/**
 * Номера `k` самых типичных начертаний (k-медоиды по расстоянию между облаками): жадный набор, потом обмены, пока
 * сумма расстояний от всех рисунков до ближайшего выбранного уменьшается. Случайности нет, результат повторяется.
 */
export function medoids(clouds: LetterFeatures[], k: number): number[] {
  const n = clouds.length;
  if (n <= k) return clouds.map((_, i) => i);
  const dist = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = chamfer(clouds[i]!.points, clouds[j]!.points);
      dist[i * n + j] = d;
      dist[j * n + i] = d;
    }
  }
  const cost = (chosen: number[]) => {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      let best = Infinity;
      for (const c of chosen) best = Math.min(best, dist[i * n + c]!);
      sum += best;
    }
    return sum;
  };

  const chosen: number[] = [];
  while (chosen.length < k) {
    let best = -1;
    let bestCost = Infinity;
    for (let c = 0; c < n; c++) {
      if (chosen.includes(c)) continue;
      const v = cost([...chosen, c]);
      if (v < bestCost) {
        bestCost = v;
        best = c;
      }
    }
    chosen.push(best);
  }
  let current = cost(chosen);
  let improved = true;
  while (improved) {
    improved = false;
    for (let a = 0; a < chosen.length; a++) {
      for (let c = 0; c < n; c++) {
        if (chosen.includes(c)) continue;
        const trial = chosen.slice();
        trial[a] = c;
        const v = cost(trial);
        if (v < current - 1e-9) {
          current = v;
          chosen.splice(0, chosen.length, ...trial);
          improved = true;
        }
      }
    }
  }
  return chosen.sort((a, b) => a - b);
}

export interface HhdSample {
  image: HhdImage;
  features: LetterFeatures;
}

/** Признаки всех картинок (пустые после утончения пропускаются). */
export function hhdSamples(images: HhdImage[], scale: HhdHeightScale): HhdSample[] {
  return images.flatMap((image) => {
    const features = hhdFeatures(image, scale);
    return features ? [{ image, features }] : [];
  });
}

const COORD_DECIMALS = 4;

/**
 * В датасете встречаются ошибки разметки (кружок ס в папке ן и наоборот). Картинка годится в шаблоны, только если
 * по шаблонам `reference` (шрифты и рисунки владельца) её буква входит в `HHD_MAX_RANK` самых похожих. Без отсева
 * кружок с меткой ן становится шаблоном, и нарисованная ס засчитывается вместо ן; отсев по первому месту оставляет
 * только то, что и так распознаётся, и почти не помогает (64–68% верных на HHD).
 */
export const HHD_MAX_RANK = 2;

export function isPlausibleSample(sample: HhdSample, reference: Template[], maxRank = HHD_MAX_RANK): boolean {
  const place = rank(sample.features, reference).findIndex((r) => r.letter === sample.image.letter);
  return place >= 0 && place < maxRank;
}

/**
 * Содержимое hhdTemplates.json: по `perLetter` типичных начертаний каждой формы из обучающей части, среди картинок,
 * прошедших `isPlausibleSample` (если `reference` пуст, проверки нет).
 */
export function buildHhdTemplates(
  samples: HhdSample[],
  reference: Template[],
  perLetter = HHD_TEMPLATES_PER_LETTER,
  maxRank = HHD_MAX_RANK,
): RawTemplate[] {
  const k = 10 ** COORD_DECIMALS;
  const round = (v: number) => Math.round(v * k) / k;
  return HEBREW_LETTERS.flatMap((letter) => {
    const own = samples.filter(
      (s) =>
        s.image.split === "train" &&
        s.image.letter === letter &&
        (reference.length === 0 || isPlausibleSample(s, reference, maxRank)),
    );
    return medoids(
      own.map((s) => s.features),
      perLetter,
    ).map((i) => {
      const { image, features } = own[i]!;
      return {
        letter,
        source: `hhd:${image.id}`,
        aspect: round(features.aspect),
        heightRatio: round(features.heightRatio),
        points: features.points.flatMap((p) => [round(p.x), round(p.y)]),
      };
    });
  });
}

export interface SampleReport {
  samples: number;
  /** Доля картинок, где своя буква принята. */
  acceptRate: number;
  /** Доля картинок, где своя буква самая похожая. */
  topRate: number;
  /** Доля принятых пар «написана X, а нужна Y». */
  falseAcceptRate: number;
  /** Чаще всего X больше похожа на Y, по убыванию. */
  confusions: { drawn: string; other: string; count: number }[];
}

/** Те же правила решения, что у checkLetter, на готовых признаках (картинки HHD из проверочной части). */
export function evaluateSamples(samples: { letter: string; features: LetterFeatures }[], templates: Template[]): SampleReport {
  let accepted = 0;
  let top1 = 0;
  let pairs = 0;
  let falsePairs = 0;
  const confusion = new Map<string, number>();
  for (const s of samples) {
    const ranking = rank(s.features, templates);
    const top = ranking[0];
    if (!top) continue;
    const ok = (r: { distance: number }) => r.distance <= RECOGNIZER.maxDistance && r.distance <= top.distance * RECOGNIZER.slack;
    if (top.letter === s.letter) top1++;
    else confusion.set(`${s.letter}>${top.letter}`, (confusion.get(`${s.letter}>${top.letter}`) ?? 0) + 1);
    for (const r of ranking) {
      if (r.letter === s.letter) {
        if (ok(r)) accepted++;
      } else {
        pairs++;
        if (ok(r)) falsePairs++;
      }
    }
  }
  const n = samples.length;
  return {
    samples: n,
    acceptRate: n ? accepted / n : 0,
    topRate: n ? top1 / n : 0,
    falseAcceptRate: pairs ? falsePairs / pairs : 0,
    confusions: [...confusion]
      .map(([key, count]) => {
        const [drawn = "", other = ""] = key.split(">");
        return { drawn, other, count };
      })
      .sort((a, b) => b.count - a.count || a.drawn.localeCompare(b.drawn)),
  };
}
