// Аватар Telegram по ссылке (12.12.2026, решение владельца: «Моё фото» в шапке и в таблице).
// Фото отдаёт наш сервер (`/api/avatar/...`, `avatarSrc`): ссылка t.me перенаправляет на CDN, который CSP блокирует. Нет ссылки или фото не загрузилось: показываем запасное (фигуру статуса).
import { useState, type ReactNode } from "react";
import { avatarSrc } from "@milav/shared";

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
        src={avatarSrc(photo)}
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
