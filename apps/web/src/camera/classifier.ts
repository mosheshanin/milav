// «Снять и узнать»: MediaPipe Image Classifier (EfficientNet-Lite0, 1000 классов ImageNet), модель лежит у нас в /camera/mp/.
// Кадр обрабатывается на устройстве и никуда не отправляется.
import { loadVision, MP_BASE } from "./detector";

export interface Classifier {
  classify(frame: HTMLVideoElement): { label: string; score: number }[];
}

declare global {
  interface Window {
    /** Подмена классификатора для сквозного теста (tools/e2e-camera.mjs). */
    __milavFakeClassifier?: Classifier;
  }
}

let cached: Promise<Classifier> | null = null;

/** Загружает классификатор один раз (при первом нажатии «Снять»); при ошибке следующий вызов пробует снова. */
export function loadClassifier(): Promise<Classifier> {
  if (window.__milavFakeClassifier) return Promise.resolve(window.__milavFakeClassifier);
  cached ??= create().catch((error) => {
    cached = null;
    throw error;
  });
  return cached;
}

async function create(): Promise<Classifier> {
  const { lib, vision } = await loadVision();
  const options = (delegate: "GPU" | "CPU") => ({
    baseOptions: { modelAssetPath: `${MP_BASE}/efficientnet_lite0.tflite`, delegate },
    runningMode: "IMAGE" as const,
    maxResults: 5,
  });
  let classifier;
  try {
    classifier = await lib.ImageClassifier.createFromOptions(vision, options("GPU"));
  } catch {
    classifier = await lib.ImageClassifier.createFromOptions(vision, options("CPU"));
  }
  return {
    classify(frame) {
      const result = classifier.classify(frame);
      return (result.classifications[0]?.categories ?? []).map((c) => ({ label: c.categoryName, score: c.score }));
    },
  };
}
