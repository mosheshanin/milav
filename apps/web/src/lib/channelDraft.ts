// Черновик текста «Пост в канал», хранится на устройстве (localStorage), пока его не сотрут.
// Сюда же «Что нового» кладёт запасной текст статьи («Перенести в „Пост в канал“», docs/NEWS.md, этап 3).

export const CHANNEL_DRAFT_KEY = "milav.admin.channelDraft";

export function loadChannelDraft(): string {
  try {
    return localStorage.getItem(CHANNEL_DRAFT_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveChannelDraft(text: string): void {
  try {
    if (text) localStorage.setItem(CHANNEL_DRAFT_KEY, text);
    else localStorage.removeItem(CHANNEL_DRAFT_KEY);
  } catch {
    // Хранилище недоступно: черновик просто не запомнится.
  }
}
