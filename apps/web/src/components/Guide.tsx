// «Как устроено приложение» (20.12.2026, вопрос 184): справка листом снизу, открывается из «Настроек» и из подсказки на
// главной. Числа берутся из тех же констант, по которым работает приложение, чтобы текст не расходился с правилами.
import type { ReactNode } from "react";
import { Award, BookOpen, CircleCheck, RotateCcw, Star } from "lucide-react";
import {
  PASS_SCORE,
  POINTS_PER_LESSON_LEARNED,
  POINTS_PER_QUIZ_PASSED,
  POINTS_PER_WORD,
  QUIZ_SIZE,
  REPEAT_INTERVALS,
  type PlayInfo,
} from "@milav/shared";
import { plural } from "../lib/play";
import { Overlay } from "./play";
import { Button } from "./ui";

function Item({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 rounded-control bg-page p-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {/* Пояснения основным размером (16 px), не размером подписей: справку читают целиком (решение владельца 20.12). */}
        <span className="block text-ink-soft">{children}</span>
      </span>
    </li>
  );
}

export function Guide({ features, onClose }: { features: PlayInfo["features"]; onClose: () => void }) {
  const word = `${POINTS_PER_WORD} ${plural(POINTS_PER_WORD, "очко", "очка", "очков")}`;
  return (
    <Overlay onClose={onClose} label="Как устроено приложение">
      <div className="flex flex-col gap-4" data-testid="guide">
        <div className="pr-8">
          <h2 className="text-xl font-bold">Как устроено приложение</h2>
          <p className="mt-1 text-ink-soft">Коротко о главном. Открыть снова можно в «Настройках».</p>
        </div>
        <ul className="flex flex-col gap-2">
          <Item icon={<BookOpen className="size-icon" aria-hidden />} title="Урок — это 10 слов">
            У каждого слова четыре шага: слушай, говори, пиши от руки, печатай. Прошли все четыре — слово выучено. В алфавите
            шагов три, без «говори».
          </Item>
          <Item icon={<CircleCheck className="size-icon" aria-hidden />} title="Викторина закрывает урок">
            Она открывается, когда пройдены все слова урока: {QUIZ_SIZE} вопросов, сдана при {PASS_SCORE} верных. Сданный урок на
            главной становится зелёным.
          </Item>
          <Item icon={<Star className="size-icon" aria-hidden />} title="Очки и статус">
            За слово {word}, за урок целиком +{POINTS_PER_LESSON_LEARNED}, за сданную викторину +{POINTS_PER_QUIZ_PASSED}. Сдаёте
            уроки — растёт статус: от Пешки до Короля. Очки и статус видны в шапке.
          </Item>
          {features.repeat && (
            <Item icon={<RotateCcw className="size-icon" aria-hidden />} title="Повторение">
              Выученные слова возвращаются, чтобы не забылись: через {REPEAT_INTERVALS.slice(0, -1).join(", ")} и{" "}
              {REPEAT_INTERVALS.at(-1)} дней. Когда пора, на главной появится карточка «Повторение».
            </Item>
          )}
          <Item icon={<Award className="size-icon" aria-hidden />} title={features.leaderboard ? "Достижения и таблица лидеров" : "Достижения"}>
            Бейджи дают за первые шаги, регулярные занятия и закрытые темы.
            {features.leaderboard ? " В таблице лидеров видно ваше место среди учеников за неделю и за всё время." : ""}
          </Item>
        </ul>
        <p className="text-sm text-ink-soft">Нашли ошибку или есть вопрос? Внизу главной есть кнопка «Написать автору».</p>
        <Button block onClick={onClose} data-testid="guide-close">
          Понятно
        </Button>
      </div>
    </Overlay>
  );
}
