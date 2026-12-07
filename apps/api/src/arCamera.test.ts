// Выключатель «Камера: найди и назови» (07.12.2026, docs/superpowers/specs/2026-12-07-ar-camera-design.md).
import { beforeEach, describe, expect, it } from "vitest";
import type { Bindings } from "./env";
import { api, ctx, resetHarness } from "./test-utils/harness";

const OWNER = 9001;
const STUDENT = 9002;
beforeEach(() => resetHarness());

const env = (): Bindings => ({ ...ctx.env, ADMIN_IDS: `${OWNER}` });
const json = { "Content-Type": "application/json" };
const meOf = async (as: number) => (await (await api("/api/me", { as }, env())).json()) as any;
const setMode = (key: string, value: string) =>
  api("/api/admin/config", { method: "PUT", as: OWNER, body: JSON.stringify({ key, value }), headers: json }, env());

describe("выключатель arCamera", () => {
  it("по умолчанию «команда»: ученику выключено, владельцу включено", async () => {
    expect((await meOf(STUDENT)).play.features.arCamera).toBe(false);
    expect((await meOf(OWNER)).play.features.arCamera).toBe(true);
  });

  it("«все» открывает ученику, «выкл.» закрывает всем, включая владельца", async () => {
    await setMode("arCamera", "all");
    expect((await meOf(STUDENT)).play.features.arCamera).toBe(true);
    await setMode("arCamera", "off");
    expect((await meOf(STUDENT)).play.features.arCamera).toBe(false);
    expect((await meOf(OWNER)).play.features.arCamera).toBe(false);
  });

  it("камера не зависит от выключателя повторения слов", async () => {
    await setMode("arCamera", "all");
    await setMode("repeat", "off");
    expect((await meOf(STUDENT)).play.features.arCamera).toBe(true);
  });
});
