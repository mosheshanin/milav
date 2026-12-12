// Аватар Telegram по ссылке (12.12.2026, решение владельца: «Моё фото» в шапке и в таблице).
// Фото грузится с t.me (CSP: `img-src ... https://t.me`). Нет ссылки или фото не загрузилось: показываем запасное (фигуру статуса).
import { useState, type ReactNode } from "react";

export function PhotoCircle({
  photo,
  className,
  fallback,
  testId = "photo",
}: {
  photo?: string | null;
  /** Размер и обводка (`size-10`, `size-6` и т. п.); скругление задаёт сам компонент. */
  className: string;
  /** Что показать вместо фото. */
  fallback: ReactNode;
  testId?: string;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  if (photo && broken !== photo) {
    return (
      <img
        src={photo}
        alt=""
        aria-hidden
        draggable={false}
        referrerPolicy="no-referrer"
        className={`shrink-0 rounded-full object-cover ${className}`}
        data-testid={testId}
        onError={() => setBroken(photo)}
      />
    );
  }
  return <>{fallback}</>;
}
