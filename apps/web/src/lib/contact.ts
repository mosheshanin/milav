// Связь с автором приложения: карточка внизу главной «Нашли ошибку или есть вопрос?» (03.12.2026, просьба владельца).
import { getTelegram } from "../telegram";
import { reportEvent } from "./telemetry";

/** Личный Telegram владельца: туда ученики пишут об ошибках и с вопросами. */
export const AUTHOR_LINK = "https://t.me/y_o_g_g_y";

/** Открывает чат с автором (внутри Telegram, если можно) и отмечает нажатие в журнале (`client_contact_author`). */
export function openAuthorChat(): void {
  reportEvent("contact_author");
  const tg = getTelegram();
  if (tg?.openTelegramLink) tg.openTelegramLink(AUTHOR_LINK);
  else window.open(AUTHOR_LINK, "_blank", "noopener");
}
