import { useEffect, useRef, useState, type RefObject } from "react";
import { labelToWord, type Word } from "@milav/shared";
import { api } from "../api";
import { playWord } from "../lib/audio";
import { loadDetector, type Detection } from "./detector";
import { createStableTracker } from "./stable";

const EVERY_MS = 100;

/** Пересчёт рамки из пикселей видео в пиксели экрана (видео обрезается по `object-cover`). */
function toScreen(box: Detection["box"], video: HTMLVideoElement) {
  const dw = video.clientWidth;
  const dh = video.clientHeight;
  const scale = Math.max(dw / video.videoWidth, dh / video.videoHeight);
  const ox = (video.videoWidth * scale - dw) / 2;
  const oy = (video.videoHeight * scale - dh) / 2;
  return { x: box.x * scale - ox, y: box.y * scale - oy, w: box.w * scale, h: box.h * scale };
}

/** Режим «Предметы»: рамка вокруг предмета и подпись на иврите. Слова берутся из уроков по API. */
export function ObjectMode({ video, onFind }: { video: RefObject<HTMLVideoElement | null>; onFind?: (wordId: string) => void }) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [found, setFound] = useState<{ label: string; word: Word } | null>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const cache = useRef(new Map<string, Promise<Map<string, Word>>>());

  useEffect(() => {
    let alive = true;
    let timer = 0;
    const tracker = createStableTracker({ holdMs: 500, minScore: 0.5 });
    const words = (lessonId: string) => {
      let p = cache.current.get(lessonId);
      if (!p) {
        p = api.lesson(lessonId).then(({ lesson }) => new Map("words" in lesson ? lesson.words.map((w: Word) => [w.id, w]) : []));
        cache.current.set(lessonId, p);
      }
      return p;
    };
    loadDetector()
      .then((detector) => {
        if (!alive) return;
        setStatus("ready");
        timer = window.setInterval(() => {
          const el = video.current;
          const canvas = overlay.current;
          if (!el || !canvas || el.videoWidth === 0) return;
          const now = performance.now();
          // Подписываем только предметы из таблицы слов.
          const hits = detector.detect(el, now).filter((d) => labelToWord(d.label));
          const stable = tracker.push(now, hits);
          canvas.width = el.clientWidth;
          canvas.height = el.clientHeight;
          const ctx = canvas.getContext("2d");
          ctx?.clearRect(0, 0, canvas.width, canvas.height);
          if (!stable) {
            setFound(null);
            return;
          }
          const hit = hits.find((d) => d.label === stable.label);
          if (hit && ctx) {
            const r = toScreen(hit.box, el);
            ctx.lineWidth = 3;
            ctx.strokeStyle = getComputedStyle(canvas).color;
            ctx.strokeRect(r.x, r.y, r.w, r.h);
          }
          const entry = labelToWord(stable.label);
          if (!entry) return;
          onFind?.(entry.wordId);
          void words(entry.lessonId)
            .then((map) => {
              const word = map.get(entry.wordId);
              if (alive && word) setFound((prev) => (prev?.word.id === word.id ? prev : { label: stable.label, word }));
            })
            .catch(() => undefined);
        }, EVERY_MS);
      })
      .catch(() => {
        if (alive) setStatus("error");
      });
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [video, onFind]);

  const word = found?.word;
  return (
    <>
      <canvas ref={overlay} className="pointer-events-none absolute inset-0 size-full text-accent" aria-hidden />
      <div className="absolute inset-x-0 bottom-0 p-block" data-testid="object-panel">
        {word ? (
          <button
            type="button"
            className="block w-full rounded-card bg-surface p-block text-center shadow"
            onClick={() => void playWord({ he: word.niqqud ?? word.he, audio: word.audio })}
            data-testid="object-word"
          >
            <span dir="rtl" lang="he" className="font-hebrew block text-4xl font-bold" data-testid="object-he">
              {word.he}
            </span>
            <span className="block text-ink-soft">
              {word.translit} · {word.ru}
            </span>
          </button>
        ) : (
          <div className="rounded-card bg-surface p-block text-center" data-testid="object-hint">
            {status === "loading" && "Загружаю распознавание предметов…"}
            {status === "ready" && "Наведите камеру на предмет и держите ровно"}
            {status === "error" && "Не удалось загрузить распознавание. Проверьте интернет или откройте вкладку «Цвета»."}
          </div>
        )}
      </div>
    </>
  );
}
