import { useCallback, useEffect, useRef, useState } from "react";
import { HUNT_SIZE, type CameraFoundResponse } from "@milav/shared";
import { api } from "../api";
import { startCelebration, type Celebration } from "../lib/confetti";
import { Header } from "../components/Header";
import { ColorMode } from "./ColorMode";
import { HuntMode } from "./HuntMode";
import { ObjectMode } from "./ObjectMode";
import { SnapMode } from "./SnapMode";

const MODES = [
  { id: "objects", title: "Предметы" },
  { id: "colors", title: "Цвета" },
  { id: "hunt", title: "Охота" },
] as const;

/** Живое видео с камеры и режимы «Предметы» и «Цвета». «Охота» даёт ежедневные задания (docs/superpowers/plans/2026-12-07-ar-camera.md). */
export function CameraView({ stream, onBack }: { stream: MediaStream; onBack: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [mode, setMode] = useState<(typeof MODES)[number]["id"]>("objects");

  // Находки: каждое слово отправляется на сервер один раз за посещение страницы (сервер засчитывает раз в сутки).
  const sent = useRef(new Set<string>());
  const fx = useRef<HTMLCanvasElement>(null);
  const party = useRef<Celebration | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const onFind = useCallback(async (wordId: string): Promise<CameraFoundResponse | null> => {
    // Уже отправляли в этот визит: для «Охоты» слово считается найденным (баллы начислены тогда же).
    if (sent.current.has(wordId)) return { counted: false, points: 0, done: 0 };
    sent.current.add(wordId);
    try {
      const r = await api.cameraFound(wordId);
      if (r.counted) {
        const all = r.done >= HUNT_SIZE;
        setToast(all ? `Охота пройдена: ${HUNT_SIZE} из ${HUNT_SIZE}!` : r.points > 0 ? "+1 балл" : "Найдено!");
        const canvas = fx.current;
        if (canvas) {
          party.current?.stop();
          party.current = startCelebration(canvas, { x: window.innerWidth / 2, y: window.innerHeight * 0.6 }, all || r.points > 0);
        }
      }
      return r;
    } catch {
      sent.current.delete(wordId);
      return null;
    }
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);
  useEffect(() => () => party.current?.stop(), []);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.srcObject = stream;
    void el.play().catch(() => {
      // Автозапуск без звука разрешён; если браузер всё же отказал, кадр появится после касания.
    });
    return () => {
      el.srcObject = null;
    };
  }, [stream]);

  return (
    <>
      <Header title="Камера" onBack={onBack} />
      <div className="mx-auto flex max-w-md gap-2 p-block" role="tablist">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            onClick={() => setMode(m.id)}
            data-testid={`camera-tab-${m.id}`}
            className={`flex-1 rounded-card border border-line p-2 font-semibold ${mode === m.id ? "bg-accent text-surface" : "bg-surface text-ink"}`}
          >
            {m.title}
          </button>
        ))}
      </div>
      <main className="relative mx-auto max-w-md" data-testid="camera-view">
        <video ref={video} autoPlay playsInline muted className="aspect-[3/4] w-full bg-ink object-cover" data-testid="camera-video" />
        {mode === "objects" && <ObjectMode video={video} onFind={onFind} />}
        {mode === "colors" && <ColorMode video={video} onFind={onFind} />}
        {mode === "hunt" && <HuntMode video={video} onFind={onFind} />}
        {toast && (
          <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center" data-testid="camera-toast">
            <span className="rounded-full bg-success px-4 py-2 font-bold text-surface shadow">{toast}</span>
          </div>
        )}
      </main>
      <SnapMode video={video} onFind={onFind} />
      <canvas ref={fx} aria-hidden className="pointer-events-none fixed inset-0 z-40 size-full" style={{ display: "none" }} />
    </>
  );
}
