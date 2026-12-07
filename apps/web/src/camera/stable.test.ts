import { describe, expect, it } from "vitest";
import { createStableTracker } from "./stable";

const make = () => createStableTracker({ holdMs: 500, minScore: 0.5 });
const chair = (score = 0.6) => [{ label: "chair", score }];

describe("createStableTracker", () => {
  it("метка держится 400 мс: ещё не засчитана", () => {
    const t = make();
    let r = null as ReturnType<ReturnType<typeof make>["push"]>;
    for (let ms = 0; ms <= 400; ms += 100) r = t.push(ms, chair());
    expect(r).toBeNull();
  });

  it("метка держится 500 мс: засчитана", () => {
    const t = make();
    let r = null as ReturnType<ReturnType<typeof make>["push"]>;
    for (let ms = 0; ms <= 500; ms += 100) r = t.push(ms, chair());
    expect(r).toEqual({ label: "chair" });
  });

  it("смена метки сбрасывает отсчёт", () => {
    const t = make();
    for (let ms = 0; ms <= 400; ms += 100) t.push(ms, chair());
    t.push(500, [{ label: "cup", score: 0.9 }]);
    expect(t.push(600, chair())).toBeNull();
    expect(t.push(1000, chair())).toBeNull();
  });

  it("уверенность 0,4 не засчитывается", () => {
    const t = make();
    let r = null as ReturnType<ReturnType<typeof make>["push"]>;
    for (let ms = 0; ms <= 1000; ms += 100) r = t.push(ms, chair(0.4));
    expect(r).toBeNull();
  });

  it("пропуск кадров дольше 300 мс сбрасывает отсчёт", () => {
    const t = make();
    for (let ms = 0; ms <= 300; ms += 100) t.push(ms, chair());
    expect(t.push(700, chair())).toBeNull();
    expect(t.push(1100, chair())).toBeNull();
    expect(t.push(1200, chair())).toBeNull();
  });
});
