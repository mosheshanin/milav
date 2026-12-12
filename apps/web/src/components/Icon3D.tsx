// Объёмный значок (статусы, шестерёнка, награды): картинка зависит от цветовой схемы и подставляется через CSS
// (`icons3d.generated.css`), поэтому смена схемы в «Настройках» меняет все значки без перерисовки.
// Файлы и генератор: `apps/web/public/icons3d/`, `npm run icons3d:css` (docs/IMAGES.md, «Объёмные значки»).
import type { CSSProperties } from "react";

/** Имена значков = имена файлов `<схема>/<имя>.webp`. */
export const ICON3D_NAMES = ["pawn", "knight", "bishop", "rook", "queen", "king", "gear", "star", "trophy", "medal", "gem"] as const;
export type Icon3DName = (typeof ICON3D_NAMES)[number];

/** Фигуры статусов совпадают с ключами `StatusInfo.key`. */
export function statusIcon(key: string): Icon3DName {
  return (ICON3D_NAMES as readonly string[]).includes(key) ? (key as Icon3DName) : "pawn";
}

export function Icon3D({
  name,
  className = "size-8",
  fixedSet,
  style,
}: {
  name: Icon3DName;
  /** Размер и отступы; по умолчанию 32 px. Класс `inline-block` не писать (из-за --spacing-block он даёт ширину 1rem). */
  className?: string;
  /** Всегда этот набор, независимо от выбранной схемы (заставка при запуске). */
  fixedSet?: "stickers";
  style?: CSSProperties;
}) {
  return <span aria-hidden className={`icon3d ${className}`} data-icon={name} data-set={fixedSet} style={style} />;
}
