import { useState, type RefObject } from "react";
import { pickAnswer, type Word } from "@milav/shared";
import { api } from "../api";
import { Button } from "../components/ui";
import { playWord } from "../lib/audio";
import { loadClassifier } from "./classifier";

/** Уверенность, с которой классификатор называет предмет. Ниже: «не узнал» (лучше промолчать, чем назвать чужое слово). */
const MIN_SCORE = 0.6;

type State = { phase: "idle" } | { phase: "busy" } | { phase: "found"; word: Word } | { phase: "unknown" } | { phase: "error" };

/** «Снять и узнать»: кадр замирает, классификатор называет предмет, даже если живой детектор его не знает. */
export function SnapMode({ video, onFind }: { video: RefObject<HTMLVideoElement | null>; onFind?: (wordId: string) => void }) {
  const [state, setState] = useState<State>({ phase: "idle" });

  const snap = async () => {
    const el = video.current;
    if (!el || el.videoWidth === 0) return;
    el.pause();
    setState({ phase: "busy" });
    try {
      const classifier = await loadClassifier();
      const entry = pickAnswer(classifier.classify(el), MIN_SCORE);
      if (!entry) return setState({ phase: "unknown" });
      const { lesson } = await api.lesson(entry.lessonId);
      const word = "words" in lesson ? lesson.words.find((w: Word) => w.id === entry.wordId) : undefined;
      setState(word ? { phase: "found", word } : { phase: "unknown" });
      if (word) onFind?.(word.id);
    } catch {
      setState({ phase: "error" });
    }
  };

  const again = () => {
    void video.current?.play().catch(() => undefined);
    setState({ phase: "idle" });
  };

  return (
    <div className="mx-auto max-w-md p-block" data-testid="snap-panel">
      {state.phase === "idle" && (
        <Button block onClick={() => void snap()} data-testid="snap-button">
          Снять и узнать
        </Button>
      )}
      {state.phase === "busy" && <div className="text-center text-ink-soft">Узнаю предмет…</div>}
      {state.phase === "found" && (
        <div className="space-y-2">
          <button
            type="button"
            className="block w-full rounded-card bg-surface p-block text-center shadow"
            onClick={() => void playWord({ he: state.word.niqqud ?? state.word.he, audio: state.word.audio })}
            data-testid="snap-word"
          >
            <span dir="rtl" lang="he" className="font-hebrew block text-4xl font-bold" data-testid="snap-he">
              {state.word.he}
            </span>
            <span className="block text-ink-soft">
              {state.word.translit} · {state.word.ru}
            </span>
          </button>
          <Button block onClick={again}>Снять ещё раз</Button>
        </div>
      )}
      {state.phase === "unknown" && (
        <div className="space-y-2" data-testid="snap-unknown">
          <div className="text-center">Не узнал. Попробуйте ближе или с другой стороны.</div>
          <Button block onClick={again}>Снять ещё раз</Button>
        </div>
      )}
      {state.phase === "error" && (
        <div className="space-y-2" data-testid="snap-error">
          <div className="text-center">Не удалось загрузить распознавание. Проверьте интернет.</div>
          <Button block onClick={again}>Попробовать снова</Button>
        </div>
      )}
    </div>
  );
}
