import { useEffect, useRef, useState } from "react";
import { Header } from "../components/Header";
import { ColorMode } from "./ColorMode";
import { ObjectMode } from "./ObjectMode";
import { SnapMode } from "./SnapMode";

const MODES = [
  { id: "objects", title: "Предметы" },
  { id: "colors", title: "Цвета" },
] as const;

/** Живое видео с камеры и режимы «Предметы» и «Цвета». Режим «охота» добавляется поверх (docs/superpowers/plans/2026-12-07-ar-camera.md). */
export function CameraView({ stream, onBack }: { stream: MediaStream; onBack: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [mode, setMode] = useState<(typeof MODES)[number]["id"]>("objects");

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
        {mode === "objects" ? <ObjectMode video={video} /> : <ColorMode video={video} />}
      </main>
      <SnapMode video={video} />
    </>
  );
}
