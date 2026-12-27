import { useEffect, useRef, useState } from "react";
import { CircleCheck, Mic, Square } from "lucide-react";
import { SPEAK_PHRASE_MAX_MS, SPEAK_PHRASE_SILENCE_MS } from "@milav/shared";
import { ApiError } from "../api";
import { micPermission, primeAudio, type MicState } from "../lib/mic";
import { reportEvent } from "../lib/telemetry";
import { EQUALIZER_BARS, RecorderError, startRecording, type ActiveRecording } from "../lib/recorder";
import { MicAsk, MicDenied } from "./MicNotice";
import { AutoNextButton } from "./AutoNextButton";
import { Equalizer } from "./Equalizer";
import { Button } from "./ui";

/** После скольких неудач в обучении предлагаем отложить этап. */
const STUDY_FAILS_BEFORE_SKIP = 2;

type Phase = "idle" | "recording" | "checking" | "passed";

/** Что сервер ответил на запись голоса. В викторине сервер сам считает попытки и говорит, были ли они последними. */
export interface SpeakVerdict {
  match: boolean;
  heard: string;
  /** Викторина: попыток больше нет, ответ засчитан неверным. */
  final?: boolean;
  /** Викторина: сколько попыток осталось. */
  attemptsLeft?: number;
  /** Голоса на записи не слышно (тишина или выдумка распознавателя): попытка не потрачена, просим сказать ещё раз. */
  noSpeech?: boolean;
  /** Обучение: неудач уже достаточно, ученик может засчитать этап сам (`accept`). */
  canAccept?: boolean;
}

const BLOCKED_TEXT: Record<string, { title: string; hint: string }> = {
  speech_unavailable: {
    title: "Проверка произношения сейчас недоступна.",
    hint: "Попробуйте позже.",
  },
  speech_failed: {
    title: "Не удалось распознать запись.",
    hint: "Проверьте микрофон и попробуйте ещё раз.",
  },
  network: {
    title: "Нет связи с сервером.",
    hint: "Проверьте интернет и попробуйте ещё раз.",
  },
  rate_limited: {
    title: "Слишком много проверок подряд.",
    hint: "Подождите немного и попробуйте снова.",
  },
  answer_conflict: {
    title: "Ответ не удалось принять.",
    hint: "Попробуйте ещё раз.",
  },
};

/**
 * Запись голоса и проверка на сервере (`check` отправляет запись и возвращает ответ сервера).
 * study: сервер сам отмечает этап, `onPassed` получает ответ; после нескольких неудач можно отложить (`onGiveUp`).
 *        Если передан `onContinue`, после успеха остаётся «Верно!» с кнопкой «Дальше», которая сама срабатывает через 2 секунды.
 *        Когда сервер ответил `canAccept`, появляется «Я произношу верно, засчитать» (`accept`, 27.12.2026).
 * quiz: попытки считает сервер; когда они кончились, вызывается `onFailed` с ответом сервера,
 *       а `onGiveUp` вызывается, если ученик сам отказался от вопроса (нет микрофона, «Пропустить»).
 */
export function SpeakRecorder<R extends SpeakVerdict>({
  mode,
  check,
  accept,
  onPassed,
  onFailed,
  onGiveUp,
  onContinue,
  phrase = false,
}: {
  mode: "study" | "quiz";
  /** Фраза из нескольких слов: запись дольше и ждёт паузу подольше (SPEAK_PHRASE_MAX_MS, SPEAK_PHRASE_SILENCE_MS). */
  phrase?: boolean;
  check: (audio: Blob) => Promise<R>;
  /** Обучение: засчитать этап самому после нескольких неудач. */
  accept?: () => Promise<R>;
  onPassed: (response: R) => void;
  onFailed?: (response: R) => void;
  onGiveUp: () => void;
  /** Обучение: переход к следующему этапу после успеха (кнопка «Дальше» с автопереходом). */
  onContinue?: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [recording, setRecording] = useState<ActiveRecording | null>(null);
  const [fails, setFails] = useState(0);
  const [heard, setHeard] = useState<string | null>(null);
  /** Последняя запись без голоса: показываем «Голоса не слышно» вместо «Услышано: …». */
  const [silent, setSilent] = useState(false);
  /** Микрофон отдал мёртвую тишину (iPhone отнял его): он уже отпущен, следующее нажатие включит его заново. */
  const [micRestarted, setMicRestarted] = useState(false);
  /** Прошлую запись не отправили, потому что микрофон не услышал голоса: следующую отправим в любом случае. */
  const skippedSilent = useRef(false);
  /** Квиз: сколько попыток осталось по словам сервера (null, пока не было неудачных). */
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  /** Сервер разрешил засчитать этап самому. */
  const [canAccept, setCanAccept] = useState(false);
  /** Этап засчитан самим учеником: вместо «Верно!» нейтральный текст. */
  const [accepted, setAccepted] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [bars, setBars] = useState<number[]>(() => new Array<number>(EQUALIZER_BARS).fill(0));
  const active = useRef<ActiveRecording | null>(null);
  const alive = useRef(true);
  const [mic, setMic] = useState<MicState | "checking">("checking");
  const [starting, setStarting] = useState(false);

  // Если экран закрыли во время записи, останавливаем её, освобождаем микрофон и ничего не отправляем.
  useEffect(() => {
    void micPermission().then((state) => alive.current && setMic(state));
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      void active.current?.stop();
    };
  }, []);

  async function begin() {
    if (starting) return;
    // Звуковой движок для эквалайзера на iPhone запускается только прямо по нажатию, до любых ожиданий.
    primeAudio();
    setStarting(true);
    setHeard(null);
    setSilent(false);
    setMicRestarted(false);
    try {
      // Запись остановится сама: после паузы в речи или через SPEAK_MAX_MS (у фразы SPEAK_PHRASE_*); можно и вручную.
      const rec = await startRecording(
        phrase ? { onLevels: setBars, maxMs: SPEAK_PHRASE_MAX_MS, silenceMs: SPEAK_PHRASE_SILENCE_MS } : { onLevels: setBars },
      );
      active.current = rec;
      setMic("granted");
      setRecording(rec);
      setPhase("recording");
      void finish(rec);
    } catch (e) {
      const problem = e instanceof RecorderError ? e.problem : "unsupported";
      // Сколько учеников не может включить микрофон и на каких платформах: без этого этап «говори» не пройти.
      reportEvent("mic_problem", problem);
      setMic(problem);
    } finally {
      setStarting(false);
    }
  }

  async function finish(rec: ActiveRecording) {
    const blob = await rec.finished;
    if (!alive.current) return;
    active.current = null;
    setRecording(null);
    // Микрофон был мёртв (ровная тишина без шума): запись бесполезна, её не отправляем и попытку не тратим.
    // Микрофон уже отпущен, следующее нажатие возьмёт свежий поток, как после перезапуска приложения.
    if (rec.deadInput()) {
      reportEvent("mic_problem", "dead");
      setMicRestarted(true);
      setPhase("idle");
      return;
    }
    // Микрофон не услышал голоса: не отправляем запись (Whisper на тишине выдумывает «תודה רבה», а квота общая на всех).
    // Только один раз подряд: если микрофон слишком тихий и порог не срабатывает, следующая запись всё равно уйдёт на сервер.
    if (rec.voiceHeard() === false && !skippedSilent.current) {
      skippedSilent.current = true;
      setSilent(true);
      setPhase("idle");
      return;
    }
    skippedSilent.current = false;
    setPhase("checking");
    try {
      const result = await check(blob);
      if (result.match) {
        setPhase(onContinue ? "passed" : "idle");
        setHeard(null);
        onPassed(result);
        return;
      }
      if (result.canAccept) setCanAccept(true);
      if (result.noSpeech) {
        setSilent(true);
        setPhase("idle");
        if (mode === "study") setFails(fails + 1);
        return;
      }
      setHeard(result.heard);
      setFails(fails + 1);
      setAttemptsLeft(result.attemptsLeft ?? null);
      setPhase("idle");
      if (mode === "quiz" && result.final) onFailed?.(result);
    } catch (e) {
      setPhase("idle");
      setBlocked(e instanceof ApiError ? e.code : "network");
    }
  }

  async function acceptMyself() {
    if (!accept || phase !== "idle" || starting) return;
    setPhase("checking");
    try {
      const result = await accept();
      if (!alive.current) return;
      setAccepted(true);
      setHeard(null);
      setSilent(false);
      setPhase(onContinue ? "passed" : "idle");
      onPassed(result);
    } catch (e) {
      setPhase("idle");
      setBlocked(e instanceof ApiError ? e.code : "network");
    }
  }

  const skipLabel = mode === "quiz" ? "Пропустить (засчитается как ошибка)" : "Отложить этап";

  if (mic === "denied" || mic === "unsupported") {
    return <MicDenied kind={mic} onRetry={() => void begin()} onSkip={onGiveUp} skipLabel={skipLabel} />;
  }

  // Доступ ещё не давали: сначала понятное приглашение, а системный запрос появится после нажатия.
  if (mic === "prompt" && phase === "idle" && !blocked) {
    return (
      <MicAsk
        onAllow={() => void begin()}
        busy={starting}
        onSkip={() => {
          // Сколько учеников откладывает «Говори» прямо с приглашения (сравнить с mic_problem и воронкой новичков).
          reportEvent("speak_later", mode);
          onGiveUp();
        }}
        skipLabel={mode === "quiz" ? skipLabel : "Не сейчас, к следующему шагу"}
        skipHint={mode === "quiz" ? undefined : "Слово засчитается, когда вернётесь к «Говори»"}
      />
    );
  }

  if (blocked) {
    const text = BLOCKED_TEXT[blocked] ?? { title: "Проверка произношения не сработала.", hint: "Попробуйте ещё раз." };
    return (
      <div className="flex flex-col items-center gap-block text-center" role="alert">
        <p className="font-semibold text-danger">{text.title}</p>
        <p className="text-sm text-ink-soft">{text.hint}</p>
        <Button onClick={() => setBlocked(null)} data-testid="speak-retry">
          Попробовать снова
        </Button>
        <Button variant="ghost" onClick={onGiveUp} data-testid="speak-skip">
          {skipLabel}
        </Button>
      </div>
    );
  }

  if (phase === "passed" && onContinue) {
    return (
      <div className="flex flex-col items-stretch gap-block text-center" data-testid="speak-passed">
        <p className="flex items-center justify-center gap-2 font-semibold text-success" role="status">
          <CircleCheck className="size-icon" aria-hidden />
          {accepted ? "Засчитано, идём дальше." : "Верно! Произношение засчитано."}
        </p>
        <AutoNextButton tone="success" running onNext={onContinue} testId="speak-next">
          Дальше
        </AutoNextButton>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-block text-center">
      {phase === "recording" && recording ? (
        <div className="flex w-full flex-col items-center gap-2" data-testid="recording">
          <Equalizer bars={bars} />
          <p className="font-semibold text-success">Идёт запись. Скажите слово.</p>
          <TimeBar maxMs={recording.maxMs} />
          <Button variant="ghost" onClick={() => void recording.stop()} data-testid="speak-stop">
            <Square className="size-icon" aria-hidden />
            Остановить
          </Button>
        </div>
      ) : (
        <Button onClick={() => void begin()} disabled={phase === "checking"} className="min-w-56" data-testid="speak-start">
          <Mic className="size-icon" aria-hidden />
          {phase === "checking" ? "Проверяем…" : fails > 0 ? "Ещё раз" : "Записать"}
        </Button>
      )}

      {micRestarted && (
        <p className="text-danger" role="status" data-testid="speak-mic-restarted">
          Микрофон не отвечал, мы включили его заново. Нажмите «Записать» ещё раз.
        </p>
      )}
      {silent && (
        <p className="text-danger" role="status" data-testid="speak-silence">
          Голоса не слышно. Скажите слово громче и поднесите телефон ближе.
        </p>
      )}
      {heard !== null && (
        <p className="text-danger" role="status">
          Услышано: «{heard || "тишина"}». Не совпало со словом. Скажите отчётливо и не торопясь.
        </p>
      )}
      {mode === "quiz" && attemptsLeft !== null && attemptsLeft > 0 && (
        <p className="text-sm text-ink-soft">Осталась попытка: {attemptsLeft}</p>
      )}
      {accept && canAccept && phase !== "recording" && (
        <div className="flex w-full flex-col items-center gap-2">
          <p className="text-ink-soft">Короткие слова приложение иногда не узнаёт, даже если сказать их верно.</p>
          <Button variant="secondary" onClick={() => void acceptMyself()} disabled={phase === "checking" || starting} data-testid="speak-accept">
            Я произношу верно, засчитать
          </Button>
        </div>
      )}
      {/* Голоса не слышно: попытки не тратятся, поэтому с неработающим микрофоном без этой кнопки из вопроса не выйти. */}
      {(silent || micRestarted || (mode === "study" && fails >= STUDY_FAILS_BEFORE_SKIP)) && (
        <Button variant="ghost" onClick={onGiveUp} data-testid="speak-skip">
          {skipLabel}
        </Button>
      )}
    </div>
  );
}

/** Полоска оставшегося времени записи: плавно сжимается за maxMs. */
function TimeBar({ maxMs }: { maxMs: number }) {
  const [running, setRunning] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setRunning(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div className="h-1.5 w-48 overflow-hidden rounded-full bg-line" aria-hidden>
      <div
        className="h-full bg-success ease-linear"
        style={{ width: running ? "0%" : "100%", transition: `width ${maxMs}ms linear` }}
      />
    </div>
  );
}
