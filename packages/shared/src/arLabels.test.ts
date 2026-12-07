import { describe, expect, it } from "vitest";
import { AMBIGUOUS_LABELS, OBJECT_LABELS, labelToWord } from "./arLabels";

describe("метки детектора предметов", () => {
  it("метки не повторяются и слов не меньше 30", () => {
    const labels = OBJECT_LABELS.map((e) => e.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(OBJECT_LABELS.length).toBeGreaterThanOrEqual(30);
  });

  it("неоднозначные метки не получают слова молча", () => {
    for (const [label, reason] of Object.entries(AMBIGUOUS_LABELS)) {
      expect(reason.length, label).toBeGreaterThan(5);
      expect(labelToWord(label), label).toBeNull();
    }
    expect(Object.keys(AMBIGUOUS_LABELS)).toEqual(expect.arrayContaining(["mouse", "bat", "wine glass"]));
  });

  it("chair даёт слово «стул»", () => {
    expect(labelToWord("chair")).toMatchObject({ wordId: ["home", "2", "chair"].join("-"), lessonId: "home-2" });
  });

  it("неизвестная метка даёт null", () => {
    expect(labelToWord("person")).toBeNull();
  });
});
