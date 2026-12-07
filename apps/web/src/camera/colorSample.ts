import { centerColor, classifyColor, type ColorId } from "@milav/shared";

/** Сторона кадра, в который сжимается видео для измерения цвета (центр кадра не искажается). */
const SAMPLE = 64;

/** Измеритель цвета по центру кадра. Возвращает название цвета, null («не уверен») или undefined (кадра ещё нет). */
export function createColorSampler(): (video: HTMLVideoElement | null) => ColorId | null | undefined {
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE;
  canvas.height = SAMPLE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return (video) => {
    if (!ctx || !video || video.videoWidth === 0) return undefined;
    ctx.drawImage(video, 0, 0, SAMPLE, SAMPLE);
    return classifyColor(centerColor(ctx.getImageData(0, 0, SAMPLE, SAMPLE).data, SAMPLE, SAMPLE));
  };
}
