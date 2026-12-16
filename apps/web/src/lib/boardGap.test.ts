import { describe, expect, it } from "vitest";
import { gapText } from "./boardGap";

describe("отрыв от места выше", () => {
  it("называет место выше и разницу с правильным окончанием", () => {
    expect(gapText({ points: 1309 }, { points: 1331, rank: 5 })).toBe("до 5 места 22 очка");
    expect(gapText({ points: 10 }, { points: 11, rank: 6 })).toBe("до 6 места 1 очко");
    expect(gapText({ points: 100 }, { points: 205, rank: 7 })).toBe("до 7 места 105 очков");
  });

  it("при равных очках — вровень, без места выше — ничего", () => {
    expect(gapText({ points: 40 }, { points: 40, rank: 6 })).toBe("вровень с местом выше");
    expect(gapText({ points: 40 }, undefined)).toBeNull();
  });
});
