// «Как начисляются очки» (16.12.2026, просьба владельца): кнопка на экране таблицы лидеров и лист с правилами простыми
// словами. Числа берутся из тех же констант, по которым считает сервер (packages/shared/src/gamification/points.ts).
import { useState } from "react";
import { Award, BookOpen, CircleCheck, CircleHelp, RotateCcw, Trophy } from "lucide-react";
import {
  BADGE_POINTS,
  LESSON_EXAMPLE_POINTS,
  POINTS_PER_LESSON_LEARNED,
  POINTS_PER_QUIZ_PASSED,
  POINTS_PER_WORD,
  RARITY_TITLES,
  REPEAT_POINT_EVERY,
  type PlayInfo,
  type Rarity,
} from "@milav/shared";
import { RARITY_CLASSES } from "../lib/play";
import { Overlay } from "./play";
import { Button } from "./ui";

const RARITIES: Rarity[] = ["common", "rare", "epic", "legendary"];

/** Где ещё считаются верные ответы для баллов: только то, что этому ученику открыто. */
function repeatPlaces(features: PlayInfo["features"]): string {
  const places = ["в «Повторить»"];
  if (features.repeatBlitz) places.push("в «Быстром круге»");
  if (features.arCamera) places.push("в «Охоте за словами»");
  return places.length === 1 ? places[0]! : `${places.slice(0, -1).join(", ")} и ${places.at(-1)}`;
}

/** Кнопка под таблицей; по нажатию снизу открывается лист с правилами. */
export function PointsRulesButton({ features }: { features: PlayInfo["features"] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="points-rules-button"
        className="flex min-h-10 items-center gap-2 self-start rounded-control px-1 font-semibold text-accent active:opacity-70"
      >
        <CircleHelp className="size-icon" aria-hidden />
        Как начисляются очки
      </button>
      {open && <PointsRules features={features} onClose={() => setOpen(false)} />}
    </>
  );
}

function Rule({ icon, title, hint, points }: { icon: React.ReactNode; title: string; hint?: string; points: number }) {
  return (
    <li className="flex items-center gap-3 rounded-control bg-page p-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {hint && <span className="block text-sm text-ink-soft">{hint}</span>}
      </span>
      <span className="shrink-0 text-lg font-bold text-accent" data-testid="points-rule-value">
        +{points}
      </span>
    </li>
  );
}

export function PointsRules({ features, onClose }: { features: PlayInfo["features"]; onClose: () => void }) {
  return (
    <Overlay onClose={onClose} label="Как начисляются очки">
      <div className="flex flex-col gap-4" data-testid="points-rules">
        <div className="pr-8">
          <h2 className="text-xl font-bold">Как начисляются очки</h2>
          <p className="mt-1 text-ink-soft">Очки дают за то, что вы учите. Чем больше занимаетесь, тем выше вы в таблице.</p>
        </div>

        <ul className="flex flex-col gap-2">
          <Rule
            icon={<BookOpen className="size-icon" aria-hidden />}
            title="Выучили слово или букву"
            hint="Прошли все этапы: слушай, говори, пиши, печатай"
            points={POINTS_PER_WORD}
          />
          <Rule
            icon={<CircleCheck className="size-icon" aria-hidden />}
            title="Выучили все слова урока"
            hint="Сверх очков за сами слова"
            points={POINTS_PER_LESSON_LEARNED}
          />
          <Rule
            icon={<Trophy className="size-icon" aria-hidden />}
            title="Сдали викторину урока"
            hint="Только в первый раз: пересдача очков не даёт"
            points={POINTS_PER_QUIZ_PASSED}
          />
          <Rule
            icon={<RotateCcw className="size-icon" aria-hidden />}
            title={`${REPEAT_POINT_EVERY} верных ответов в повторении`}
            hint={`Считаются ответы ${repeatPlaces(features)}`}
            points={1}
          />
        </ul>

        <section className="flex flex-col gap-2 rounded-control bg-page p-3" data-testid="points-rules-badges">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
              <Award className="size-icon" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Получили бейдж</span>
              <span className="block text-sm text-ink-soft">Чем реже бейдж, тем больше очков. Все бейджи — в «Достижениях».</span>
            </span>
          </div>
          <ul className="flex flex-col gap-1">
            {RARITIES.map((r) => (
              <li key={r} className={`flex items-center justify-between gap-3 rounded-control px-3 py-2 font-semibold ${RARITY_CLASSES[r].soft}`}>
                <span>{RARITY_TITLES[r]} бейдж</span>
                <span className={`text-lg font-bold ${RARITY_CLASSES[r].icon}`}>+{BADGE_POINTS[r]}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-ink-soft" data-testid="points-rules-week">
            За первые три места по итогам недели дают бейджи: золото, серебро и бронзу. Очки за каждый — один раз, и только во
            «Всё время».
          </p>
        </section>

        <p className="rounded-control border border-line p-3 text-sm" data-testid="points-rules-example">
          <span className="font-semibold">Пример.</span> Урок из 10 слов: {10 * POINTS_PER_WORD} очков за слова, {POINTS_PER_LESSON_LEARNED} за весь
          урок и {POINTS_PER_QUIZ_PASSED} за викторину — всего {LESSON_EXAMPLE_POINTS}. Бейджи, полученные по пути, добавят ещё.
        </p>

        <p className="text-sm text-ink-soft">
          <span className="font-semibold text-ink">«Неделя»</span> — очки, набранные с воскресенья.{" "}
          <span className="font-semibold text-ink">«Всё время»</span> — все очки с первого дня.
        </p>

        <Button variant="ghost" block onClick={onClose}>
          Понятно
        </Button>
      </div>
    </Overlay>
  );
}
