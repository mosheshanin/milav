// Детектор предметов: MediaPipe Object Detector (EfficientDet-Lite0), модель и библиотека лежат у нас в /camera/mp/.
// Кадры обрабатываются на устройстве и никуда не отправляются.

export interface Detection {
  label: string;
  score: number;
  /** Рамка в пикселях видео. */
  box: { x: number; y: number; w: number; h: number };
}

export interface Detector {
  detect(frame: HTMLVideoElement, t: number): Detection[];
}

declare global {
  interface Window {
    /** Подмена детектора для сквозного теста (tools/e2e-camera.mjs). */
    __milavFakeDetector?: Detector;
  }
}

/** Нужная нам часть MediaPipe (пакета с типами в проекте нет: библиотека подключается готовым файлом). */
export interface VisionLib {
  FilesetResolver: { forVisionTasks(base: string): Promise<unknown> };
  ImageClassifier: {
    createFromOptions(vision: unknown, options: object): Promise<{
      classify(frame: HTMLVideoElement): { classifications: { categories: { categoryName: string; score: number }[] }[] };
    }>;
  };
  ObjectDetector: {
    createFromOptions(vision: unknown, options: object): Promise<{
      detectForVideo(
        frame: HTMLVideoElement,
        t: number,
      ): { detections: { categories: { categoryName: string; score: number }[]; boundingBox?: { originX: number; originY: number; width: number; height: number } }[] };
    }>;
  };
}

export const MP_BASE = "/camera/mp";
const BASE = MP_BASE;
let cached: Promise<Detector> | null = null;

/** Загружает детектор один раз; при ошибке следующий вызов пробует снова. */
export function loadDetector(): Promise<Detector> {
  if (window.__milavFakeDetector) return Promise.resolve(window.__milavFakeDetector);
  cached ??= create().catch((error) => {
    cached = null;
    throw error;
  });
  return cached;
}

let visionCache: Promise<{ lib: VisionLib; vision: unknown }> | null = null;

/** Библиотека MediaPipe и её wasm, загружаются один раз на страницу (общие для детектора и классификатора). */
export function loadVision(): Promise<{ lib: VisionLib; vision: unknown }> {
  // Библиотека лежит готовым файлом рядом с моделью, поэтому подключается по адресу, а не через сборку.
  visionCache ??= (async () => {
    const lib = (await import(/* @vite-ignore */ `${BASE}/vision_bundle.mjs`)) as VisionLib;
    return { lib, vision: await lib.FilesetResolver.forVisionTasks(BASE) };
  })().catch((error) => {
    visionCache = null;
    throw error;
  });
  return visionCache;
}

async function create(): Promise<Detector> {
  const { lib, vision } = await loadVision();
  const options = (delegate: "GPU" | "CPU") => ({
    baseOptions: { modelAssetPath: `${BASE}/efficientdet_lite0.tflite`, delegate },
    runningMode: "VIDEO" as const,
    scoreThreshold: 0.4,
    maxResults: 3,
  });
  let detector;
  try {
    detector = await lib.ObjectDetector.createFromOptions(vision, options("GPU"));
  } catch {
    detector = await lib.ObjectDetector.createFromOptions(vision, options("CPU"));
  }
  return {
    detect(frame, t) {
      const result = detector.detectForVideo(frame, t);
      return result.detections.flatMap((d) => {
        const c = d.categories[0];
        const b = d.boundingBox;
        return c && b ? [{ label: c.categoryName, score: c.score, box: { x: b.originX, y: b.originY, w: b.width, h: b.height } }] : [];
      });
    },
  };
}
