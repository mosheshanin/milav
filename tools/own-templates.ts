// Шаблоны букв владельца и датасета HHD: выгрузка из D1, сборка ownTemplates.json и hhdTemplates.json, оценка и подбор порогов.
// Запуск (из корня репозитория): npx vite-node tools/own-templates.ts <команда> [аргументы]
//
//   import <файл.json>   рисунки из ответа D1 (строки таблицы letter_templates) -> data/handwriting/own-strokes.json
//   build                data/handwriting/own-strokes.json -> packages/shared/src/handwriting/ownTemplates.json
//   report [fonts]       оценка с текущими параметрами: по буквам, путаницы, обман; «fonts» без шаблонов владельца
//   sweep                перебор maxDistance и slack: принято верных / принято чужих
//   hhd build <hhd-bitmaps.json>   типичные начертания из датасета HHD -> packages/shared/src/handwriting/hhdTemplates.json
//   hhd report <hhd-bitmaps.json>  оценка на проверочной части HHD и на рисунках владельца, с шаблонами HHD и без
//   hhd sweep <hhd-bitmaps.json>   перебор числа шаблонов HHD на форму и slack
//
// В report и sweep шаблоны HHD входят в набор вместе со шрифтами, как в приложении.
// Подробности и порядок работы: docs/ROADMAP.md (п. 12), docs/DEPLOY.md (раздел «Шаблоны букв»).
import { readFileSync, writeFileSync } from "node:fs";
import {
  HEBREW_LETTERS,
  HHD_MAX_RANK,
  HHD_TEMPLATES_PER_LETTER,
  LETTER_NAMES,
  RECOGNIZER,
  TEMPLATE_VARIANTS_PER_LETTER,
  buildHhdTemplates,
  buildOwnTemplates,
  buildTemplates,
  drawingsFromRows,
  evaluateDrawings,
  evaluateSamples,
  hhdHeightScale,
  hhdSamples,
  loadBaseTemplates,
  sortDrawings,
  withRecognizer,
  type EvaluationMode,
  type EvaluationReport,
  type HhdImage,
  type RawTemplate,
  type RecordedDrawing,
  type Template,
} from "@milav/shared";

const STROKES_FILE = new URL("../data/handwriting/own-strokes.json", import.meta.url);
const TEMPLATES_FILE = new URL("../packages/shared/src/handwriting/ownTemplates.json", import.meta.url);
const HHD_FILE = new URL("../packages/shared/src/handwriting/hhdTemplates.json", import.meta.url);

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const num = (v: number) => (Number.isFinite(v) ? v.toFixed(3) : "—");
const name = (letter: string) => `${letter} ${LETTER_NAMES[letter] ?? ""}`.trim();

function readDrawings(): RecordedDrawing[] {
  return JSON.parse(readFileSync(STROKES_FILE, "utf8")) as RecordedDrawing[];
}

function readOwnTemplates(): RawTemplate[] {
  return JSON.parse(readFileSync(TEMPLATES_FILE, "utf8")) as RawTemplate[];
}

function readHhdTemplates(): Template[] {
  return buildTemplates(JSON.parse(readFileSync(HHD_FILE, "utf8")) as RawTemplate[]);
}

/** Шрифты и шаблоны HHD: всё, кроме шаблонов владельца (они в оценке берутся из рисунков). */
async function baseSet(): Promise<Template[]> {
  return [...(await loadBaseTemplates()), ...readHhdTemplates()];
}

function importRows(file: string): void {
  const drawings = drawingsFromRows(JSON.parse(readFileSync(file, "utf8")));
  const sorted = sortDrawings(drawings);
  writeFileSync(STROKES_FILE, JSON.stringify(sorted));
  console.log(`Рисунков: ${sorted.length} (пропущено ${drawings.length - sorted.length}). Файл: data/handwriting/own-strokes.json`);
  coverage(sorted);
}

function coverage(drawings: RecordedDrawing[]): void {
  const counts = new Map<string, number>();
  for (const d of drawings) counts.set(d.letter, (counts.get(d.letter) ?? 0) + 1);
  const missing = HEBREW_LETTERS.filter((l) => (counts.get(l) ?? 0) < TEMPLATE_VARIANTS_PER_LETTER);
  if (missing.length) {
    console.log(`Не хватает вариантов у: ${missing.map((l) => `${l} ${counts.get(l) ?? 0}/${TEMPLATE_VARIANTS_PER_LETTER}`).join(", ")}`);
  } else {
    console.log(`Записаны все ${HEBREW_LETTERS.length} форм по ${TEMPLATE_VARIANTS_PER_LETTER} вариантов.`);
  }
}

function build(): void {
  const drawings = readDrawings();
  const templates = buildOwnTemplates(drawings);
  writeFileSync(TEMPLATES_FILE, JSON.stringify(templates));
  console.log(`Шаблонов владельца: ${templates.length} из ${drawings.length} рисунков. Файл: ${TEMPLATES_FILE.pathname}`);
  coverage(drawings);
}

function printReport(r: EvaluationReport, mode: EvaluationMode): void {
  console.log(
    `Режим: ${mode === "fonts" ? "только шрифты" : "шрифты + остальные рисунки владельца (без самого рисунка)"}. ` +
      `Шаблоны HHD: ${readHhdTemplates().length}. Параметры: maxDistance=${RECOGNIZER.maxDistance}, slack=${RECOGNIZER.slack}, aspectWeight=${RECOGNIZER.aspectWeight}, heightWeight=${RECOGNIZER.heightWeight}`,
  );
  console.log(`Рисунков: ${r.drawings}. Верные приняты: ${r.accepted} (${pct(r.acceptRate)}). Чужие приняты: ${pct(r.falseAcceptRate)} пар.\n`);
  console.log("форма            принято  среднее  наибольшее  ближайшая чужая");
  for (const l of r.letters) {
    const wrong = l.nearestWrong ? `${l.nearestWrong.letter} ${num(l.nearestWrong.distance)}` : "—";
    const rejected = l.rejectedSlots.length ? `  отклонены варианты: ${l.rejectedSlots.map((s) => s + 1).join(", ")}` : "";
    console.log(
      `${name(l.letter).padEnd(16)} ${`${l.accepted}/${l.drawings}`.padEnd(8)} ${num(l.meanDistance).padEnd(8)} ${num(l.maxDistance).padEnd(11)} ${wrong}${rejected}`,
    );
  }
  const show = (title: string, pairs: EvaluationReport["confusions"]) => {
    console.log(`\n${title}`);
    if (!pairs.length) console.log("  нет");
    for (const p of pairs.slice(0, 12)) console.log(`  ${p.drawn} → ${p.other}: ${p.count}`);
  };
  show("Рисунок больше похож на другую букву (X → Y: сколько раз):", r.confusions);
  show("Рисунок принят как другая буква (X → Y: сколько раз):", r.falseAccepts);
}

async function report(mode: EvaluationMode): Promise<void> {
  printReport(evaluateDrawings(readDrawings(), await baseSet(), mode), mode);
}

async function sweep(): Promise<void> {
  const fonts = await baseSet();
  const drawings = readDrawings();
  console.log("maxDistance  slack  верные приняты  чужие приняты");
  for (const maxDistance of [0.08, 0.1, 0.12, 0.14, 0.16, 0.18, 0.2, 0.24]) {
    for (const slack of [1.0, 1.05, 1.1, 1.2]) {
      const r = withRecognizer({ maxDistance, slack }, () => evaluateDrawings(drawings, fonts, "leave-one-out"));
      console.log(`${String(maxDistance).padEnd(12)} ${String(slack).padEnd(6)} ${pct(r.acceptRate).padEnd(15)} ${pct(r.falseAcceptRate)}`);
    }
  }
}

/** Шрифты и шаблоны владельца: по ним отсеиваются картинки HHD с ошибкой разметки. */
async function referenceSet(): Promise<Template[]> {
  return [...(await loadBaseTemplates()), ...buildTemplates(readOwnTemplates())];
}

function hhdData(file: string | undefined) {
  if (!file) throw new Error("Укажите файл картинок: hhd <команда> <hhd-bitmaps.json> (docs/DEPLOY.md, «Датасет HHD»)");
  const images = JSON.parse(readFileSync(file, "utf8")) as HhdImage[];
  const samples = hhdSamples(images, hhdHeightScale(images, readOwnTemplates()));
  const test = samples.filter((s) => s.image.split === "test").map((s) => ({ letter: s.image.letter, features: s.features }));
  return { images, samples, test };
}

async function hhdBuild(file: string | undefined): void {
  const { images, samples } = hhdData(file);
  const templates = buildHhdTemplates(samples, await referenceSet());
  writeFileSync(HHD_FILE, JSON.stringify(templates));
  console.log(
    `Картинок: ${images.length}, с линией после утончения ${samples.length}. ` +
      `Шаблонов HHD: ${templates.length} (по ${HHD_TEMPLATES_PER_LETTER} на форму из обучающей части, ` +
      `буква картинки среди ${HHD_MAX_RANK} самых похожих). Файл: ${HHD_FILE.pathname}`,
  );
}

function hhdLine(title: string, test: ReturnType<typeof hhdData>["test"], fonts: Template[], hhd: Template[]) {
  const own = buildTemplates(readOwnTemplates());
  const r = evaluateSamples(test, [...fonts, ...own, ...hhd]);
  const o = evaluateDrawings(readDrawings(), [...fonts, ...hhd], "leave-one-out");
  console.log(
    `${title.padEnd(22)} HHD: верные ${pct(r.acceptRate).padEnd(6)} чужие ${pct(r.falseAcceptRate).padEnd(5)} | ` +
      `владелец: верные ${pct(o.acceptRate).padEnd(6)} чужие ${pct(o.falseAcceptRate)}`,
  );
  return r;
}

async function hhdReport(file: string | undefined): Promise<void> {
  const { test } = hhdData(file);
  const fonts = await loadBaseTemplates();
  console.log(
    `Проверочная часть HHD: ${test.length} картинок (в шаблоны не входят). Владелец: каждый рисунок против остальных, без себя.\n` +
      `slack=${RECOGNIZER.slack}, maxDistance=${RECOGNIZER.maxDistance}\n`,
  );
  hhdLine("без шаблонов HHD", test, fonts, []);
  const r = hhdLine(`с шаблонами HHD (${readHhdTemplates().length})`, test, fonts, readHhdTemplates());
  console.log("\nКартинка HHD больше похожа на другую букву (X → Y: сколько раз):");
  for (const p of r.confusions.slice(0, 12)) console.log(`  ${p.drawn} → ${p.other}: ${p.count}`);
}

async function hhdSweep(file: string | undefined): Promise<void> {
  const { test, samples } = hhdData(file);
  const fonts = await loadBaseTemplates();
  const reference = await referenceSet();
  hhdLine("без шаблонов HHD", test, fonts, []);
  // Перебор долгий (несколько минут): отсев по месту буквы, шаблонов на форму, slack.
  for (const maxRank of [2, 3]) {
    for (const perLetter of [5, 7, 10]) {
      const hhd = buildTemplates(buildHhdTemplates(samples, reference, perLetter, maxRank));
      for (const slack of [1.1, 1.15, 1.2]) {
        withRecognizer({ slack }, () => hhdLine(`место ≤${maxRank}, ${perLetter}/форму, ${slack}`, test, fonts, hhd));
      }
    }
  }
}

const [command, arg, file] = process.argv.slice(2);
switch (command) {
  case "import":
    if (!arg) throw new Error("Укажите файл с ответом D1: import <файл.json>");
    importRows(arg);
    break;
  case "build":
    build();
    break;
  case "report":
    await report(arg === "fonts" ? "fonts" : "leave-one-out");
    break;
  case "sweep":
    await sweep();
    break;
  case "hhd":
    if (arg === "build") await hhdBuild(file);
    else if (arg === "report") await hhdReport(file);
    else if (arg === "sweep") await hhdSweep(file);
    else console.log("Команды HHD: hhd build | hhd report | hhd sweep <hhd-bitmaps.json>");
    break;
  default:
    console.log("Команды: import <файл.json> | build | report [fonts] | sweep | hhd build|report|sweep <hhd-bitmaps.json>");
}
