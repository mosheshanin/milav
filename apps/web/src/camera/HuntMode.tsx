import { useEffect, useRef, useState, type RefObject } from "react";
import { COLOR_WORD_IDS, HUNT_SIZE, catalogLessonId, labelToWord, type CameraFoundResponse, type ColorId, type Word } from "@milav/shared";
import { api } from "../api";
import { playWord } from "../lib/audio";
import { createColorSampler } from "./colorSample";
import { loadDetector } from "./detector";
import { createStableTracker } from "./stable";

const EVERY_MS = 150;
const COLOR_IDS_BY_WORD = new Map(Object.entries(COLOR_WORD_IDS).map(([color, id]) => [id, color as ColorId]));

/** Режим «Охота за словами»: пять заданий на день; найденное засчитывается само (предмет или цвет держится в кадре 0,5 с). */
export function HuntMode({ video, onFind }: { video: RefObject<HTMLVideoElement | null>; onFind: (wordId: string) => Promise<CameraFoundResponse | null> }) {
  const [tasks, setTasks] = useState<{ wordId: string; done: boolean }[] | null>(null);
  const [words, setWords] = useState<Map<string, Word>>(new Map());
  const [failed, setFailed] = useState(false);
  const taskIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;
    api
      .cameraHunt()
      .then(async (hunt) => {
        if (!alive) return;
        taskIds.current = new Set(hunt.tasks.filter((t) => !t.done).map((t) => t.wordId));
        setTasks(hunt.tasks);
        const lessonIds = [...new Set(hunt.tasks.map((t) => catalogLessonId(t.wordId)).filter((id): id is string => !!id))];
        const loaded = await Promise.all(lessonIds.map((id) => api.lesson(id).catch(() => null)));
        if (!alive) return;
        const map = new Map<string, Word>();
        for (const res of loaded) if (res && "words" in res.lesson) for (const w of res.lesson.words as Word[]) map.set(w.id, w);
        setWords(map);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Поиск: детектор (предметы) и измеритель цвета; каждый держит свою «устойчивую» находку 0,5 с.
  useEffect(() => {
    if (!tasks) return;
    let alive = true;
    let timer = 0;
    const objects = createStableTracker({ holdMs: 500, minScore: 0.5 });
    const colors = createStableTracker({ holdMs: 500, minScore: 0.5 });
    const sample = createColorSampler();
    let detect: ((frame: HTMLVideoElement, t: number) => { label: string; score: number }[]) | null = null;
    const mark = (wordId: string) => {
      if (!taskIds.current.has(wordId)) return;
      taskIds.current.delete(wordId);
      void onFind(wordId).then((r) => {
        if (!r) taskIds.current.add(wordId); // не дошло до сервера: попробуем при следующей находке
        else setTasks((prev) => prev?.map((t) => (t.wordId === wordId ? { ...t, done: true } : t)) ?? prev);
      });
    };
    // Детектор нужен, только если среди заданий есть предметы; цвета работают и без него.
    if (tasks.some((t) => !COLOR_IDS_BY_WORD.has(t.wordId))) {
      void loadDetector()
        .then((d) => {
          detect = (f, t) => d.detect(f, t);
        })
        .catch(() => undefined);
    }
    timer = window.setInterval(() => {
      if (!alive) return;
      const el = video.current;
      if (!el || el.videoWidth === 0) return;
      const now = performance.now();
      const color = sample(el);
      const stableColor = colors.push(now, color ? [{ label: color, score: 1 }] : []);
      if (stableColor) mark(COLOR_WORD_IDS[stableColor.label as ColorId]);
      if (detect) {
        const hits = detect(el, now).filter((d) => labelToWord(d.label));
        const stable = objects.push(now, hits);
        const entry = stable && labelToWord(stable.label);
        if (entry) mark(entry.wordId);
      }
    }, EVERY_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [tasks !== null, video, onFind]); // eslint-disable-line react-hooks/exhaustive-deps

  const doneCount = tasks?.filter((t) => t.done).length ?? 0;
  return (
    <div className="absolute inset-x-0 bottom-0 p-block" data-testid="hunt-panel">
      <div className="rounded-card bg-surface p-block shadow">
        {failed && <p className="text-center">Не удалось загрузить задания. Проверьте интернет.</p>}
        {!failed && !tasks && <p className="text-center text-ink-soft">Загружаю задания…</p>}
        {tasks && (
          <>
            <p className="mb-1 font-semibold" data-testid="hunt-count">
              {doneCount === HUNT_SIZE ? `Охота пройдена: ${HUNT_SIZE} из ${HUNT_SIZE}!` : `Найди: ${doneCount} из ${HUNT_SIZE}`}
            </p>
            <ul className="space-y-1">
              {tasks.map((t) => {
                const w = words.get(t.wordId);
                return (
                  <li key={t.wordId}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 text-left"
                      onClick={() => w && void playWord({ he: w.niqqud ?? w.he, audio: w.audio })}
                      data-testid={`hunt-task-${t.done ? "done" : "open"}`}
                    >
                      <span aria-hidden className={t.done ? "text-success" : "text-ink-soft"}>
                        {t.done ? "✓" : "○"}
                      </span>
                      <span dir="rtl" lang="he" className="font-hebrew text-xl font-bold">
                        {w?.he ?? "…"}
                      </span>
                      <span className="text-ink-soft">{w ? `${w.translit} · ${w.ru}` : ""}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
