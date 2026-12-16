import { Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import { ALPHABET_ALL_ID } from "@milav/shared";
import { AppProvider, useApp } from "./AppContext";
import { Button, Notice } from "./components/ui";
import { getLessonMeta } from "./lib/lessons";
import { ACHIEVEMENTS, ADMIN, BLITZ, HOME, LEADERBOARD, NUMBERS, RECORD, REPEAT, REVIEW, WORDS, browserStorage, hasSavedScreen, restoreScreen, saveScreen, type Screen } from "./lib/screen";
import { Achievements } from "./screens/Achievements";
import { Home } from "./screens/Home";
import { Leaderboard } from "./screens/Leaderboard";
import { FormsPractice } from "./screens/FormsPractice";
import { MyWords } from "./screens/MyWords";
import { NumbersTrainer } from "./screens/NumbersTrainer";
import { Blitz } from "./screens/Blitz";
import { Repeat } from "./screens/Repeat";
import { Quiz } from "./screens/Quiz";
import { Settings } from "./screens/Settings";
import { Privacy } from "./screens/Privacy";
import { Study } from "./screens/Study";
import { launchTarget } from "./telegram";

// Панель и запись шаблонов подгружаются отдельными файлами: ученики их код не скачивают (docs/ADMIN.md).
const Admin = lazy(() => import("./screens/admin/Admin"));
const Review = lazy(() => import("./screens/admin/Review"));
const RecordScreen = lazy(() => import("./screens/Record").then((m) => ({ default: m.RecordScreen })));

/** Экран только для администраторов. Остальным (например, после снятия роли) «Нет доступа»; сервер всё равно проверяет сам. */
function AdminOnly({ children, onBack }: { children: ReactNode; onBack: () => void }) {
  const { me } = useApp();
  if (me.staff?.role !== "admin") {
    return (
      <Notice title="Нет доступа">
        <p>Этот раздел открыт только администраторам приложения.</p>
        <p className="mt-2 text-sm">
          Ваш Telegram id: <b data-testid="my-id">{me.user.id}</b>. Его можно назвать владельцу, чтобы он добавил вас в команду.
        </p>
        <Button className="mt-block" onClick={onBack}>
          На главную
        </Button>
      </Notice>
    );
  }
  return <Suspense fallback={<Notice title="Загрузка…" />}>{children}</Suspense>;
}

/** Экран для всей команды (администраторов и проверяющих): проверка слов. */
function StaffOnly({ children, onBack }: { children: ReactNode; onBack: () => void }) {
  const { me } = useApp();
  if (!me.staff) {
    return (
      <Notice title="Нет доступа">
        <p>Проверка слов открыта только команде приложения.</p>
        <Button className="mt-block" onClick={onBack}>
          На главную
        </Button>
      </Notice>
    );
  }
  return <Suspense fallback={<Notice title="Загрузка…" />}>{children}</Suspense>;
}

/** Первый экран: сохранённое место, а при первом открытии ещё и особая цель запуска (`startapp=record`). */
function initialScreen(): Screen {
  const storage = browserStorage();
  if (!hasSavedScreen(storage) && launchTarget() === "record") return RECORD;
  return restoreScreen(storage, (id) => !!getLessonMeta(id));
}

export function App() {
  // Место запоминается, поэтому перезагрузка или свёрнутое приложение не уводят на главную.
  const [screen, setScreen] = useState<Screen>(initialScreen);

  useEffect(() => {
    saveScreen(browserStorage(), screen);
  }, [screen]);

  return (
    <AppProvider
      fallback={(load) => {
        if (load.state === "loading") return <Notice title="Загрузка…" />;
        if (load.state === "no-auth") {
          return (
            <Notice title="Откройте приложение в Telegram">
              Milav работает как мини-приложение: найдите бота в Telegram и нажмите кнопку меню.
            </Notice>
          );
        }
        if (load.code === "bot_token_missing") {
          return <Notice title="Сервер ещё не настроен">Не задан токен бота. Загляните позже.</Notice>;
        }
        if (load.code === "unauthorized") {
          return <Notice title="Не удалось войти">Закройте приложение и откройте его снова из Telegram.</Notice>;
        }
        return <Notice title="Нет связи с сервером">Проверьте интернет и откройте приложение снова.</Notice>;
      }}
    >
      {screen.name === "home" && (
        <Home
          onOpen={(lessonId) => setScreen({ name: "study", lessonId })}
          onOpenQuiz={(lessonId) => setScreen({ name: "quiz", lessonId })}
          onAchievements={() => setScreen(ACHIEVEMENTS)}
          onLeaderboard={() => setScreen(LEADERBOARD)}
          onSettings={() => setScreen({ name: "settings", from: "home" })}
          onRepeat={() => setScreen(REPEAT)}
          onBlitz={() => setScreen(BLITZ)}
          onWords={() => setScreen(WORDS)}
          onNumbers={() => setScreen(NUMBERS)}
          // Камера живёт на отдельной странице со своей политикой безопасности (public/_headers).
          onCamera={() => window.location.assign(`/camera/${window.location.search}`)}
        />
      )}
      {screen.name === "repeat" && <Repeat onBack={() => setScreen(HOME)} onWords={() => setScreen(WORDS)} />}
      {screen.name === "blitz" && <Blitz onBack={() => setScreen(HOME)} />}
      {screen.name === "numbers" && <NumbersTrainer onBack={() => setScreen(HOME)} />}
      {screen.name === "words" && <MyWords onBack={() => setScreen(HOME)} onRepeat={() => setScreen(REPEAT)} />}
      {screen.name === "study" && (
        <Study
          lessonId={screen.lessonId}
          onBack={() => setScreen(HOME)}
          onQuiz={() => setScreen({ name: "quiz", lessonId: screen.lessonId })}
          onPractice={() => setScreen({ name: "practice", lessonId: screen.lessonId })}
        />
      )}
      {screen.name === "practice" && (
        <FormsPractice lessonId={screen.lessonId} onBack={() => setScreen({ name: "study", lessonId: screen.lessonId })} />
      )}
      {screen.name === "quiz" && (
        <Quiz
          lessonId={screen.lessonId}
          // У общей викторины по всем буквам нет своего урока, из неё возвращаются на главную.
          onBack={() => setScreen(screen.lessonId === ALPHABET_ALL_ID ? HOME : { name: "study", lessonId: screen.lessonId })}
          onHome={() => setScreen(HOME)}
        />
      )}
      {screen.name === "achievements" && (
        <Achievements
          onBack={() => setScreen(HOME)}
          onLeaderboard={() => setScreen(LEADERBOARD)}
          onSettings={() => setScreen({ name: "settings", from: "achievements" })}
        />
      )}
      {screen.name === "settings" && (
        <Settings
          onBack={() => setScreen(screen.from === "achievements" ? ACHIEVEMENTS : screen.from === "leaderboard" ? LEADERBOARD : HOME)}
          onAdmin={() => setScreen(ADMIN)}
          onReview={() => setScreen(REVIEW)}
          onPrivacy={() => setScreen({ name: "privacy", from: screen.from })}
          focusPrivacy={screen.from === "leaderboard"}
        />
      )}
      {screen.name === "privacy" && <Privacy onBack={() => setScreen({ name: "settings", from: screen.from })} />}
      {screen.name === "leaderboard" && (
        <Leaderboard onBack={() => setScreen(HOME)} onSettings={() => setScreen({ name: "settings", from: "leaderboard" })} />
      )}
      {screen.name === "admin" && (
        <AdminOnly onBack={() => setScreen(HOME)}>
          <Admin onBack={() => setScreen({ name: "settings", from: "home" })} onRecord={() => setScreen({ name: "record", from: "admin" })} />
        </AdminOnly>
      )}
      {screen.name === "review" && (
        <StaffOnly onBack={() => setScreen(HOME)}>
          <Review onBack={() => setScreen({ name: "settings", from: "home" })} />
        </StaffOnly>
      )}
      {screen.name === "record" && (
        <AdminOnly onBack={() => setScreen(HOME)}>
          <RecordScreen onBack={() => setScreen(screen.from === "admin" ? ADMIN : HOME)} />
        </AdminOnly>
      )}
    </AppProvider>
  );
}
