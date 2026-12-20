// Подсказка по ходу (lib/hints.ts): карточка в потоке страницы с заголовком, текстом и «Понятно». Ничего не перекрывает.
import type { ReactNode } from "react";
import { Lightbulb } from "lucide-react";
import type { HintId } from "../lib/hints";
import { Button } from "./ui";

export function Hint({
  id,
  title,
  children,
  onClose,
  more,
}: {
  id: HintId;
  title: string;
  children: ReactNode;
  /** «Понятно»: отметить подсказку виденной и убрать. */
  onClose: () => void;
  /** Вторая кнопка («Подробнее»): открыть справку. */
  more?: { label: string; onClick: () => void };
}) {
  return (
    <aside className="flex flex-col gap-2 rounded-card bg-accent-soft p-block text-left" data-testid={`hint-${id}`}>
      <h3 className="flex items-center gap-2 font-bold">
        <Lightbulb className="size-icon shrink-0 text-accent" aria-hidden />
        {title}
      </h3>
      {/* Основной размер текста (16 px), а не размер подписей: подсказку читает новичок, впервые (решение владельца 20.12). */}
      <p>{children}</p>
      <div className="flex gap-2">
        <Button variant="ghost" className="flex-1" onClick={onClose} data-testid={`hint-${id}-ok`}>
          Понятно
        </Button>
        {more && (
          <Button className="flex-1" onClick={more.onClick} data-testid={`hint-${id}-more`}>
            {more.label}
          </Button>
        )}
      </div>
    </aside>
  );
}
