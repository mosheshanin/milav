import { useEffect, useRef, useState, type RefObject } from "react";
import { centerColor, classifyColor, COLOR_WORD_IDS, type ColorId, type Word } from "@milav/shared";
import { api } from "../api";
import { playWord } from "../lib/audio";

/** Сторона кадра, в который сжимается видео для измерения цвета (центр кадра не искажается). */
const SAMPLE = 64;
/** Как часто измеряем цвет, мс. */
const EVERY_MS = 150;
/** Сколько измерений подряд должны совпасть, чтобы название сменилось (без мелькания на границе цветов). */
const HOLD = 2;

/** Режим «Цвета»: прицел в центре кадра и название цвета на иврите. Слова берутся из урока `colors-1` по API. */
export function ColorMode({ video }: { video: RefObject<HTMLVideoElement | null> }) {
  const [words, setWords] = useState<Map<string, Word> | null>(null);
  const [failed, setFailed] = useState(false);
  // undefined: ещё не измеряли, null: не уверены, иначе название цвета.
  const [color, setColor] = useState<ColorId | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    api
      .lesson("colors-1")
      .then(({ lesson }) => {
        // Урок «Цвета» обычный (не алфавит): слова лежат в `words`.
        if (alive && "words" in lesson) setWords(new Map(lesson.words.map((w: Word) => [w.id, w])));
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE;
    canvas.height = SAMPLE;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    let candidate: ColorId | null | undefined;
    let streak = 0;
    const timer = window.setInterval(() => {
      const el = video.current;
      if (!el || el.videoWidth === 0) return;
      ctx.drawImage(el, 0, 0, SAMPLE, SAMPLE);
      const { data } = ctx.getImageData(0, 0, SAMPLE, SAMPLE);
      const seen = classifyColor(centerColor(data, SAMPLE, SAMPLE));
      streak = seen === candidate ? streak + 1 : 1;
      candidate = seen;
      if (streak >= HOLD) setColor(seen);
    }, EVERY_MS);
    return () => window.clearInterval(timer);
  }, [video]);

  const word = color ? words?.get(COLOR_WORD_IDS[color]) : undefined;

  return (
    <>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
        <div className="size-12 rounded-full border-2 border-surface outline outline-1 outline-ink" />
      </div>
      <div className="absolute inset-x-0 bottom-0 p-block" data-testid="color-panel">
        {failed ? (
          <div className="rounded-card bg-surface p-block text-center">Не удалось загрузить слова. Проверьте интернет.</div>
        ) : word ? (
          <button
            type="button"
            className="block w-full rounded-card bg-surface p-block text-center shadow"
            onClick={() => void playWord({ he: word.niqqud ?? word.he, audio: word.audio })}
            data-testid="color-word"
          >
            <span dir="rtl" lang="he" className="font-hebrew block text-4xl font-bold" data-testid="color-he">
              {word.he}
            </span>
            <span className="block text-ink-soft">
              {word.translit} · {word.ru}
            </span>
          </button>
        ) : (
          <div className="rounded-card bg-surface p-block text-center" data-testid="color-hint">
            {color === null ? "Не уверен, наведите ближе" : "Наведите прицел на цветной предмет"}
          </div>
        )}
      </div>
    </>
  );
}
