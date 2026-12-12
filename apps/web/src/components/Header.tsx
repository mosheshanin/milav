import { ArrowLeft } from "lucide-react";
import { useApp } from "../AppContext";
import { Icon3D, statusIcon } from "./Icon3D";
import { PhotoCircle } from "./PhotoCircle";
import { Chip } from "./ui";

export function Header({
  title,
  subtitle,
  onBack,
  onStatus,
  onSettings,
}: {
  /** Без названия (главная) в шапке только крупный логотип, очки и фигура статуса. */
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  /** Если задан, фигура статуса становится кнопкой (на главной ведёт к достижениям). */
  onStatus?: () => void;
  /** Если задан, в шапке есть шестерёнка «Настройки» (на главной). */
  onSettings?: () => void;
}) {
  const { me } = useApp();
  return (
    <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface px-block pb-3 pt-header">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          aria-label="Назад"
          className="flex size-10 items-center justify-center rounded-control active:bg-page"
        >
          <ArrowLeft className="size-icon" />
        </button>
      ) : (
        <img src="/logo.png" alt="Milav" className={title ? "h-8" : "h-14"} data-testid="header-logo" />
      )}
      <div className="min-w-0 flex-1">
        {title && <h1 className="truncate font-bold leading-tight">{title}</h1>}
        {subtitle && <p className="truncate text-sm text-ink-soft">{subtitle}</p>}
      </div>
      <Chip tone="accent">
        <Icon3D name="star" className="size-5" />
        <span data-testid="points">{me.points}</span>
      </Chip>
      {onStatus ? (
        <button
          type="button"
          onClick={onStatus}
          title={me.status.name}
          aria-label={`Статус: ${me.status.name}. Открыть достижения`}
          data-testid="status-button"
          className="relative flex size-10 items-center justify-center rounded-full bg-accent-soft text-2xl key key-accent-soft leading-none active:opacity-80"
        >
          <PhotoCircle photo={me.play.photoUrl} className="size-10" testId="header-photo" fallback={<Icon3D name={statusIcon(me.status.key)} className="size-8" />} />
          {me.play.unseenBadges > 0 && (
            <span className="absolute right-0 top-0 size-3 rounded-full bg-danger" data-testid="unseen-dot" aria-hidden />
          )}
        </button>
      ) : (
        <span
          title={me.status.name}
          aria-label={`Статус: ${me.status.name}`}
          className="flex size-10 items-center justify-center rounded-full bg-accent-soft text-2xl key key-accent-soft leading-none"
        >
          <PhotoCircle photo={me.play.photoUrl} className="size-10" testId="header-photo" fallback={<Icon3D name={statusIcon(me.status.key)} className="size-8" />} />
        </span>
      )}
      {onSettings && (
        <button
          type="button"
          onClick={onSettings}
          aria-label="Настройки"
          title="Настройки"
          data-testid="open-settings"
          className="flex size-10 shrink-0 items-center justify-center rounded-control text-ink-soft active:bg-page"
        >
          <Icon3D name="gear" className="size-8" />
        </button>
      )}
    </header>
  );
}
