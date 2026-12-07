import { describe, expect, it } from "vitest";
import { AMBIGUOUS_LABELS, CLASS_LABELS, OBJECT_LABELS, classLabelToWord, labelToWord, pickAnswer } from "./arLabels";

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

describe("метки классификатора и ответ «Снять и узнать»", () => {
  it("метки классификатора не повторяются, неоднозначные слов не получают", () => {
    const labels = CLASS_LABELS.map((e) => e.label.toLowerCase());
    expect(new Set(labels).size).toBe(labels.length);
    expect(CLASS_LABELS.length).toBeGreaterThanOrEqual(100);
    for (const label of Object.keys(AMBIGUOUS_LABELS)) expect(classLabelToWord(label), label).toBeNull();
  });

  it("coffee mug с уверенностью 0,7 даёт «чашка», 0,55 даёт null (порог 0,6)", () => {
    expect(pickAnswer([{ label: "coffee mug", score: 0.7 }], 0.6)).toMatchObject({ wordId: ["home", "3", "glass"].join("-") });
    expect(pickAnswer([{ label: "coffee mug", score: 0.55 }], 0.6)).toBeNull();
  });

  it("метка без слова пропускается, берётся следующая, прошедшая порог", () => {
    const r = pickAnswer([{ label: "web site", score: 0.9 }, { label: "tabby", score: 0.7 }, { label: "pug", score: 0.3 }], 0.6);
    expect(r?.wordId).toBe(["animals", "1", "cat"].join("-"));
  });

  it("пустой список и регистр", () => {
    expect(pickAnswer([], 0.6)).toBeNull();
    expect(classLabelToWord("GRANNY SMITH")).not.toBeNull();
  });
});
