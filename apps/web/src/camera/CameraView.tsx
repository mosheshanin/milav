import { useEffect, useRef } from "react";
import { Header } from "../components/Header";

/** Живое видео с камеры. Режимы «цвета», «предметы» и «охота» добавляются поверх (docs/superpowers/plans/2026-12-07-ar-camera.md). */
export function CameraView({ stream, onBack }: { stream: MediaStream; onBack: () => void }) {
  const video = useRef<HTMLVideoElement>(null);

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
      <main className="relative mx-auto max-w-md" data-testid="camera-view">
        <video ref={video} autoPlay playsInline muted className="aspect-[3/4] w-full bg-black object-cover" data-testid="camera-video" />
      </main>
    </>
  );
}
