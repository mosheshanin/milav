import { describe, expect, it } from "vitest";
import { lessons } from "./index";

/**
 * Ошибки чтения, найденные двойной проверкой уроков 22.12.2026 (жалобы учеников: «камА» вместо «кАма», непроизносимые слова).
 * Здесь только то, что проверяется правилом; остальное проверяет носитель.
 */
const readings = lessons.flatMap((l) =>
  l.words.flatMap((w) => {
    const own = [{ at: w.id, translit: w.translit }];
    const forms = Object.entries(w.forms ?? {}).map(([k, f]) => ({ at: `${w.id} ${k}`, translit: f?.translit ?? "" }));
    const verb = (["present", "past", "future", "imperative"] as const).flatMap((t) =>
      Object.entries(w.verb?.[t] ?? {}).map(([k, f]) => ({ at: `${w.id} ${t}.${k}`, translit: (f as { translit: string }).translit })),
    );
    return [...own, ...forms, ...verb];
  }),
);
const plain = (t: string) => t.replaceAll("\u0301", "");
const CONSONANT = "[бвгджзклмнпрстфхцчш]";

describe("чтение слов и форм (22.12.2026)", () => {
  it("шва после р, л, м, н в начале слова слышна как «е»: рехока́, левана́, мелеа́", () => {
    const bad = readings.filter(({ translit }) => plain(translit).split(" ").some((p) => new RegExp(`^[рлмн]${CONSONANT}`).test(p)));
    expect(bad).toEqual([]);
  });

  it("нет трёх согласных подряд: тихтеви́, а не тихтви́", () => {
    // Заимствования, где три согласных слышны и в живой речи: инстала́тор, электро́ни, А́нглия, англи́т.
    const bad = readings.filter(({ at, translit }) => at !== "work-2-plumber" && at !== "work-5-email" && at !== "countries-1-england" && !/^(countries-2|nationalities-1)-english/.test(at) && new RegExp(`${CONSONANT}{3}`).test(plain(translit)));
    expect(bad).toEqual([]);
  });

  it("у глаголов типа לקום прошедшее 3-го лица с ударением на корне: ка́ма, ка́му", () => {
    const hollow = lessons.flatMap((l) => l.words).filter((w) => ["לבוא", "לשים", "לקום", "לגור", "לרוץ", "לשיר", "לנוח"].includes(w.he));
    expect(hollow).toHaveLength(7);
    for (const w of hollow) for (const k of ["3fs", "3p"] as const) expect(w.verb!.past[k].translit, `${w.id} ${k}`).toMatch(/^[^аеиоу]+а\u0301/);
  });
});
