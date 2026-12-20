import { useEffect, useState } from "react";
import { BookCheck, Check, CircleHelp, Copy, FileText, Shield } from "lucide-react";
import { DAILY_GOAL_OPTIONS, LEARNER_GENDERS, LEARNER_GENDER_TITLES, STAFF_ROLE_TITLES, type SettingsRequest } from "@milav/shared";
import { api } from "../api";
import { useApp } from "../AppContext";
import { Header } from "../components/Header";
import { Choice, Section, Toggle } from "../components/Controls";
import { DataDeleted, DeleteData } from "../components/DeleteData";
import { Guide } from "../components/Guide";
import { reportEvent } from "../lib/telemetry";
import { RemindersSettings } from "../components/RemindersSettings";
import { Button } from "../components/ui";
import { saveErrorText } from "../lib/apiErrors";
import { TILT_LEVELS_ORDER, TILT_LEVEL_TITLES, loadTiltLevel, setTiltLevel, motionEnabled, motionSupported, setMotionEnabled } from "../lib/motion";
import { AUDIO_SPEEDS, AUDIO_SPEED_TITLES, loadAudioSpeed, setAudioSpeed, type AudioSpeed } from "../lib/audioSpeed";
import { hapticsEnabled, setHapticsEnabled } from "../lib/haptic";
import { plural } from "../lib/play";
import {
  PALETTES,
  PALETTE_TITLES,
  THEME_CHOICES,
  THEME_TITLES,
  loadPalette,
  loadThemeChoice,
  setPalette,
  setThemeChoice,
  type Palette,
  type ThemeChoice,
} from "../lib/theme";
import { useBackButton } from "../lib/useBackButton";

/**
 * Настройки пользователя. Разделы: оформление (тема и цветовая схема), занятия (цель дня, род во фразах-примерах), напоминания,
 * новости о приложении (статья «Что нового» от бота, docs/NEWS.md, этап 4), звук и отклик
 * (скорость озвучки, вибрация; позже выбор голоса озвучки), приватность (таблица лидеров, сравнение, политика конфиденциальности, удаление данных), внизу Telegram id и вход в панель
 * администратора (пункт панели виден только администраторам, docs/ADMIN.md).
 * Тема, цветовая схема, скорость озвучки и вибрация хранятся на этом устройстве, остальное на сервере (PUT /api/settings).
 */
export function Settings({
  onBack,
  onAdmin,
  onReview,
  onPrivacy,
  focusPrivacy = false,
}: {
  onBack: () => void;
  onAdmin: () => void;
  onReview: () => void;
  onPrivacy: () => void;
  /** Открыты из таблицы лидеров: сразу показать раздел «Приватность» (фото и фамилия). */
  focusPrivacy?: boolean;
}) {
  const { me, applyPlay } = useApp();
  const { settings, features } = me.play;
  useEffect(() => {
    if (focusPrivacy) document.getElementById("privacy")?.scrollIntoView({ block: "start" });
  }, [focusPrivacy]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [vibration, setVibration] = useState(hapticsEnabled);
  const [motion, setMotion] = useState(motionEnabled);
  const [tiltLevel, setTiltLevelState] = useState(loadTiltLevel);
  const [speed, setSpeed] = useState<AudioSpeed>(loadAudioSpeed);
  const [deleted, setDeleted] = useState(false);
  const [theme, setTheme] = useState<ThemeChoice>(loadThemeChoice);
  const [palette, setPaletteState] = useState<Palette>(loadPalette);
  useBackButton(onBack);

  async function change(body: SettingsRequest) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.settings(body);
      applyPlay(res.play);
    } catch (e) {
      setMessage(saveErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  const [guideOpen, setGuideOpen] = useState(false);
  // После удаления данных только итог, без шапки и запросов: иначе профиль сразу создался бы заново.
  if (deleted) return <DataDeleted />;

  return (
    <>
      <Header title="Настройки" onBack={onBack} />
      <main className="mx-auto flex max-w-md flex-col gap-section p-block pb-section" data-testid="settings">
        {/* Справка для новичков и не только (20.12.2026, вопрос 184): та же, что открывает подсказка на главной. */}
        <Button
          variant="ghost"
          block
          data-testid="open-guide"
          onClick={() => {
            reportEvent("guide_open", "settings");
            setGuideOpen(true);
          }}
        >
          <CircleHelp className="size-icon" aria-hidden />
          Как устроено приложение
        </Button>
        {guideOpen && <Guide features={me.play.features} onClose={() => setGuideOpen(false)} />}
        <Section title="Оформление">
          <Choice
            label="Тема"
            hint="«Как в Telegram» повторяет светлую или тёмную тему Telegram. Выбор хранится на этом устройстве."
            options={THEME_CHOICES.map((c) => ({ value: c, title: THEME_TITLES[c] }))}
            value={theme}
            testId="theme"
            onChange={(c) => {
              setThemeChoice(c);
              setTheme(c);
            }}
          />
          <Choice
            label="Цветовая схема"
            hint="«Хром» — белый и хромированные обводки, «Хром 3D» — объёмные кнопки, «Иней» — матовое стекло, «Стикеры» — цвета логотипа и чёрная обводка, «Зефир» — мягкие пастельные кнопки. У каждой схемы есть светлый и тёмный вид. Выбор хранится на этом устройстве."
            options={PALETTES.map((p) => ({ value: p, title: PALETTE_TITLES[p] }))}
            value={palette}
            testId="palette"
            onChange={(p) => {
              setPalette(p);
              setPaletteState(p);
            }}
          />
        </Section>

        <Section title="Занятия">
          <Choice
            label="Цель дня"
            hint="Сколько слов в день выучить. Цель видна в блоке «Мой путь» на главной."
            options={DAILY_GOAL_OPTIONS.map((n) => ({
              value: n,
              title: n === 0 ? "Выкл." : `${n} ${plural(n, "слово", "слова", "слов")}`,
            }))}
            value={settings.dailyGoal}
            disabled={busy}
            testId="goal"
            onChange={(n) => void change({ dailyGoal: n })}
          />
          <Choice
            label="Фразы-примеры от лица"
            hint="В иврите «я иду» мужчина говорит «אני הולך», а женщина «אני הולכת». Фразы на карточках слов и их озвучка будут от лица, которое вы выберете."
            options={LEARNER_GENDERS.map((g) => ({ value: g, title: LEARNER_GENDER_TITLES[g] }))}
            value={settings.gender}
            disabled={busy}
            testId="gender"
            onChange={(g) => void change({ gender: g })}
          />
        </Section>

        <RemindersSettings />

        <Section title="Новости">
          <Toggle
            label="Новости о приложении"
            hint="Иногда бот присылает в Telegram статью о том, что появилось в Milav и где это найти. Пишет днём и не в шаббат."
            checked={settings.news}
            disabled={busy}
            testId="toggle-news"
            onChange={(v) => void change({ news: v })}
          />
        </Section>

        <Section title="Звук и отклик">
          <Choice
            label="Скорость озвучки"
            hint="Как быстро звучат слова, буквы и фразы. «Медленнее» помогает расслышать каждый звук. Хранится на этом устройстве."
            options={AUDIO_SPEEDS.map((s) => ({ value: s, title: AUDIO_SPEED_TITLES[s] }))}
            value={speed}
            testId="audio-speed"
            onChange={(s) => {
              setAudioSpeed(s);
              setSpeed(s);
            }}
          />
          <Toggle
            label="Вибрация"
            hint="Лёгкий отклик на телефоне при получении бейджа. Настройка хранится только на этом устройстве."
            checked={vibration}
            testId="toggle-haptics"
            onChange={(v) => {
              setHapticsEnabled(v);
              setVibration(v);
            }}
          />
          {features.repeatBlitz && motionSupported() && (
            <Toggle
              label="Отвечать движением телефона"
              hint="В «Быстром круге» можно отвечать наклоном: вправо «верно», влево «неверно». Кнопки остаются. Настройка хранится только на этом устройстве."
              checked={motion}
              testId="toggle-motion"
              onChange={(v) => {
                setMotionEnabled(v);
                setMotion(v);
              }}
            />
          )}
          {features.repeatBlitz && motionSupported() && motion && (
            <Choice
              label="Чуткость наклона"
              hint="Если ответы срабатывают от случайных движений, выберите «Спокойная»: наклон нужно сделать глубже и подержать дольше. Хранится на этом устройстве."
              options={TILT_LEVELS_ORDER.map((l) => ({ value: l, title: TILT_LEVEL_TITLES[l] }))}
              value={tiltLevel}
              testId="tilt-level"
              onChange={(l) => {
                setTiltLevel(l);
                setTiltLevelState(l);
              }}
            />
          )}
        </Section>

        <Section title="Приватность" id="privacy">
          {features.leaderboard && (
            <Toggle
              label="Показывать меня в таблице лидеров"
              hint={`Другие увидят ваше имя из Telegram (без фамилии и имени пользователя)${settings.showPhoto ? ", фото из Telegram" : ""}, статус, число сданных уроков и очки.`}
              checked={settings.leaderboard}
              disabled={busy}
              testId="toggle-leaderboard"
              onChange={(v) => void change({ leaderboard: v })}
            />
          )}
          <Toggle
            label="Моё фото из Telegram"
            hint="Ваш аватар из Telegram виден в шапке приложения вместо фигуры статуса, а если вы в таблице лидеров, то и другим на любом месте. Статус остаётся на экране достижений. По умолчанию включено; выключите, и вместо фото будет фигура статуса."
            checked={settings.showPhoto}
            disabled={busy}
            testId="toggle-show-photo"
            onChange={(v) => void change({ showPhoto: v })}
          />
          {features.leaderboard && settings.leaderboard && (
            <Toggle
              label="Показывать фамилию в тройке лидеров"
              hint="Если вы войдёте в тройку, другие увидят ваше имя вместе с фамилией из Telegram. По умолчанию выключено: везде видно только имя."
              checked={settings.leaderboardProfile}
              disabled={busy}
              testId="toggle-leaderboard-profile"
              onChange={(v) => void change({ leaderboardProfile: v })}
            />
          )}
          <Toggle
            label="Учитывать меня в сравнении"
            hint="Ваши очки попадают в общую картину «как у тех, кто пришёл в одно время». Имя не показывается."
            checked={!settings.cohortExcluded}
            disabled={busy}
            testId="toggle-cohort"
            onChange={(v) => void change({ cohortExcluded: !v })}
          />
          <Button variant="ghost" block onClick={onPrivacy} data-testid="open-privacy">
            <FileText className="size-icon" aria-hidden />
            Политика конфиденциальности
          </Button>
          <DeleteData onDeleted={() => setDeleted(true)} />
        </Section>

        <Section title="Аккаунт">
          <TelegramId id={me.user.id} />
          {me.staff && (
            <p className="text-sm text-ink-soft" data-testid="staff-role">
              Вы в команде приложения: {STAFF_ROLE_TITLES[me.staff.role].toLowerCase()}
              {me.staff.owner ? " (владелец)" : ""}.
            </p>
          )}
          {me.staff?.role === "admin" && (
            <Button variant="secondary" block onClick={onAdmin} data-testid="open-admin">
              <Shield className="size-icon" aria-hidden />
              Панель администратора
            </Button>
          )}
          {me.staff?.role === "reviewer" && (
            <Button variant="secondary" block onClick={onReview} data-testid="open-review">
              <BookCheck className="size-icon" aria-hidden />
              Проверка слов
            </Button>
          )}
        </Section>

        {message && (
          <p className="text-danger" role="alert">
            {message}
          </p>
        )}
      </main>
    </>
  );
}

/** Telegram id: его называют владельцу, чтобы он добавил человека в команду (проверяющим или администратором). */
function TelegramId({ id }: { id: number }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <div className="font-semibold">Ваш Telegram id</div>
      <p className="mb-2 text-sm text-ink-soft">Нужен, если вас добавляют в команду приложения.</p>
      <div className="flex items-center gap-2">
        <code className="select-all rounded-control bg-page px-3 py-2 font-semibold" data-testid="my-telegram-id">
          {id}
        </code>
        <Button
          variant="ghost"
          className="min-h-10"
          onClick={() => {
            navigator.clipboard?.writeText(String(id)).then(
              () => setCopied(true),
              () => setCopied(false),
            );
          }}
        >
          {copied ? <Check className="size-icon" aria-hidden /> : <Copy className="size-icon" aria-hidden />}
          {copied ? "Скопировано" : "Скопировать"}
        </Button>
      </div>
    </div>
  );
}
