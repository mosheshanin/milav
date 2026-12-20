// Похвала за самый первый пройденный этап (20.12.2026, lib/firstStep.ts): конфетти и плашка внизу экрана, как у
// новостей геймификации (PlayToast). Уходит сама; при «уменьшить движение» конфетти нет, плашка остаётся.
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { startCelebration } from "../lib/confetti";
import { firstStepText } from "../lib/firstStep";
import { haptic } from "../lib/haptic";
import { Icon3D } from "./Icon3D";

export function FirstStepToast({ letter, onDone }: { letter: boolean; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    haptic("success");
    const party = canvas.current
      ? startCelebration(canvas.current, { x: window.innerWidth / 2, y: window.innerHeight * 0.55 }, false)
      : null;
    const t = window.setTimeout(onDone, 4500);
    return () => {
      window.clearTimeout(t);
      party?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      <canvas ref={canvas} aria-hidden className="pointer-events-none fixed inset-0 z-40 size-full" style={{ display: "none" }} />
      <div
        role="status"
        data-testid="first-step"
        className="animate-sheet pointer-events-none fixed inset-x-block bottom-toast z-20 mx-auto flex max-w-md items-center gap-3 rounded-card border border-line bg-surface p-block shadow-lg"
      >
        <Icon3D name="footprints" className="size-12" />
        <div className="min-w-0 flex-1 text-sm">
          <div className="font-semibold text-success">Первый шаг сделан!</div>
          <div>{firstStepText(letter)}</div>
        </div>
        <button type="button" onClick={onDone} aria-label="Закрыть" className="pointer-events-auto flex size-10 items-center justify-center text-ink-soft">
          <X className="size-icon" aria-hidden />
        </button>
      </div>
    </>
  );
}
