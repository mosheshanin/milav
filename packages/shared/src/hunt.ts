// «Охота за словами» в камере (07.12.2026): ежедневный набор из 5 заданий из выученных слов, которые умеет находить камера.
import { CLASS_LABELS, OBJECT_LABELS } from "./arLabels";
import { COLOR_WORD_IDS } from "./colorName";

/** Все слова, которые камера умеет находить: предметы, классификатор и цвета (без повторов). */
export const CAMERA_CATALOG: string[] = [
  ...new Set([...OBJECT_LABELS.map((e) => e.wordId), ...CLASS_LABELS.map((e) => e.wordId), ...Object.values(COLOR_WORD_IDS)]),
];

const LESSON_OF = new Map<string, string>([
  ...OBJECT_LABELS.map((e) => [e.wordId, e.lessonId] as const),
  ...CLASS_LABELS.map((e) => [e.wordId, e.lessonId] as const),
  ...Object.values(COLOR_WORD_IDS).map((id) => [id, "colors-1"] as const),
]);

/** Урок, в котором лежит слово каталога камеры (нужен, чтобы получить слово по API). */
export function catalogLessonId(wordId: string): string | undefined {
  return LESSON_OF.get(wordId);
}

/** Сколько заданий в наборе дня. */
export const HUNT_SIZE = 5;

const COLOR_IDS_SET = new Set(Object.values(COLOR_WORD_IDS));

/** Детерминированный генератор по строке (одно и то же семя даёт ту же последовательность). */
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Набор «Охоты» на день: 5 разных слов или цветов, одинаковых для ученика в течение дня. Берутся выученные слова из каталога;
 * если их меньше пяти, добираются цветами (цвет ученик может найти, даже не учив слово), затем остальным каталогом.
 */
export function buildHunt(opts: { userId: number; day: string; learnedWordIds: readonly string[]; catalog: readonly string[] }): string[] {
  const rng = seeded(`${opts.userId}:${opts.day}`);
  const inCatalog = new Set(opts.catalog);
  const learned = [...new Set(opts.learnedWordIds)].filter((id) => inCatalog.has(id)).sort();
  const picked = shuffled(learned, rng).slice(0, HUNT_SIZE);
  if (picked.length < HUNT_SIZE) {
    const colors = [...COLOR_IDS_SET].filter((id) => inCatalog.has(id) && !picked.includes(id)).sort();
    picked.push(...shuffled(colors, rng).slice(0, HUNT_SIZE - picked.length));
  }
  if (picked.length < HUNT_SIZE) {
    const rest = [...opts.catalog].filter((id) => !picked.includes(id)).sort();
    picked.push(...shuffled(rest, rng).slice(0, HUNT_SIZE - picked.length));
  }
  return picked;
}

/** Ответ `GET /api/camera/hunt`: день ученика и задания с отметками. */
export interface CameraHuntResponse {
  day: string;
  tasks: { wordId: string; done: boolean }[];
}

/** Ответ `POST /api/camera/found`: засчитана ли находка, баллы за неё и сколько заданий дня выполнено. */
export interface CameraFoundResponse {
  counted: boolean;
  points: number;
  done: number;
}
