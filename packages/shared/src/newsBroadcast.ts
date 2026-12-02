// Рассылка «Что нового» в бот (docs/NEWS.md, этап 4): та же статья, что в канале, приходит ученикам в личный чат с ботом.
// Здесь чистые правила: когда ученику можно писать, контрольная группа, проверка запроса панели и вид ответа сервера.
// Часы передаются аргументами, поэтому правила одинаково работают на сервере, в панели и в тестах.
// Вычислений над NEWS на верхнем уровне модуля здесь нет: каталог не должен попасть в файл учеников (check-bundle).
import { dayInWeek } from "./gamification/time";
import type { NewsStatus } from "./news";
import { inReminderControl, isShabbat } from "./reminders";

/** Пишем ученику только днём по его часам: с 10:00 до 21:00 (минуты от полуночи). Статья длинная, ночью она лишняя. */
export const NEWS_HOURS_FROM = 10 * 60;
export const NEWS_HOURS_TO = 21 * 60;

/** Метка кнопки «Открыть Milav» под статьёй в боте: `?from=news` (учёт рассылок, как `?from=reminder`). */
export const LAUNCH_FROM_NEWS = "news";

/** Нажатие «Не присылать новости» под статьёй (callback_data). */
export const NEWS_OFF_CALLBACK = "news:off";

/** В рассылку бота идут новинки, о которых в боте не рассказали и которые не отмечены «Не рассказываем». */
export const newsForBot = (status: NewsStatus): boolean => !status.skipped && status.botAt === null;

/**
 * Сколько минут подождать, прежде чем писать ученику, у которого сейчас местный день `day` и минута `minute`:
 * 0 — можно сейчас. Ночью (до 10:00 и с 21:00) ждём 10:00, в шаббат (с пятницы `shabbatFrom` до конца субботы,
 * как у напоминаний; отрицательное число — паузы нет) ждём воскресенья 10:00. Переход часов не учитывается:
 * отправщик всё равно проверит ещё раз, когда время придёт.
 */
export function newsQuietWait(day: number, minute: number, shabbatFrom: number): number {
  let wait = 0;
  // Не больше трёх шагов: ночь → шаббат → ночь после него.
  for (let step = 0; step < 4; step++) {
    const total = minute + wait;
    const d = day + Math.floor(total / 1440);
    const m = total % 1440;
    if (isShabbat(d, m, shabbatFrom)) {
      // До конца субботы, дальше утро воскресенья проверит следующий шаг.
      wait += (dayInWeek(d) === 5 ? 1440 : 0) + (1440 - m);
      continue;
    }
    if (m < NEWS_HOURS_FROM) {
      wait += NEWS_HOURS_FROM - m;
      continue;
    }
    if (m >= NEWS_HOURS_TO) {
      wait += 1440 - m + NEWS_HOURS_FROM;
      continue;
    }
    return wait;
  }
  return wait;
}

/**
 * Контрольная группа рассылки: ученик не получает статью, в журнал рассылок идёт строка «контроль новостей». Так видно,
 * возвращает ли статья учеников. Решение по ученику и номеру рассылки (в разных рассылках разные люди), процент тот же,
 * что у напоминаний (настройка «Контрольная группа напоминаний»). Команды не касается (проверяет сервер).
 */
export function inNewsControl(userId: number, broadcastId: number, percent: number): boolean {
  // Отрицательные «дни» не пересекаются с днями напоминаний: у одного человека группы независимы.
  return inReminderControl(userId, -1 - broadcastId, percent);
}

// ---- Запрос панели и ответ сервера ----

export interface NewsBroadcastRequest {
  /** Новинки статьи (порядок не важен: сервер ставит их по каталогу, старые сверху). */
  ids: string[];
  /** true: только «Прислать мне» (статья как в боте, с его кнопками), рассылка не начинается. */
  me?: boolean;
}

/** Проверка тела запроса: 1–200 разных id строками, `me` логическое. */
export function parseBroadcastRequest(value: unknown): NewsBroadcastRequest | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).some((k) => k !== "ids" && k !== "me")) return null;
  if (!Array.isArray(raw.ids) || raw.ids.length === 0 || raw.ids.length > 200) return null;
  if (!raw.ids.every((id) => typeof id === "string")) return null;
  const ids = raw.ids as string[];
  if (new Set(ids).size !== ids.length) return null;
  if (raw.me !== undefined && typeof raw.me !== "boolean") return null;
  return { ids, ...(raw.me ? { me: true } : {}) };
}

/** running — идёт; done — всем отправлено (новинки отмечены «Разослали в боте»); stopped — остановлена в панели. */
export type NewsBroadcastState = "running" | "done" | "stopped";

export const NEWS_BROADCAST_STATE_TITLES: Record<NewsBroadcastState, string> = {
  running: "Идёт рассылка",
  done: "Рассылка закончена",
  stopped: "Рассылка остановлена",
};

/** Рассылка для панели: что разослали и сколько дошло. */
export interface NewsBroadcastInfo {
  id: number;
  state: NewsBroadcastState;
  /** Новинки статьи по порядку каталога. */
  ids: string[];
  createdAt: number;
  createdBy: number;
  finishedAt: number | null;
  /** Сколько учеников было в списке при запуске. */
  total: number;
  /** Получили статью. */
  sent: number;
  /** Бот не может написать (заблокировали бота или не нажимали «Старт»). */
  blocked: number;
  /** Контрольная группа: нарочно не отправлено. */
  held: number;
  /** Выключили «Новости о приложении», пока шла рассылка. */
  off: number;
  /** Не дошло после трёх попыток (ошибка Telegram). */
  failed: number;
  /** Ещё в очереди: из них ждут утра или конца шаббата по своим часам. */
  pending: number;
  waiting: number;
  /** Последняя ошибка Telegram (текст как есть), если была. */
  lastError: string | null;
}

export interface AdminNewsBroadcastResponse {
  /** Идущая или последняя рассылка (null: рассылок ещё не было). */
  broadcast: NewsBroadcastInfo | null;
  /** Сколько учеников получит следующую рассылку, если начать сейчас (без выключивших новости). */
  audience: number;
}
