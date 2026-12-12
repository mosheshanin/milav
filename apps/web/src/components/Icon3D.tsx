// Объёмный значок (статусы, шестерёнка, награды, значки главной): картинка зависит от цветовой схемы,
// смена схемы в «Настройках» перерисовывает все значки (`subscribePalette`).
// Имена и сопоставления: `lib/icons3d.ts`; файлы `public/icons3d/<набор>/<имя>.webp` (docs/IMAGES.md, «Объёмные значки»).
import { useSyncExternalStore } from "react";
import { currentPalette, subscribePalette } from "../lib/theme";
import { iconSet, icon3dPath, type Icon3DName } from "../lib/icons3d";

export { ICON3D_NAMES, statusIcon, type Icon3DName } from "../lib/icons3d";

export function Icon3D({
  name,
  className = "size-8",
  fixedSet,
  lazy,
  testId,
}: {
  name: Icon3DName;
  /** Размер и отступы; по умолчанию 32 px. Класс `inline-block` не писать (из-за --spacing-block он даёт ширину 1rem). */
  className?: string;
  /** Всегда этот набор, независимо от выбранной схемы (заставка при запуске). */
  fixedSet?: "stickers";
  /** Отложенная загрузка для длинных списков (главная). */
  lazy?: boolean;
  testId?: string;
}) {
  const palette = useSyncExternalStore(subscribePalette, currentPalette, () => "classic" as const);
  return (
    <img
      src={icon3dPath(fixedSet ?? iconSet(palette), name)}
      alt=""
      aria-hidden
      draggable={false}
      loading={lazy ? "lazy" : undefined}
      decoding="async"
      className={`shrink-0 object-contain ${className}`}
      data-icon={name}
      data-testid={testId}
    />
  );
}
