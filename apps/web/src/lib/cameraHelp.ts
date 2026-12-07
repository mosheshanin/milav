// Помощь, когда камера не включилась. Образец: lib/micHelp.ts (для микрофона). `platform` берётся из Telegram.WebApp.platform.
export interface CameraHelp {
  title: string;
  steps: string[];
}

/** Как разрешить камеру Telegram на разных устройствах. */
function allowSteps(platform: string | undefined): string[] {
  const p = (platform ?? "").toLowerCase();
  if (p === "ios") {
    return ["Откройте «Настройки» телефона", "Найдите в списке Telegram", "Включите переключатель «Камера»", "Вернитесь в Telegram и нажмите «Попробовать снова»"];
  }
  if (p.startsWith("android")) {
    return ["Откройте «Настройки» телефона", "Приложения, затем Telegram, затем «Разрешения»", "Выберите «Камера» и «Разрешить»", "Вернитесь в Telegram и нажмите «Попробовать снова»"];
  }
  return ["Нажмите на значок замка или камеры в адресной строке", "Выберите «Разрешить» для камеры", "Обновите страницу и нажмите «Попробовать снова»"];
}

/** Что показать человеку по ошибке `getUserMedia`. */
export function cameraErrorHelp(error: { name: string }, platform: string | undefined): CameraHelp {
  switch (error.name) {
    case "NotAllowedError":
    case "SecurityError":
      return { title: "Нет доступа к камере", steps: allowSteps(platform) };
    case "NotFoundError":
    case "OverconstrainedError":
      return { title: "Камера не найдена", steps: ["Проверьте, что на устройстве есть камера", "Нажмите «Попробовать снова»"] };
    case "NotReadableError":
    case "AbortError":
      return { title: "Камера занята", steps: ["Закройте другие приложения, которые используют камеру", "Нажмите «Попробовать снова»"] };
    default:
      return { title: "Не удалось включить камеру", steps: ["Закройте другие приложения с камерой", "Нажмите «Попробовать снова»"] };
  }
}
