import { describe, expect, it, vi } from "vitest";
import { onFirstChoice, setFirstChoice, takeFirstChoice } from "./firstChoice";

describe("выбор пути на заставке", () => {
  it("забирается один раз", () => {
    expect(takeFirstChoice()).toBeNull();
    setFirstChoice("words");
    expect(takeFirstChoice()).toBe("words");
    expect(takeFirstChoice()).toBeNull();
  });

  it("главная узнаёт о выборе, сделанном после её загрузки, и может отписаться", () => {
    const listener = vi.fn();
    const off = onFirstChoice(listener);
    setFirstChoice("alphabet");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(takeFirstChoice()).toBe("alphabet");
    off();
    setFirstChoice("words");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(takeFirstChoice()).toBe("words");
  });
});
