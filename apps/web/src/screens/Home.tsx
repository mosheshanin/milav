import { useEffect, useRef, useState, type ReactNode } from "react";
import { Camera, CheckCircle2, ChevronDown, ChevronRight, Lock, MessageCircle, RefreshCw } from "lucide-react";
import {
  ALPHABET_ALL_ID,
  ALPHABET_ALL_QUIZ_RULES,
  ALPHABET_ALL_TITLE,
  ALPHABET_GROUPS,
  ALPHABET_TITLE,
  BLITZ_MIN_WORDS,
  SECTION_TITLES,
  PAID_LESSONS_OPEN,
  STAGE_TITLES,
  lessonOpenWithoutPurchase,
  type LessonMeta,
  type RepeatSummary,
  type Section,
} from "@milav/shared";
import { api, type LessonProgressResponse } from "../api";
import { useApp } from "../AppContext";
import { EmojiIcon } from "../components/EmojiIcon";
import { Header } from "../components/Header";
import { prefetchLesson } from "../components/LessonGate";
import { CelebrationSheet, GoalRing, StatusPathBar, WeekDots } from "../components/play";
import { Button, Card, Chip, chipClass } from "../components/ui";
import { ALPHABET_ALL_EMOJI, WELCOME_EMOJI, lessonEmoji, sectionEmoji, topicEmoji } from "../lib/homeEmoji";
import { loadOpen, revealed, saveOpen, sectionKey, toggled, topicKey } from "../lib/homeFold";
import { openAuthorChat } from "../lib/contact";
import { alphabetAllLessonIds, alphabetMetas, lessonMetas, wordMetas } from "../lib/lessons";
import { dismissRecap, plural, recapDismissed } from "../lib/play";
import { repeatCardText } from "../lib/repeat";
import { fillLook, groupFill, lessonFill } from "../lib/progressFill";
import { Guide } from "../components/Guide";
import { Hint } from "../components/Hint";
import { onFirstChoice, takeFirstChoice } from "../lib/firstChoice";
import { hintSeen, markHintSeen, showHomeHint } from "../lib/hints";
import { findResume, firstSteps, orderTopics } from "../lib/resume";
import { reportEvent } from "../lib/telemetry";

const SECTIONS: Section[] = ["basics", "numbers", "nouns", "verbs", "adjectives"];

type Progress = Record<string, LessonProgressResponse>;

/** Карточка раздела без внутреннего отступа: отступы задают заголовок и список внутри. */
const FOLD_CARD = "skin-card rounded-card border border-line bg-surface";

/** Уроки: сначала алфавит (с него начинает новичок), потом разделы и темы. Разделы и темы сворачиваются. */
export function Home({
  onOpen,
  onOpenQuiz,
  onAchievements,
  onLeaderboard,
  onSettings,
  onRepeat,
  onBlitz,
  onWords,
  onNumbers,
  onCamera,
}: {
  onOpen: (lessonId: string) => void;
  onOpenQuiz: (lessonId: string) => void;
  onAchievements: () => void;
  onLeaderboard: () => void;
  onSettings: () => void;
  onRepeat: () => void;
  onBlitz: () => void;
  onWords: () => void;
  onNumbers: () => void;
  onCamera: () => void;
}) {
  const { me, refreshIfStale } = useApp();
  const [recapHidden, setRecapHidden] = useState(false);
  /** Бейджи, о которых человек ещё не знает (найдены при пересчёте или потеряны уведомления). */
  const [unseen, setUnseen] = useState<{ ids: string[]; retro: boolean } | null>(null);
  const unseenChecked = useRef(false);
  /** Развёрнутые разделы и темы (по умолчанию всё свёрнуто, состояние запоминается на устройстве). */
  const [open, setOpen] = useState<Set<string>>(loadOpen);
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = toggled(prev, key);
      saveOpen(next);
      return next;
    });
  /** «Продолжить»: раскрыть раздел и тему урока, чтобы при возвращении на главную он был виден (задача 11). */
  // Сохраняем сразу, а не в функции обновления состояния: главная закрывается в том же нажатии, и отложенное
  // обновление уже не выполнилось бы.
  const reveal = (lesson: LessonMeta) => {
    const next = revealed(open, lesson);
    saveOpen(next);
    setOpen(next);
  };

  // Ритм и цель дня могли измениться в уроке: при возврате на главную профиль перечитывается, если он устарел.
  useEffect(() => {
    void refreshIfStale();
  }, [refreshIfStale]);

  // Непросмотренные бейджи показываем один раз за открытие приложения.
  useEffect(() => {
    if (unseenChecked.current || me.play.unseenBadges === 0) return;
    unseenChecked.current = true;
    api.achievements().then(
      (res) => {
        const fresh = res.earned.filter((e) => !e.seen);
        if (fresh.length > 0) setUnseen({ ids: fresh.map((e) => e.id), retro: fresh.every((e) => e.retro) });
      },
      () => undefined,
    );
  }, [me.play.unseenBadges]);
  const [progress, setProgress] = useState<Progress>({});
  /** Повторение: сколько слов пора повторить (нет, если функция выключена). */
  const [repeat, setRepeat] = useState<RepeatSummary | undefined>(undefined);
  /** Запрос прогресса завершился (успешно или нет). */
  const [settled, setSettled] = useState(false);

  // Прогресс всех доступных уроков приходит одним запросом (/api/home).
  useEffect(() => {
    let alive = true;
    api.home().then(
      (res) => {
        if (!alive) return;
        setProgress(res.lessons);
        setRepeat(res.repeat);
      },
      () => undefined,
    ).finally(() => alive && setSettled(true));
    return () => {
      alive = false;
    };
  }, []);

  // Кнопка «Продолжить» появляется, когда прогресс загружен: иначе она бы «прыгала».
  const resume = settled ? findResume(lessonMetas, progress) : null;
  // Новичок (ничего не начато): вместо «Начать» внизу — карточка «С чего начнём?» первой на экране (вопрос 149).
  const steps = settled ? firstSteps(lessonMetas, progress) : null;
  const resumeLesson = resume ? lessonMetas.find((l) => l.id === resume.lessonId) : undefined;
  const resumeLetters = resumeLesson?.section === "alphabet";

  // Урок, который предлагает «Продолжить», подгружается заранее: по нажатию он откроется без ожидания.
  const resumeId = resume?.lessonId;
  useEffect(() => {
    if (resumeId) prefetchLesson(resumeId);
  }, [resumeId]);
  // Выбор пути на последнем слайде заставки (lib/firstChoice.ts): новичка сразу ведём в выбранный урок. Забираем выбор,
  // только когда прогресс загружен; у ученика с прогрессом (новое устройство) выбор не применяется, остаётся главная.
  const stepAlphabet = steps?.alphabet;
  const stepWords = steps?.words;
  useEffect(() => {
    if (!settled) return;
    const apply = () => {
      const kind = takeFirstChoice();
      const lessonId = kind === "alphabet" ? stepAlphabet : kind === "words" ? stepWords : undefined;
      if (!kind || !lessonId) return;
      reportEvent("first_steps", kind);
      const meta = lessonMetas.find((l) => l.id === lessonId);
      if (meta) reveal(meta);
      onOpen(lessonId);
    };
    apply();
    return onFirstChoice(apply);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled, stepAlphabet, stepWords]);
  const alphabetOpen = open.has(sectionKey("alphabet"));
  // Подсказка «Как тут всё устроено» (lib/hints.ts): тому, кто уже что-то начал, один раз. Справка открывается из неё же.
  const [homeHintClosed, setHomeHintClosed] = useState(() => hintSeen("home"));
  const [guideOpen, setGuideOpen] = useState(false);
  const homeHint = settled && showHomeHint({ newcomer: !!steps, points: me.points, seen: homeHintClosed });
  const closeHomeHint = () => {
    markHintSeen("home");
    setHomeHintClosed(true);
  };
  const isAdmin = me.staff?.role === "admin";

  return (
    <>
      <Header onStatus={onAchievements} onSettings={onSettings} />
      <main className="mx-auto flex max-w-md flex-col gap-section p-block pb-section">
        {steps && (
          <Card className="flex flex-col gap-3" data-testid="first-steps">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <EmojiIcon emoji={WELCOME_EMOJI} className="size-7" />
                С чего начнём?
              </h2>
              <p className="text-sm text-ink-soft">Если иврит совсем новый, начните с букв. Если буквы уже знаете, сразу к словам.</p>
            </div>
            {(["alphabet", "words"] as const).map((kind) => {
              const meta = lessonMetas.find((l) => l.id === steps[kind]);
              return (
                <Button
                  key={kind}
                  block
                  variant={kind === "alphabet" ? "primary" : "ghost"}
                  data-testid={`first-steps-${kind}`}
                  onClick={() => {
                    reportEvent("first_steps", kind);
                    if (meta) reveal(meta);
                    onOpen(steps[kind]);
                  }}
                >
                  {kind === "alphabet" ? "Начать с алфавита" : "Уже знаю буквы — к словам"}
                </Button>
              );
            })}
          </Card>
        )}
        {homeHint && (
          <Hint
            id="home"
            title="Как тут всё устроено"
            onClose={closeHomeHint}
            more={{
              label: "Подробнее",
              onClick: () => {
                reportEvent("guide_open", "home");
                closeHomeHint();
                setGuideOpen(true);
              },
            }}
          >
            «Мой путь» — ваш статус и дни занятий на этой неделе. В «Достижениях» — бейджи
            {me.play.features.leaderboard ? ", в «Таблице лидеров» — ваше место среди учеников" : ""}. Ниже все уроки по разделам; начатый
            ждёт в «Продолжить».
          </Hint>
        )}
        {guideOpen && <Guide features={me.play.features} onClose={() => setGuideOpen(false)} />}
        {me.play.recap && !recapHidden && !recapDismissed(me.play.recap.weekIdx) && (
          <Card className="flex items-start gap-3" data-testid="recap">
            <div className="flex-1">
              <div className="font-semibold">Итоги прошлой недели</div>
              <div className="text-sm text-ink-soft">
                {/* С задачи 10 в счёт недели идут и повторённые слова. */}
                Выучено и повторено {me.play.recap.words} {plural(me.play.recap.words, "слово", "слова", "слов")}, дней занятий:{" "}
                {me.play.recap.days}.
              </div>
            </div>
            <button
              type="button"
              className="min-h-10 px-2 text-sm font-semibold text-accent"
              data-testid="recap-close"
              onClick={() => {
                dismissRecap(me.play.recap!.weekIdx);
                setRecapHidden(true);
              }}
            >
              Понятно
            </button>
          </Card>
        )}
        <Card className="flex flex-col gap-block" data-testid="my-path">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Мой путь</h2>
            <button
              type="button"
              onClick={onAchievements}
              data-testid="open-achievements"
              className="min-h-10 px-2 font-semibold text-accent"
            >
              Достижения{me.play.unseenBadges > 0 ? ` (+${me.play.unseenBadges})` : ""}
            </button>
          </div>
          <StatusPathBar path={me.play.statusPath} />
          <WeekDots week={me.play.week} />
          {me.play.goal && (
            <div className="flex items-center gap-3" data-testid="home-goal">
              <GoalRing done={me.play.goal.done} target={me.play.goal.target} />
              <div className="text-sm">
                <div className="font-semibold">Цель дня</div>
                <div className="text-ink-soft">
                  {me.play.goal.met ? "Выполнена!" : `Слов сегодня: ${me.play.goal.done} из ${me.play.goal.target}`}
                </div>
              </div>
            </div>
          )}
          {me.play.features.leaderboard && (
            <Button variant="ghost" block onClick={onLeaderboard} data-testid="open-leaderboard">
              Таблица лидеров
            </Button>
          )}
        </Card>
        {me.play.features.repeat && repeat && repeat.total > 0 && (
          <RepeatCard summary={repeat} onRepeat={onRepeat} onWords={onWords} onBlitz={me.play.features.repeatBlitz && repeat.total >= BLITZ_MIN_WORDS ? onBlitz : undefined} />
        )}
        {me.play.features.arCamera && (
          <Card className="flex items-center gap-3" data-testid="home-camera">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent" aria-hidden>
              <Camera className="size-icon" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">Камера</div>
              <div className="text-sm text-ink-soft">Наведите на предмет: как это на иврите?</div>
            </div>
            <Button variant="secondary" onClick={onCamera} data-testid="home-camera-start">
              Открыть
            </Button>
          </Card>
        )}
        {resume && resumeLesson && !steps && (
          <Card className="flex flex-col gap-3" >
            <div>
              <div className="text-sm text-ink-soft">
                {resume.kind === "quiz"
                  ? resumeLetters
                    ? "Все буквы пройдены"
                    : "Все слова пройдены"
                  : resume.started
                    ? "Вы остановились здесь"
                    : "Начните с первого урока"}
              </div>
              <div className="font-semibold">
                <EmojiIcon emoji={lessonEmoji(resumeLesson)} className="inline -mt-0.5 mr-1.5 size-6 align-middle" />
                {resumeLetters ? `Алфавит. Урок ${resumeLesson.number}.` : `Урок ${resumeLesson.number}.`} {resumeLesson.title}
              </div>
              {resume.kind === "word" && (
                <div className="text-ink-soft" data-testid="continue-place">
                  {resumeLetters ? "Буква" : "Слово"} {resume.wordIndex + 1} из {resumeLesson.count}, этап «
                  {STAGE_TITLES[resume.stage]}»
                </div>
              )}
            </div>
            <Button
              block
              data-testid="continue"
              onClick={() => {
                reveal(resumeLesson);
                if (resume.kind === "quiz") onOpenQuiz(resume.lessonId);
                else onOpen(resume.lessonId);
              }}
            >
              {resume.kind === "quiz" ? "К викторине" : resume.started ? "Продолжить" : "Начать"}
            </Button>
          </Card>
        )}
        <div className="flex flex-col gap-3" data-testid="home-lessons">
          <section className={FOLD_CARD} data-testid="alphabet-section">
            <h2>
              <FoldButton
                open={alphabetOpen}
                onToggle={() => toggle(sectionKey("alphabet"))}
                lessons={alphabetMetas}
                progress={progress}
                testId="fold-section-alphabet"
                className="rounded-card px-block py-3"
              >
                <Emoji>{topicEmoji("alphabet")}</Emoji>
                <span className="text-lg font-bold" data-title>
                  {ALPHABET_TITLE}
                </span>
              </FoldButton>
            </h2>
            {alphabetOpen && (
              <div className="flex flex-col gap-2 px-3 pb-3">
                {alphabetMetas.map((lesson) => (
                  <LessonRow
                    key={lesson.id}
                    lesson={lesson}
                    progress={progress[lesson.id]}
                    admin={isAdmin}
                    onOpen={onOpen}
                    onOpenQuiz={onOpenQuiz}
                  />
                ))}
                <GeneralQuizRow
                  progress={progress}
                  settled={settled}
                  admin={isAdmin}
                  onOpen={() => onOpenQuiz(ALPHABET_ALL_ID)}
                />
                {alphabetMetas.length < ALPHABET_GROUPS.length && (
                  <p className="text-ink-soft">Остальные уроки алфавита скоро появятся.</p>
                )}
              </div>
            )}
          </section>
          {SECTIONS.map((section) => {
            const inSection = wordMetas.filter((l) => l.section === section);
            const sectionOpen = open.has(sectionKey(section));
            return (
              <section key={section} className={FOLD_CARD} data-testid={`section-${section}`}>
                <h2>
                  <FoldButton
                    open={sectionOpen}
                    onToggle={() => toggle(sectionKey(section))}
                    lessons={inSection}
                    progress={progress}
                    testId={`fold-section-${section}`}
                    className="rounded-card px-block py-3"
                  >
                    <Emoji>{sectionEmoji(section)}</Emoji>
                    <span className="text-lg font-bold" data-title>
                      {SECTION_TITLES[section]}
                    </span>
                  </FoldButton>
                </h2>
                {sectionOpen && (
                  <div className="flex flex-col gap-2 px-3 pb-3">
                    {section === "numbers" && me.play.features.numbersTrainer && <NumbersTrainerRow onOpen={onNumbers} />}
                    {inSection.length === 0 && <p className="text-ink-soft">Скоро здесь появятся уроки.</p>}
                    {orderTopics(section, topicsOf(inSection)).map(({ topicId, topic, items }) => {
                      const topicOpen = open.has(topicKey(topicId));
                      return (
                        <div key={topicId} className="rounded-control border border-line" data-testid={`topic-${topicId}`}>
                          <h3>
                            <FoldButton
                              open={topicOpen}
                              onToggle={() => toggle(topicKey(topicId))}
                              lessons={items}
                              progress={progress}
                              testId={`fold-topic-${topicId}`}
                              className="rounded-control px-3 py-2"
                            >
                              <Emoji>{topicEmoji(topicId)}</Emoji>
                              <span className="font-semibold">{topic}</span>
                            </FoldButton>
                          </h3>
                          {topicOpen && (
                            <div className="flex flex-col gap-2 px-2 pb-2">
                              {items.map((lesson) => (
                                <LessonRow
                    key={lesson.id}
                    lesson={lesson}
                    progress={progress[lesson.id]}
                    admin={isAdmin}
                    onOpen={onOpen}
                    onOpenQuiz={onOpenQuiz}
                  />
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
        <ContactCard />
      </main>
      {unseen && (
        <CelebrationSheet
          badgeIds={unseen.ids}
          title={unseen.retro ? `Мы нашли ${unseen.ids.length} ${plural(unseen.ids.length, "ваше достижение", "ваших достижения", "ваших достижений")}` : undefined}
          onClose={() => {
            setUnseen(null);
            void refreshIfStale();
          }}
        />
      )}
    </>
  );
}

/** Внизу главной: написать автору об ошибке или с вопросом (личный Telegram владельца, 03.12.2026). */
function ContactCard() {
  return (
    <Card className="flex flex-col gap-3" data-testid="home-contact">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent" aria-hidden>
          <MessageCircle className="size-icon" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Нашли ошибку или есть вопрос?</div>
          <div className="text-sm text-ink-soft">Напишите мне в Telegram: я делаю Milav и читаю каждое сообщение.</div>
        </div>
      </div>
      <Button variant="ghost" block onClick={openAuthorChat} data-testid="home-contact-open">
        Написать автору
      </Button>
    </Card>
  );
}

/**
 * Карточка «Повторение»: сколько слов пора повторить, кнопки «Повторить» и «Мои слова», при включённом «Быстром круге» ещё и он. Появляется, когда есть хотя бы
 * одно выученное слово. Когда повторять нечего, карточка тише (без главной кнопки) и говорит, когда следующие слова.
 */
function RepeatCard({ summary, onRepeat, onWords, onBlitz }: { summary: RepeatSummary; onRepeat: () => void; onWords: () => void; onBlitz?: () => void }) {
  const { line, canRepeat } = repeatCardText(summary);
  return (
    <Card className="flex flex-col gap-3" data-testid="home-repeat" data-due={summary.due}>
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent" aria-hidden>
          <RefreshCw className="size-icon" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Повторение</div>
          <div className="text-sm text-ink-soft" data-testid="home-repeat-line">
            {line}
          </div>
        </div>
      </div>
      <div className={canRepeat ? "grid grid-cols-2 gap-2" : ""}>
        {canRepeat && (
          <Button onClick={onRepeat} data-testid="home-repeat-start">
            Повторить
          </Button>
        )}
        <Button variant="ghost" block={!canRepeat} onClick={onWords} data-testid="home-repeat-words">
          Мои слова
        </Button>
      </div>
      {onBlitz && (
        <Button variant="secondary" block onClick={onBlitz} data-testid="home-blitz-start">
          Быстрый круг
        </Button>
      )}
    </Card>
  );
}

function topicsOf(items: readonly LessonMeta[]): { topicId: string; topic: string; items: LessonMeta[] }[] {
  const map = new Map<string, { topicId: string; topic: string; items: LessonMeta[] }>();
  for (const lesson of items) {
    const entry = map.get(lesson.topicId) ?? { topicId: lesson.topicId, topic: lesson.topic, items: [] };
    entry.items.push(lesson);
    map.set(lesson.topicId, entry);
  }
  return [...map.values()].map((t) => ({ ...t, items: [...t.items].sort((a, b) => a.number - b.number) }));
}

/** Эмодзи раздела или темы в заголовке: картинка Fluent Emoji 3D. */
function Emoji({ children }: { children: string }) {
  return <EmojiIcon emoji={children} className="size-7" />;
}

/**
 * Заголовок раздела или темы, который сворачивает и разворачивает список.
 * Справа сводка: сколько уроков и сколько из них сдано, чтобы прогресс был виден и в свёрнутом виде.
 * `data-lessons` нужен сквозным тестам: по нему они находят, что развернуть, чтобы добраться до урока.
 */
function FoldButton({
  open,
  onToggle,
  lessons: items,
  progress,
  testId,
  className = "",
  children,
}: {
  open: boolean;
  onToggle: () => void;
  lessons: readonly LessonMeta[];
  progress: Progress;
  testId: string;
  className?: string;
  children: ReactNode;
}) {
  const passed = items.filter((l) => progress[l.id]?.quiz.passed).length;
  const summary =
    passed > 0 ? `сдано ${passed} из ${items.length}` : `${items.length} ${plural(items.length, "урок", "урока", "уроков")}`;
  // Свёрнутая тема (раздел): сданная выделена цветом, частично сданная — полоса прогресса на фоне заголовка.
  // Развёрнутая: фон заголовка обычный (иначе он сливается с такими же плашками уроков под ним, 24.11),
  // прогресс показывает тонкая полоска по нижнему краю заголовка.
  const fill = groupFill(items, progress);
  const look = fillLook(fill, "");
  const shown = open ? { className: "", style: undefined } : look;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      data-testid={testId}
      data-lessons={items.map((l) => l.id).join(" ")}
      data-fill={look.state}
      style={shown.style}
      className={`relative flex min-h-12 w-full items-center gap-3 text-left active:opacity-80 ${shown.className} ${className} ${open ? "rounded-b-none" : ""}`}
    >
      {children}
      <span className={`ml-auto shrink-0 text-sm ${look.state === "passed" ? "font-semibold text-success" : "text-ink-soft"}`}>{summary}</span>
      <ChevronDown
        className={`size-icon shrink-0 text-ink-soft transition-transform ${open ? "rotate-180" : ""}`}
        aria-hidden
      />
      {open && look.state !== "none" && (
        <span className="absolute inset-x-3 bottom-0 h-1 overflow-hidden rounded-full bg-line" aria-hidden data-testid={`${testId}-bar`}>
          <span
            className={`block h-full rounded-full ${fill.passed ? "bg-success" : "bg-accent"}`}
            style={{ width: `${Math.round(fill.ratio * 1000) / 10}%` }}
          />
        </span>
      )}
    </button>
  );
}

/** Вход в тренажёр «Числа на слух» (не урок: без очков и статуса). Показывается, когда он включён в панели («team» или «all»). */
function NumbersTrainerRow({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="numbers-trainer"
      className="flex w-full items-center gap-2.5 rounded-control bg-page p-2.5 text-left active:bg-line"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-surface text-xl leading-none" aria-hidden>
        🎧
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">Числа на слух</div>
        <div className="text-sm text-ink-soft">Тренажёр: услышать число, цену или время и записать цифрами</div>
      </div>
      <ChevronRight className="size-icon shrink-0 text-ink-soft" aria-hidden />
    </button>
  );
}

/**
 * Общая викторина по всем буквам алфавита: открывается, когда выучены все буквы уроков 1–5 (звуки дж, ж, ч в неё не
 * входят). Это не урок: в «сданные уроки» и статус она не идёт. Администратор может открыть её раньше (сервер тоже).
 */
function GeneralQuizRow({
  progress,
  settled,
  admin,
  onOpen,
}: {
  progress: Progress;
  settled: boolean;
  admin: boolean;
  onOpen: () => void;
}) {
  const ids = alphabetAllLessonIds();
  const total = ids.reduce((n, id) => n + (alphabetMetas.find((m) => m.id === id)?.count ?? 0), 0);
  const learned = ids.reduce((n, id) => n + (progress[id]?.words.filter((w) => w.completed).length ?? 0), 0);
  const quiz = progress[ALPHABET_ALL_ID]?.quiz;
  const unlocked = settled && total > 0 && learned === total;
  const canOpen = unlocked || (admin && settled);
  // Сдана — цвет успеха; пока нет — полоса по выученным буквам (до открытия викторины).
  const look = fillLook(quiz?.passed ? { passed: true, ratio: 1 } : { passed: false, ratio: total > 0 ? learned / total : 0 }, "bg-page");
  const raised = look.state !== "none";
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!canOpen}
      data-testid="general-quiz"
      data-unlocked={unlocked}
      data-fill={look.state}
      style={look.style}
      className={`flex w-full items-center gap-2.5 rounded-control p-2.5 text-left active:opacity-80 disabled:active:opacity-100 ${look.className}`}
    >
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-control bg-surface"
        aria-hidden
      >
        <EmojiIcon emoji={ALPHABET_ALL_EMOJI} className="size-8" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">Общая викторина. {ALPHABET_ALL_TITLE}</div>
        <div className="text-sm text-ink-soft">{ALPHABET_ALL_QUIZ_RULES.size} вопросов по всем буквам, без звуков дж, ж, ч</div>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {quiz?.passed ? (
            <Chip tone="success" raised>
              <CheckCircle2 className="size-4" aria-hidden />
              Сдана
            </Chip>
          ) : unlocked ? (
            <Chip tone="accent" raised>
              Викторина открыта
            </Chip>
          ) : (
            <Chip tone="neutral" raised={raised}>
              <Lock className="size-4" aria-hidden />
              Букв: {learned} из {total}
            </Chip>
          )}
        </div>
      </div>
      {canOpen && <ChevronRight className="size-icon shrink-0 text-ink-soft" aria-hidden />}
    </button>
  );
}

function LessonRow({
  lesson,
  progress,
  admin,
  onOpen,
  onOpenQuiz,
}: {
  lesson: LessonMeta;
  progress?: LessonProgressResponse;
  admin: boolean;
  onOpen: (id: string) => void;
  onOpenQuiz: (id: string) => void;
}) {
  const total = lesson.count;
  const letters = lesson.section === "alphabet";
  const done = progress?.words.filter((w) => w.completed).length ?? 0;
  const passed = progress?.quiz.passed ?? false;
  // Сданный урок выделен цветом, начатый — фон как полоса прогресса по пройденным этапам.
  const look = fillLook(lessonFill(lesson, progress), "bg-page");
  const raised = look.state !== "none";
  // Вся плашка открывает урок: невидимый слой кнопки (after:inset-0) накрывает её целиком, а ссылка на викторину
  // лежит поверх слоя (relative z-10). Вложить одну кнопку в другую нельзя.
  return (
    <div
      data-fill={look.state}
      style={look.style}
      className={`relative flex w-full items-center gap-2.5 rounded-control p-2.5 has-[[data-main]:active]:opacity-80 ${look.className}`}
    >
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-control bg-surface"
        aria-hidden
      >
        <EmojiIcon emoji={lessonEmoji(lesson)} className="size-8" />
      </span>
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onOpen(lesson.id)}
          data-testid={`lesson-${lesson.id}`}
          data-main
          className="block w-full text-left after:absolute after:inset-0 after:rounded-control"
        >
          <span className="block font-semibold">
            Урок {lesson.number}. {lesson.title}
          </span>
          {lesson.letters && (
            <span dir="rtl" lang="he" className="block font-hebrew text-xl text-ink-soft">
              {lesson.letters.join(" ")}
            </span>
          )}
        </button>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <Chip tone={done === total ? "success" : "neutral"} raised={raised}>
            {letters ? "Букв" : "Слов"}: {done} из {total}
          </Chip>
          <QuizLink
            lessonId={lesson.id}
            passed={passed}
            canOpen={passed || done === total || admin}
            raised={raised}
            onOpenQuiz={onOpenQuiz}
          />
          {/* Замок только у закрытых уроков: пока платные открыты всем до Stars, плашки нет. */}
          {!lessonOpenWithoutPurchase(lesson, PAID_LESSONS_OPEN) && (
            <Chip tone="accent" raised={raised}>
              <Lock className="size-4" aria-hidden />
              Подписка
            </Chip>
          )}
        </div>
      </div>
      <ChevronRight className="size-icon shrink-0 text-ink-soft" aria-hidden />
    </div>
  );
}

/**
 * Ссылка на викторину урока с отметкой (24.11, просьба владельца): «Викторина сдана» (зелёная, можно пересдать),
 * «Викторина не сдана» со стрелкой, когда все слова пройдены, и «Викторина» с замком, пока слова не пройдены (не нажимается;
 * короче, чтобы у несданных уроков метки чаще умещались в одну строку).
 * Администратор может открыть викторину и до изучения слов (как кнопкой в уроке; сервер проверяет роль).
 */
function QuizLink({
  lessonId,
  passed,
  canOpen,
  raised,
  onOpenQuiz,
}: {
  lessonId: string;
  passed: boolean;
  canOpen: boolean;
  raised: boolean;
  onOpenQuiz: (id: string) => void;
}) {
  const tone = passed ? "success" : canOpen ? "accent" : "neutral";
  const content = (
    <>
      {passed ? <CheckCircle2 className="size-4" aria-hidden /> : !canOpen && <Lock className="size-4" aria-hidden />}
      {passed ? "Викторина сдана" : canOpen ? "Викторина не сдана" : "Викторина"}
      {canOpen && <ChevronRight className="-mr-1 size-4" aria-hidden />}
    </>
  );
  const common = {
    "data-testid": `lesson-quiz-${lessonId}`,
    "data-passed": passed ? "1" : "0",
  };
  if (!canOpen) {
    return (
      <span {...common} className={`${chipClass(tone, raised)} py-1`}>
        {content}
      </span>
    );
  }
  return (
    <button
      type="button"
      {...common}
      onClick={() => onOpenQuiz(lessonId)}
      className={`relative z-10 min-h-9 active:opacity-70 ${chipClass(tone, raised || passed)}`}
    >
      {content}
    </button>
  );
}
