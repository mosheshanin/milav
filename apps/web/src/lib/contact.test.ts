import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./telemetry", () => ({ reportEvent: vi.fn() }));

import { AUTHOR_LINK, openAuthorChat } from "./contact";
import { reportEvent } from "./telemetry";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(reportEvent).mockClear();
});

describe("написать автору", () => {
  it("ссылка на личный Telegram владельца", () => {
    expect(AUTHOR_LINK).toBe("https://t.me/y_o_g_g_y");
  });

  it("в Telegram открывает чат его средствами и отмечает нажатие", () => {
    const openTelegramLink = vi.fn();
    const open = vi.fn();
    vi.stubGlobal("window", { Telegram: { WebApp: { openTelegramLink } }, open });
    openAuthorChat();
    expect(openTelegramLink).toHaveBeenCalledWith(AUTHOR_LINK);
    expect(open).not.toHaveBeenCalled();
    expect(reportEvent).toHaveBeenCalledWith("contact_author");
  });

  it("вне Telegram открывает ссылку в новой вкладке", () => {
    const open = vi.fn();
    vi.stubGlobal("window", { open });
    openAuthorChat();
    expect(open).toHaveBeenCalledWith(AUTHOR_LINK, "_blank", "noopener");
  });
});
