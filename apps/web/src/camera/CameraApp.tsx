import { useEffect, useRef, useState } from "react";
import { AppProvider, useApp } from "../AppContext";
import { Header } from "../components/Header";
import { Button, Card, Notice } from "../components/ui";
import { cameraErrorHelp, type CameraHelp } from "../lib/cameraHelp";
import { useBackButton } from "../lib/useBackButton";
import { getTelegram } from "../telegram";
import { CameraView } from "./CameraView";

/** Назад из камеры: на главную основного приложения (отдельная страница, поэтому обычный переход). */
const goHome = () => window.location.assign(`/${window.location.search}`);

/** Страница `/camera/`: профиль, проверка выключателя, своё приглашение, затем камера. */
export function CameraApp() {
  return (
    <AppProvider
      fallback={(load) => {
        if (load.state === "loading") return <Notice title="Загрузка…" />;
        if (load.state === "no-auth") {
          return <Notice title="Откройте приложение в Telegram">Камера работает внутри мини-приложения Milav.</Notice>;
        }
        if (load.code === "unauthorized") {
          return <Notice title="Не удалось войти">Закройте приложение и откройте его снова из Telegram.</Notice>;
        }
        return <Notice title="Нет связи с сервером">Проверьте интернет и откройте приложение снова.</Notice>;
      }}
    >
      <CameraGate />
    </AppProvider>
  );
}

function CameraGate() {
  const { me } = useApp();
  useBackButton(goHome);
  if (!me.play.features.arCamera) {
    return (
      <Notice title="Камера пока недоступна">
        <p>Этот режим ещё проверяется. Скоро он появится у всех.</p>
        <Button className="mt-block" onClick={goHome} data-testid="camera-home">
          На главную
        </Button>
      </Notice>
    );
  }
  return <CameraStart />;
}

type Phase = { name: "intro" } | { name: "starting" } | { name: "live"; stream: MediaStream } | { name: "error"; help: CameraHelp };

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

/** Приглашение, запрос камеры и отпускание камеры при выходе. */
function CameraStart() {
  const [phase, setPhase] = useState<Phase>({ name: "intro" });
  const streamRef = useRef<MediaStream | null>(null);

  // Камера отпускается при закрытии страницы и при уходе с экрана: индикатор камеры гаснет.
  useEffect(() => {
    const release = () => {
      stopStream(streamRef.current);
      streamRef.current = null;
    };
    window.addEventListener("pagehide", release);
    return () => {
      window.removeEventListener("pagehide", release);
      release();
    };
  }, []);

  async function start() {
    setPhase({ name: "starting" });
    const platform = getTelegram()?.platform;
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhase({ name: "error", help: cameraErrorHelp({ name: "NotFoundError" }, platform) });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current = stream;
      setPhase({ name: "live", stream });
    } catch (e) {
      setPhase({ name: "error", help: cameraErrorHelp({ name: e instanceof Error ? e.name : "Error" }, platform) });
    }
  }

  if (phase.name === "live") return <CameraView stream={phase.stream} onBack={goHome} />;

  return (
    <>
      <Header title="Камера" onBack={goHome} />
      <main className="mx-auto flex max-w-md flex-col gap-block p-block pb-section" data-testid="camera-intro">
        {phase.name === "error" ? (
          <Card className="flex flex-col gap-3" data-testid="camera-error">
            <h2 className="text-lg font-bold">{phase.help.title}</h2>
            <ol className="flex list-decimal flex-col gap-2 pl-5">
              {phase.help.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <Button block onClick={start} data-testid="camera-retry">
              Попробовать снова
            </Button>
          </Card>
        ) : (
          <Card className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">Найди и назови</h2>
            <p>Наведите камеру на предмет, и приложение подскажет, как он называется на иврите.</p>
            <p className="text-sm text-ink-soft">Видео остаётся на вашем телефоне: оно не отправляется и не сохраняется.</p>
            <Button block disabled={phase.name === "starting"} onClick={start} data-testid="camera-start">
              {phase.name === "starting" ? "Включаю…" : "Включить камеру"}
            </Button>
          </Card>
        )}
      </main>
    </>
  );
}
