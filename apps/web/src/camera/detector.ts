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
interface VisionLib {
  FilesetResolver: { forVisionTasks(base: string): Promise<unknown> };
  ObjectDetector: {
    createFromOptions(vision: unknown, options: object): Promise<{
      detectForVideo(
        frame: HTMLVideoElement,
        t: number,
      ): { detections: { categories: { categoryName: string; score: number }[]; boundingBox?: { originX: number; originY: number; width: number; height: number } }[] };
    }>;
  };
}

const BASE = "/camera/mp";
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

async function create(): Promise<Detector> {
  // Библиотека лежит готовым файлом рядом с моделью, поэтому подключается по адресу, а не через сборку.
  const lib = (await import(/* @vite-ignore */ `${BASE}/vision_bundle.mjs`)) as VisionLib;
  const vision = await lib.FilesetResolver.forVisionTasks(BASE);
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
