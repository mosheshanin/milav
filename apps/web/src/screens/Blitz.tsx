import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import {
  BLITZ_BATCH,
  BLITZ_FETCH,
  BLITZ_MAX_ANSWERS,
  REPEAT_POINT_EVERY,
  blitzCorrect,
  type BlitzAnswerRequest,
  type BlitzCard,
  type BlitzSessionResponse,
  type RepeatWord,
} from "@milav/shared";
import { ApiError, api } from "../api";
import { useApp } from "../AppContext";
import { Header } from "../components/Header";
import { Button, Card, Notice } from "../components/ui";
import { haptic } from "../lib/haptic";
import { startBurn, type Burn } from "../lib/burn";
import { startCelebration, type Celebration } from "../lib/confetti";
import { loadTiltLevel, motionEnabled, motionSupported, startMotion } from "../lib/motion";
import { createCalibrator, createTiltTracker, type Vec } from "../lib/tilt";
import { useBackButton } from "../lib/useBackButton";

type Load = { kind: "loading" } | { kind: "error"; fewWords?: boolean } | { kind: "ready"; session: BlitzSessionResponse };

/**
 * «Быстрый круг»: карточки «верна ли пара?» по всем выученным словам, ответ наклоном телефона (вправо «верно», влево
 * «неверно») или кнопками (на компьютере и если датчика нет только они). Коробки слов не двигаются; за каждые 10 верных
 * ответов 1 балл, потолка нет (решение владельца 07.12.2026). Ответы уходят на сервер пачками, он проверяет и считает баллы.
 */
export function Blitz({ onBack }: { onBack: () => void }) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  /** Номер круга: «Ещё круг» собирает новые карточки (перезагрузка вернула бы на главную). */
  const [round, setRound] = useState(0);
  useBackButton(onBack);

  useEffect(() => {
    let alive = true;
    setLoad({ kind: "loading" });
    api.blitzSession().then(
      (session) => alive && setLoad({ kind: "ready", session }),
      (e) => alive && setLoad({ kind: "error", fewWords: e instanceof ApiError && e.status === 409 }),
    );
    return () => {
      alive = false;
    };
  }, [round]);

  if (load.kind === "loading") return <Notice title="Собираем карточки…" />;
  if (load.kind === "error") {
    return (
      <>
        <Header title="Быстрый круг" onBack={onBack} />
        <main className="mx-auto flex max-w-md flex-col gap-block p-block">
          <Card className="text-center" data-testid="blitz-error">
            {load.fewWords ? "Для быстрого круга нужно выучить хотя бы 10 слов." : "Не удалось загрузить карточки. Проверьте интернет."}
          </Card>
          <Button variant="ghost" onClick={onBack}>
            На главную
          </Button>
        </main>
      </>
    );
  }
  return <BlitzRun key={round} session={load.session} onBack={onBack} onAgain={() => setRound((r) => r + 1)} />;
}

type Phase = "calibrate" | "play" | "done";
type Calib = { step: "neutral" | "right"; live: number; retry: boolean };

/** Пауза показа после ответа: верный быстрее, ошибка дольше, чтобы успеть прочитать верный перевод. */
const SHOW_RIGHT_MS = 800;
/** После ошибки: огонь, чёрный экран с крупным верным ответом и гашение (ответ должен успеть прочитаться, 12.12.2026). */
const SHOW_WRONG_MS = 3800;
/** Сколько идёт огонь после ошибки. */
const BURN_MS = 1800;
/** За сколько до новой карточки гаснет чёрное после огня. */
const BLACKOUT_FADE_MS = 300;

function BlitzRun({ session, onBack, onAgain }: { session: BlitzSessionResponse; onBack: () => void; onAgain: () => void }) {
  const { invalidate } = useApp();
  const wanted = motionEnabled() && motionSupported();
  const [phase, setPhase] = useState<Phase>(wanted ? "calibrate" : "play");
  const [motion, setMotion] = useState<"off" | "on" | "silent">(wanted ? "on" : "off");
  const [calib, setCalib] = useState<Calib>({ step: "neutral", live: 0, retry: false });
  const [cards, setCards] = useState<BlitzCard[]>(session.cards);
  const [words, setWords] = useState<Record<string, RepeatWord>>(session.words);
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<{ correct: boolean; text: string; answer?: { he: string; ru: string } } | null>(null);
  const [stats, setStats] = useState({ answered: 0, correct: 0 });
  const [offline, setOffline] = useState(false);

  const phaseRef = useRef<Phase>(phase);
  phaseRef.current = phase;
  const awaiting = useRef(true);
  const timer = useRef<number | undefined>(undefined);
  const fadeTimer = useRef<number | undefined>(undefined);
  /** Экран залит чёрным после огня: по центру крупно показываем верный ответ («out» — чёрное и ответ гаснут). */
  const [blackout, setBlackout] = useState<"off" | "on" | "out">("off");
  const pending = useRef<BlitzAnswerRequest["answers"]>([]);
  const sending = useRef(false);
  const calibrator = useRef(createCalibrator());
  const tracker = useRef<ReturnType<typeof createTiltTracker> | null>(null);
  const cardEl = useRef<HTMLDivElement | null>(null);
  const hostEl = useRef<HTMLDivElement | null>(null);
  const burnCanvas = useRef<HTMLCanvasElement | null>(null);
  const fxCanvas = useRef<HTMLCanvasElement | null>(null);
  const burn = useRef<Burn | null>(null);
  const party = useRef<Celebration | null>(null);
  const okCount = useRef(0);
  const [plusKey, setPlusKey] = useState(0);
  const fetching = useRef(false);
  const lastCalibUi = useRef(0);

  const credit0 = session.creditProgress;
  const progress = (credit0 + stats.correct) % REPEAT_POINT_EVERY;
  const earned = Math.floor((credit0 + stats.correct) / REPEAT_POINT_EVERY);
  const card = cards[index];

  // Отправка пачек: по BLITZ_BATCH ответов сразу, остальное при выходе. Не ушедшее остаётся и уйдёт со следующей пачкой.
  // Функция одна на весь экран (свежий invalidate берётся из ref): от неё зависит выход из экрана, а при каждой смене
  // профиля новая функция сбрасывала бы таймер показа ответа.
  const invalidateRef = useRef(invalidate);
  invalidateRef.current = invalidate;
  const flush = useCallback(
    async (all: boolean) => {
      if (sending.current) return;
      sending.current = true;
      try {
        while (pending.current.length >= (all ? 1 : BLITZ_BATCH)) {
          const batch = pending.current.splice(0, BLITZ_MAX_ANSWERS);
          try {
            await api.blitzAnswers({ answers: batch });
            setOffline(false);
            invalidateRef.current();
          } catch {
            pending.current.unshift(...batch);
            setOffline(true);
            return;
          }
        }
      } finally {
        sending.current = false;
      }
    },
    [],
  );

  // Новые карточки подгружаются, когда осталось мало.
  useEffect(() => {
    if (phase === "done" || fetching.current || cards.length - index > BLITZ_FETCH / 4) return;
    fetching.current = true;
    api.blitzSession().then(
      (next) => {
        setCards((prev) => [...prev, ...next.cards]);
        setWords((prev) => ({ ...prev, ...next.words }));
      },
      () => undefined,
    ).finally(() => {
      fetching.current = false;
    });
  }, [index, cards.length, phase]);

  const show = useCallback(() => {
    awaiting.current = true;
    setFeedback(null);
    // Огонь и свечение прошлого ответа убираем, новая карточка появляется сразу по центру (анимация «blitz-in»).
    window.clearTimeout(fadeTimer.current);
    setBlackout("off");
    burn.current?.stop();
    burn.current = null;
    party.current?.stop();
    party.current = null;
    const el = cardEl.current;
    if (el) {
      el.style.webkitMaskImage = el.style.maskImage = "";
      el.classList.remove("blitz-ok", "blitz-wrong", "blitz-in");
      void el.offsetWidth;
      el.classList.add("blitz-in");
    }
  }, []);

  /**
   * Верно: зелёная вспышка карточки, конфетти и кольца света; когда набран очередной балл, ещё пушки из углов и «+1 балл».
   * Неверно: огонь идёт от карточки по всему экрану и сжигает её (запасной вид без WebGL: красная рамка и дрожь).
   */
  const playEffect = useCallback((correct: boolean, big: boolean) => {
    const el = cardEl.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const origin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    if (correct) {
      el.classList.add("blitz-ok");
      if (big) setPlusKey((k) => k + 1);
      const canvas = fxCanvas.current;
      if (canvas) party.current = startCelebration(canvas, origin, big);
      return;
    }
    const canvas = burnCanvas.current;
    const started = canvas
      ? startBurn(canvas, origin, BURN_MS, (r) => {
          // Карточка исчезает там, где прошёл огонь (ту же форму кольца рисует шейдер).
          const mask = `radial-gradient(ellipse ${((r / 0.86) * 0.78).toFixed(1)}px ${(r * 0.76).toFixed(1)}px at 50% 50%, transparent 84%, #000 100%)`;
          el.style.webkitMaskImage = el.style.maskImage = mask;
        })
      : null;
    if (started) {
      burn.current = started;
      setBlackout("on");
      // Огонь оставляет чёрное; перед новой карточкой оно плавно гаснет.
      window.clearTimeout(fadeTimer.current);
      fadeTimer.current = window.setTimeout(() => {
        burn.current?.fadeOut(BLACKOUT_FADE_MS);
        setBlackout("out");
      }, SHOW_WRONG_MS - BLACKOUT_FADE_MS);
    } else el.classList.add("blitz-wrong");
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(fadeTimer.current);
      burn.current?.stop();
      party.current?.stop();
    },
    [],
  );

  const answer = useCallback(
    (yes: boolean, how: "tilt" | "button") => {
      if (phaseRef.current !== "play" || !awaiting.current || !card) return;
      awaiting.current = false;
      const correct = blitzCorrect(card, yes);
      pending.current.push({ wordId: card.wordId, shownId: card.shownId, yes });
      setStats((s) => ({ answered: s.answered + 1, correct: s.correct + (correct ? 1 : 0) }));
      haptic(correct ? "success" : "light");
      const word = words[card.wordId];
      setFeedback({
        correct,
        text: correct ? "Верно!" : `Ошибка: ${word?.he ?? ""} = ${word?.ru ?? ""}`,
        answer: !correct && word ? { he: word.he, ru: word.ru } : undefined,
      });
      if (how === "button") tracker.current?.holdOff(performance.now(), SHOW_WRONG_MS);
      if (correct) okCount.current += 1;
      playEffect(correct, correct && (session.creditProgress + okCount.current) % REPEAT_POINT_EVERY === 0);
      if (pending.current.length >= BLITZ_BATCH) void flush(false);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        setIndex((i) => i + 1);
        show();
      }, correct ? SHOW_RIGHT_MS : SHOW_WRONG_MS);
    },
    [card, words, flush, show, playEffect, session.creditProgress],
  );
  const answerRef = useRef(answer);
  answerRef.current = answer;

  // Датчик: сначала калибровка, потом слежение за наклоном. Выключается вместе с экраном.
  useEffect(() => {
    if (!wanted) return;
    const stop = startMotion(
      (v: Vec, t: number) => {
        if (phaseRef.current === "calibrate") {
          const state = calibrator.current.feed(v, t);
          if (state.step === "done" && state.result) {
            tracker.current = createTiltTracker(state.result, false, loadTiltLevel());
            setPhase("play");
            show();
          } else if (t - lastCalibUi.current > 120) {
            lastCalibUi.current = t;
            setCalib({ step: state.step === "right" ? "right" : "neutral", live: state.live, retry: state.retry });
          }
        } else if (phaseRef.current === "play" && tracker.current) {
          const frame = tracker.current.feed(v, t);
          if (frame.hit) answerRef.current(frame.hit === 1, "tilt");
        }
      },
      () => {
        // Датчик не отвечает: играем кнопками.
        setMotion("silent");
        if (phaseRef.current === "calibrate") setPhase("play");
      },
    );
    return stop;
  }, [wanted, show]);

  // Клавиши на компьютере: стрелка вправо «верно», влево «неверно».
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") answerRef.current(true, "button");
      else if (e.key === "ArrowLeft") answerRef.current(false, "button");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Экран не гаснет, пока идёт круг (если устройство позволяет), а ответы уходят при сворачивании и выходе.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    try {
      void navigator.wakeLock?.request("screen").then((l) => (lock = l), () => undefined);
    } catch {
      // Экран может гаснуть: на ответы это не влияет.
    }
    const onHide = () => {
      if (document.hidden) void flush(true);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.clearTimeout(timer.current);
      void flush(true);
      try {
        void lock?.release();
      } catch {
        // Уже отпущен.
      }
    };
  }, [flush]);

  function recalibrate() {
    window.clearTimeout(timer.current);
    calibrator.current = createCalibrator();
    tracker.current = null;
    awaiting.current = false;
    setCalib({ step: "neutral", live: 0, retry: false });
    setPhase("calibrate");
  }

  async function finish() {
    window.clearTimeout(timer.current);
    awaiting.current = false;
    setPhase("done");
    await flush(true);
  }

  if (phase === "done") {
    return (
      <>
        <Header title="Быстрый круг" onBack={onBack} />
        <main className="mx-auto flex max-w-md flex-col gap-block p-block pb-section" data-testid="blitz-result">
          <Card className="flex flex-col items-center gap-2 text-center">
            <CheckCircle2 className="size-icon text-success" aria-hidden />
            <p className="text-lg font-semibold" data-testid="blitz-result-line">
              Ответов: {stats.answered}, верных: {stats.correct}
            </p>
            <p data-testid="blitz-result-points">
              {earned > 0 ? `Получено баллов: ${earned}.` : "Балла пока нет."} До следующего балла: {progress} из {REPEAT_POINT_EVERY}.
            </p>
            {offline && <p className="text-sm text-danger">Нет связи: часть ответов ещё не отправлена, баллы появятся позже.</p>}
          </Card>
          <Button onClick={onAgain} data-testid="blitz-again">
            Ещё круг
          </Button>
          <Button variant="ghost" onClick={onBack} data-testid="blitz-home">
            На главную
          </Button>
        </main>
      </>
    );
  }

  if (phase === "calibrate") {
    return (
      <>
        <Header title="Быстрый круг" onBack={onBack} />
        <main className="mx-auto flex max-w-md flex-col gap-block p-block pb-section">
          <Card className="flex flex-col gap-3 text-center" data-testid="blitz-calibration">
            <p className="text-lg font-semibold">Настроим наклон</p>
            <p>
              {calib.retry
                ? "Не получилось. Наклоните телефон вправо чуть сильнее и держите ровно."
                : calib.step === "neutral"
                  ? "Возьмите телефон так, как вам удобно играть, и держите ровно. Запоминаю положение…"
                  : "Теперь наклоните телефон вправо, как руль, и подержите секунду."}
            </p>
            <div className="h-2 overflow-hidden rounded-full bg-line" aria-hidden>
              <div className="h-full bg-accent transition-all" style={{ width: `${Math.min(100, (calib.live / 4) * 100)}%` }} />
            </div>
          </Card>
          <Button
            variant="ghost"
            onClick={() => {
              setMotion("off");
              setPhase("play");
              show();
            }}
            data-testid="blitz-skip-calibration"
          >
            Пропустить: буду отвечать кнопками
          </Button>
        </main>
      </>
    );
  }

  const word = card ? words[card.wordId] : undefined;
  const shown = card ? words[card.shownId] : undefined;
  const usingMotion = motion === "on" && tracker.current !== null;
  return (
    <>
      <Header title="Быстрый круг" subtitle="Верна ли пара?" onBack={onBack} />
      <main className="mx-auto flex max-w-md flex-col gap-block p-block pb-section">
        <div data-testid="blitz-progress">
          <div className="mb-1 flex justify-between text-sm text-ink-soft">
            <span data-testid="blitz-credit">
              До балла: {progress} из {REPEAT_POINT_EVERY}
            </span>
            <span data-testid="blitz-earned">Баллов за круг: {earned}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={REPEAT_POINT_EVERY} aria-valuenow={progress}>
            <div className="h-full bg-accent transition-all" style={{ width: `${(progress / REPEAT_POINT_EVERY) * 100}%` }} />
          </div>
        </div>

        <p className="text-center text-sm text-ink-soft" data-testid="blitz-hint">
          Верна ли пара: слово и его перевод? Каждые {REPEAT_POINT_EVERY} верных ответов дают 1 балл.
        </p>

        <div ref={hostEl} className="blitz-host relative flex h-52 items-center justify-center" data-testid="blitz-host">
          <div
            ref={cardEl}
            className="blitz-card skin-card relative flex w-[76%] flex-col items-center gap-2 rounded-card border border-line bg-surface px-3 py-6 text-center"
            data-testid="blitz-card"
            data-answerable={feedback === null}
          >
            {card && word && shown ? (
              <>
                <div dir="rtl" lang="he" className="font-hebrew text-5xl font-bold" data-testid="blitz-he">
                  {word.he}
                </div>
                <div className="text-2xl font-semibold" data-testid="blitz-ru" data-true={card.shownId === card.wordId}>
                  {shown.ru}
                </div>
              </>
            ) : (
              <div className="text-ink-soft">Загрузка…</div>
            )}
          </div>
          {plusKey > 0 && (
            <div key={plusKey} className="blitz-plus" aria-hidden data-testid="blitz-plus">
              +1 балл
            </div>
          )}
        </div>

        <canvas ref={fxCanvas} aria-hidden data-testid="blitz-party" className="pointer-events-none fixed inset-0 z-40 size-full" style={{ display: "none" }} />
        <canvas ref={burnCanvas} aria-hidden data-testid="blitz-burn" className="pointer-events-none fixed inset-0 z-50 size-full" style={{ display: "none" }} />

        {blackout !== "off" && feedback?.answer && (
          // Верный ответ по центру экрана поверх чёрного: крупно, чтобы успеть прочитать.
          <div
            aria-hidden
            data-testid="blitz-answer"
            className={`blitz-answer pointer-events-none fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 px-6 text-center text-white${blackout === "out" ? " is-out" : ""}`}
          >
            <div className="text-lg text-white/70">Верно так:</div>
            <div dir="rtl" lang="he" className="font-hebrew text-7xl font-bold">
              {feedback.answer.he}
            </div>
            <div className="text-4xl font-semibold">{feedback.answer.ru}</div>
          </div>
        )}

        {usingMotion && (
          <p className="flex justify-between px-2 text-sm text-ink-soft" aria-hidden>
            <span>← неверно</span>
            <span>верно →</span>
          </p>
        )}

        <p className={`min-h-7 text-center text-lg font-semibold ${feedback ? (feedback.correct ? "text-success" : "text-danger") : "text-ink-soft"}`} data-testid="blitz-feedback" role="status">
          {feedback ? (
            <span className="inline-flex items-center gap-1">
              {feedback.correct ? <CheckCircle2 className="size-icon" aria-hidden /> : <XCircle className="size-icon" aria-hidden />}
              {feedback.text}
            </span>
          ) : usingMotion ? (
            "Наклоните телефон или нажмите кнопку"
          ) : motion === "silent" ? (
            "Датчик движения не отвечает, отвечайте кнопками"
          ) : (
            "Нажмите кнопку или стрелку на клавиатуре"
          )}
        </p>

        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => answer(false, "button")} data-testid="blitz-no">
            Неверно
          </Button>
          <Button onClick={() => answer(true, "button")} data-testid="blitz-yes">
            Верно
          </Button>
        </div>
        {offline && <p className="text-center text-sm text-danger">Нет связи: ответы отправятся, когда она появится.</p>}
        <div className="flex flex-col gap-1">
          {usingMotion && (
            <Button variant="ghost" onClick={recalibrate} data-testid="blitz-recalibrate">
              Откалибровать заново
            </Button>
          )}
          <Button variant="ghost" onClick={() => void finish()} data-testid="blitz-finish">
            Закончить круг ({stats.answered})
          </Button>
        </div>
      </main>
    </>
  );
}
