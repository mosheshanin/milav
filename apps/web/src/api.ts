import type {
  AdminBotResponse,
  AdminBotSaveResponse,
  AdminChannelPostResponse,
  AdminNewsBroadcastResponse,
  AdminNewsDigestResponse,
  AdminNewsResponse,
  AdminNewsSaveResponse,
  BotPicture,
  BotTextKey,
  NewsBroadcastRequest,
  NewsDigestRequest,
  NewsMark,
} from "@milav/shared";
import type {
  AdminConfigResponse,
  AdminRemindersResponse,
  ReminderReport,
  ReminderInfo,
  ReminderKind,
  ReminderSettingsRequest,
  ReminderTextItem,
  ReviewExportResponse,
  ReviewItemResponse,
  ReviewListResponse,
  ReviewSaveRequest,
  AdminLogResponse,
  AdminAnalyticsResponse,
  AdminOverviewResponse,
  AdminStudentResponse,
  AdminStudentsResponse,
  AdminTeamResponse,
  ConfigKey,
  StaffRole,
  AchievementsResponse,
  CohortResponse,
  HomeResponse,
  LeaderboardResponse,
  LessonContentResponse,
  LessonProgressResponse,
  MeResponse,
  MyWordsResponse,
  NumberTarget,
  PlayEvent,
  RepeatAnswerRequest,
  RepeatAnswerResponse,
  RepeatSessionResponse,
  BlitzAnswerRequest,
  BlitzAnswerResponse,
  CameraFoundResponse,
  CameraHuntResponse,
  BlitzSessionResponse,
  PlayInfo,
  SettingsRequest,
  QuizAnswerRequest,
  QuizAnswerResponse,
  QuizStartResponse,
  StageProof,
  TemplateSaveRequest,
  TemplateSaveResponse,
  TemplatesResponse,
  WordProgress,
} from "@milav/shared";
import { numberTargetQuery } from "@milav/shared";
import { deviceTimeZone } from "./lib/timezone";
import { authHeader } from "./telegram";
import { launchFromOf } from "./lib/launch";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    /** Для кода rate_limited: через сколько секунд можно повторить. */
    readonly retryAfter?: number,
    /** Текст ошибки Telegram, если сервер его передал (статья «Что нового»). */
    readonly detail?: string,
  ) {
    super(code);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const auth = authHeader();
  if (auth) headers.set("Authorization", auth);

  let response: Response;
  try {
    response = await fetch(path, { ...init, headers });
  } catch {
    throw new ApiError(0, "network");
  }
  const data = (await response.json().catch(() => ({}))) as { error?: string; retryAfter?: number; detail?: unknown };
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data.error ?? "error",
      typeof data.retryAfter === "number" ? data.retryAfter : undefined,
      typeof data.detail === "string" ? data.detail : undefined,
    );
  }
  return data as T;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const jsonPut = (body: unknown): RequestInit => ({ ...json(body), method: "PUT" });

export interface StageResponse {
  progress: WordProgress;
  pointsAwarded: number;
  points: number;
  /** Бейджи и цель дня, если слово завершено этим запросом. */
  play?: PlayEvent;
}

export interface SpeechResponse {
  heard: string;
  match: boolean;
  /** Голоса не слышно (тишина или выдумка распознавателя): этап не отмечен, просим сказать ещё раз. */
  noSpeech?: boolean;
  /** Неудач уже достаточно: можно засчитать этап самому (`speechAccept`). */
  canAccept?: boolean;
  progress?: WordProgress;
  pointsAwarded?: number;
  points?: number;
  play?: PlayEvent;
}

export type { HomeResponse, LessonProgressResponse };

let launchFromTaken = false;

/** Метка `?from=` адреса запуска (например, `reminder`), один раз за запуск: дальше undefined. */
function takeLaunchFrom(): string | undefined {
  if (launchFromTaken) return undefined;
  launchFromTaken = true;
  return launchFromOf(typeof location === "undefined" ? "" : location.search);
}

export const api = {
  /** Профиль; часовой пояс устройства нужен для границы дня (ритм, цель). */
  me: () => {
    const headers: Record<string, string> = {};
    const tz = deviceTimeZone();
    if (tz) headers["X-Timezone"] = tz;
    // Учёт рассылок: приложение открыто кнопкой «Продолжить» под напоминанием (адрес ?from=reminder).
    // Метка уходит один раз за запуск, с первым запросом профиля.
    const from = takeLaunchFrom();
    if (from) headers["X-Launch-From"] = from;
    return request<MeResponse>("/api/me", { headers });
  },
  achievements: () => request<AchievementsResponse>("/api/achievements"),
  /** Человек увидел поздравление с этими бейджами. */
  seen: (ids: string[]) => request<{ ok: true }>("/api/achievements/seen", json({ ids })),
  settings: (body: SettingsRequest) => request<{ play: PlayInfo }>("/api/settings", jsonPut(body)),
  /** Удалить все свои данные (необратимо, «Настройки» → «Приватность»). */
  deleteMe: () => request<{ ok: true }>("/api/me", { method: "DELETE" }),
  /** Напоминания от бота: включить (бот сразу пришлёт подтверждение), выключить, время, «Не сейчас». */
  reminders: (body: ReminderSettingsRequest) => request<{ reminders: ReminderInfo }>("/api/reminders", jsonPut(body)),
  leaderboard: (board: "week" | "all") => request<LeaderboardResponse>(`/api/leaderboard?board=${board}`),
  cohort: () => request<CohortResponse>("/api/cohort"),
  /** Главная: прогресс всех доступных уроков одним запросом. */
  home: () => request<HomeResponse>("/api/home"),
  /** Слова (или буквы) урока: в файлах приложения их нет, сервер отдаёт урок только тем, у кого есть доступ. */
  lesson: (lessonId: string) => request<LessonContentResponse>(`/api/lessons/${encodeURIComponent(lessonId)}`),
  lessonProgress: (lessonId: string) => request<LessonProgressResponse>(`/api/lessons/${lessonId}/progress`),
  /** Отметка этапа «слушай», «печатай» или «пиши»: для двух последних сервер проверяет доказательство (набранное слово, штрихи). */
  stage: (wordId: string, proof: StageProof) =>
    request<StageResponse>("/api/progress/stage", json({ wordId, ...proof })),
  /** Этап «говори»: запись голоса; верное слово сервер сам отмечает пройденным. */
  speech: (wordId: string, audio: Blob) =>
    request<SpeechResponse>(`/api/speech/check?wordId=${encodeURIComponent(wordId)}`, {
      method: "POST",
      headers: { "Content-Type": audio.type || "audio/webm" },
      body: audio,
    }),
  /** «Я произношу верно»: засчитать «говори» самому после нескольких неудач (их считает сервер). */
  speechAccept: (wordId: string) => request<SpeechResponse>("/api/speech/accept", json({ wordId })),
  /** Начало викторины: вопросы и id сессии выдаёт сервер. */
  quizStart: (lessonId: string) => request<QuizStartResponse>("/api/quiz/start", json({ lessonId })),
  /** Ответ на вопрос с выбором или письмом, либо отказ от вопроса. */
  quizAnswer: (body: QuizAnswerRequest) => request<QuizAnswerResponse>("/api/quiz/answer", json(body)),
  /** Вопрос «произнеси»: запись голоса. */
  quizSpeech: (sessionId: string, index: number, audio: Blob) =>
    request<QuizAnswerResponse>(`/api/quiz/speech?sessionId=${encodeURIComponent(sessionId)}&index=${index}`, {
      method: "POST",
      headers: { "Content-Type": audio.type || "audio/webm" },
      body: audio,
    }),
  /** Тренажёр «Числа на слух», задание «сказать вслух»: запись голоса и задание (число, цена, время…) в адресе. */
  numbersSpeech: (target: NumberTarget, audio: Blob) =>
    request<{ match: boolean; heard: string; noSpeech?: boolean }>(`/api/numbers/speech?${numberTargetQuery(target)}`, {
      method: "POST",
      headers: { "Content-Type": audio.type || "audio/webm" },
      body: audio,
    }),
  /** Повторение: новый подход (слова, которые пора повторить, и упражнения к ним). */
  repeatSession: () => request<RepeatSessionResponse>("/api/repeat/session"),
  /** Ответ на повторение одного слова: сервер проверяет его и двигает слово по коробкам. */
  repeatAnswer: (body: RepeatAnswerRequest) => request<RepeatAnswerResponse>("/api/repeat/answer", json(body)),
  /** «Быстрый круг»: карточки «верна ли пара?» по всем выученным словам. */
  blitzSession: () => request<BlitzSessionResponse>("/api/repeat/blitz"),
  /** «Быстрый круг»: пачка ответов, сервер проверяет и начисляет баллы (1 за каждые 10 верных). */
  blitzAnswers: (body: BlitzAnswerRequest) => request<BlitzAnswerResponse>("/api/repeat/blitz", json(body)),
  /** Камера «Охота за словами»: пять заданий на сегодня с отметками. */
  cameraHunt: () => request<CameraHuntResponse>("/api/camera/hunt"),
  /** Камера: находка слова (раз в сутки, 10 находок = 1 балл). */
  cameraFound: (wordId: string) => request<CameraFoundResponse>("/api/camera/found", json({ wordId })),
  /** «Мои слова»: все выученные слова с коробками. */
  myWords: () => request<MyWordsResponse>("/api/repeat/words"),
  /** Запись шаблонов букв (скрытый экран владельца): все записанные варианты. 403, если Telegram id не из секрета. */
  templates: () => request<TemplatesResponse>("/api/templates"),
  /** Записать или перезаписать вариант буквы. */
  templateSave: (body: TemplateSaveRequest) => request<TemplateSaveResponse>("/api/templates", jsonPut(body)),
  templateDelete: (letter: string, slot: number) =>
    request<{ ok: true }>(`/api/templates?letter=${encodeURIComponent(letter)}&slot=${slot}`, { method: "DELETE" }),

  // ---- Панель администратора (только администраторы; остальным сервер отвечает 403) ----
  admin: {
    overview: () => request<AdminOverviewResponse>("/api/admin/overview"),
    analytics: () => request<AdminAnalyticsResponse>("/api/admin/analytics"),
    students: (q: string, offset = 0) =>
      request<AdminStudentsResponse>(`/api/admin/students?q=${encodeURIComponent(q)}${offset ? `&offset=${offset}` : ""}`),
    student: (id: number) => request<AdminStudentResponse>(`/api/admin/students/${id}`),
    setStudentLeaderboard: (id: number, banned: boolean) =>
      request<{ ok: true; changed: boolean }>(`/api/admin/students/${id}/leaderboard`, jsonPut({ banned })),
    config: () => request<AdminConfigResponse>("/api/admin/config"),
    setConfig: (key: ConfigKey, value: unknown) => request<{ ok: true; changed: boolean }>("/api/admin/config", jsonPut({ key, value })),
    team: () => request<AdminTeamResponse>("/api/admin/team"),
    setRole: (userId: number, role: StaffRole) => request<{ ok: true; changed: boolean }>("/api/admin/team", jsonPut({ userId, role })),
    removeFromTeam: (userId: number) => request<{ ok: true }>(`/api/admin/team?userId=${userId}`, { method: "DELETE" }),
    log: (before?: number) => request<AdminLogResponse>(`/api/admin/log${before ? `?before=${before}` : ""}`),
    reminders: () => request<AdminRemindersResponse>("/api/admin/reminders"),
    /** Учёт рассылок: отчёт за 7, 30 или 90 дней. */
    remindersReport: (days: number) => request<ReminderReport>(`/api/admin/reminders/report?days=${days}`),
    addReminder: (kind: ReminderKind, text: string) => request<{ item: ReminderTextItem }>("/api/admin/reminders", json({ kind, text })),
    editReminder: (id: number, body: { text?: string; enabled?: boolean; picture?: BotPicture | null }) =>
      request<{ item: ReminderTextItem; changed: boolean }>(`/api/admin/reminders/${id}`, jsonPut(body)),
    deleteReminder: (id: number) => request<{ ok: true }>(`/api/admin/reminders/${id}`, { method: "DELETE" }),
    sendReminderToMe: (id: number) => request<{ ok: true; text: string; sent: boolean }>(`/api/admin/reminders/${id}/send`, json({})),
    bot: () => request<AdminBotResponse>("/api/admin/bot"),
    setBotText: (key: BotTextKey, text: string) => request<AdminBotSaveResponse>(`/api/admin/bot/${encodeURIComponent(key)}`, jsonPut({ text })),
    resetBotText: (key: BotTextKey) => request<AdminBotSaveResponse>(`/api/admin/bot/${encodeURIComponent(key)}`, { method: "DELETE" }),
    sendBotTextToMe: (key: BotTextKey) =>
      request<{ ok: true; text: string; sent: boolean }>(`/api/admin/bot/${encodeURIComponent(key)}/send`, json({})),
    /** Пост в канал или себе в чат с ботом: форма с полями и картинкой (multipart). */
    postToChannel: (form: FormData) => request<AdminChannelPostResponse>("/api/admin/channel/post", { method: "POST", body: form }),
    /** «Что нового»: каталог новинок с отметками, ручная отметка (docs/NEWS.md). */
    news: () => request<AdminNewsResponse>("/api/admin/news"),
    markNews: (id: string, mark: NewsMark) => request<AdminNewsSaveResponse>(`/api/admin/news/${encodeURIComponent(id)}`, jsonPut(mark)),
    /** Дайджест-статья: себе в чат с ботом или в канал (там новинки отмечаются сами). */
    newsDigest: (body: NewsDigestRequest) => request<AdminNewsDigestResponse>("/api/admin/news/digest", json(body)),
    /** Рассылка статьи в бот (этап 4): состояние, запуск или «Прислать мне» (me), остановка. */
    newsBroadcast: () => request<AdminNewsBroadcastResponse>("/api/admin/news/broadcast"),
    startNewsBroadcast: (body: NewsBroadcastRequest) => request<AdminNewsBroadcastResponse & { ok: true }>("/api/admin/news/broadcast", json(body)),
    stopNewsBroadcast: () => request<AdminNewsBroadcastResponse & { ok: true }>("/api/admin/news/broadcast/stop", json({})),
  },

  // ---- Проверка слов носителем (администраторы и проверяющие; выгрузка только администраторам) ----
  review: {
    items: () => request<ReviewListResponse>("/api/review/items"),
    item: (id: string) => request<ReviewItemResponse>(`/api/review/items/${encodeURIComponent(id)}`),
    save: (id: string, body: ReviewSaveRequest) => request<{ ok: true; changed: boolean }>(`/api/review/items/${encodeURIComponent(id)}`, jsonPut(body)),
    remove: (id: string) => request<{ ok: true }>(`/api/review/items/${encodeURIComponent(id)}`, { method: "DELETE" }),
    export: () => request<ReviewExportResponse>("/api/review/export"),
  },
};
