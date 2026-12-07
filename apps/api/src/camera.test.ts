// «Охота за словами» и баллы за находки камеры (07.12.2026): день по поясу ученика, одно слово раз в сутки, 10 находок = 1 балл.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CAMERA_CATALOG, type CameraFoundResponse, type CameraHuntResponse } from "@milav/shared";
import type { Bindings } from "./env";
import { api, ctx, resetHarness, statsRow } from "./test-utils/harness";

const OWNER = 9101;
const STUDENT = 9102;

beforeEach(() => {
  resetHarness();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-07T09:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const env = (): Bindings => ({ ...ctx.env, ADMIN_IDS: `${OWNER}` });
const json = { "Content-Type": "application/json" };
const setMode = (value: string) =>
  api("/api/admin/config", { method: "PUT", as: OWNER, body: JSON.stringify({ key: "arCamera", value }), headers: json }, env());
const found = async (as: number, wordId: unknown) => {
  const res = await api("/api/camera/found", { method: "POST", as, body: JSON.stringify({ wordId }), headers: json }, env());
  return { status: res.status, body: (await res.json()) as CameraFoundResponse & { error?: string } };
};
const hunt = async (as: number) => {
  const res = await api("/api/camera/hunt", { as }, env());
  return { status: res.status, body: (await res.json()) as CameraHuntResponse & { error?: string } };
};

describe("камера: охота и находки", () => {
  it("выключатель выключен: 403 feature_off (и на чтение, и на запись)", async () => {
    await setMode("off");
    expect((await hunt(STUDENT)).body.error).toBe("feature_off");
    const f = await found(STUDENT, CAMERA_CATALOG[0]);
    expect(f.status).toBe(403);
    expect(f.body.error).toBe("feature_off");
  });

  it("охота: пять заданий (цвета, пока ничего не выучено), отметки done растут после находки", async () => {
    await setMode("all");
    const first = (await hunt(STUDENT)).body;
    expect(first.tasks).toHaveLength(5);
    expect(first.tasks.every((t) => !t.done)).toBe(true);
    const target = first.tasks[0]!.wordId;
    expect((await found(STUDENT, target)).body).toMatchObject({ counted: true, done: 1 });
    const after = (await hunt(STUDENT)).body;
    expect(after.tasks.map((t) => t.wordId)).toEqual(first.tasks.map((t) => t.wordId));
    expect(after.tasks.find((t) => t.wordId === target)?.done).toBe(true);
  });

  it("слово засчитывается один раз в сутки: повтор не растит счёт, завтра снова можно", async () => {
    await setMode("all");
    const id = CAMERA_CATALOG[0]!;
    expect((await found(STUDENT, id)).body.counted).toBe(true);
    const again = await found(STUDENT, id);
    expect(again.body).toMatchObject({ counted: false, points: 0 });
    expect((await statsRow(STUDENT)).repeat_credit).toBe(1);
    vi.setSystemTime(new Date("2026-12-08T09:00:00Z"));
    expect((await found(STUDENT, id)).body.counted).toBe(true);
    expect((await statsRow(STUDENT)).repeat_credit).toBe(2);
  });

  it("десятая находка даёт 1 балл", async () => {
    await setMode("all");
    const before = ((await (await api("/api/me", { as: STUDENT }, env())).json()) as any).points as number;
    const results: CameraFoundResponse[] = [];
    for (const id of CAMERA_CATALOG.slice(0, 10)) results.push((await found(STUDENT, id)).body);
    expect(results.map((r) => r.points)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    const after = ((await (await api("/api/me", { as: STUDENT }, env())).json()) as any).points as number;
    expect(after).toBe(before + 1);
  });

  it("слово вне каталога и неверное тело: 400", async () => {
    await setMode("all");
    expect((await found(STUDENT, "animals-1-nope")).status).toBe(400);
    expect((await found(STUDENT, 42)).status).toBe(400);
    expect((await found(STUDENT, "x".repeat(300))).status).toBe(400);
  });
});
