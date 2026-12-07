import { describe, expect, it } from "vitest";
import { cameraErrorHelp } from "./cameraHelp";

describe("cameraErrorHelp", () => {
  it("отказ на iPhone: шаги через «Настройки», Telegram и «Камера»", () => {
    const help = cameraErrorHelp({ name: "NotAllowedError" }, "ios");
    expect(help.title).toMatch(/доступ/i);
    expect(help.steps.join(" ")).toContain("Камера");
    expect(help.steps.join(" ")).toContain("Telegram");
  });

  it("отказ на Android: разрешения приложения Telegram", () => {
    const help = cameraErrorHelp({ name: "NotAllowedError" }, "android");
    expect(help.steps.join(" ")).toContain("Разрешения");
  });

  it("камера не найдена", () => {
    const help = cameraErrorHelp({ name: "NotFoundError" }, "other");
    expect(help.title).toMatch(/не найден/i);
  });

  it("камеру занимает другое приложение", () => {
    const help = cameraErrorHelp({ name: "NotReadableError" }, "ios");
    expect(help.title).toMatch(/занят/i);
  });

  it("неизвестная ошибка: общее сообщение и совет закрыть другие приложения", () => {
    const help = cameraErrorHelp({ name: "Weird" }, undefined);
    expect(help.title).toMatch(/не удалось/i);
    expect(help.steps.length).toBeGreaterThan(0);
  });
});
