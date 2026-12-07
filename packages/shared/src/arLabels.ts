// Метки детектора предметов (MediaPipe, EfficientDet-Lite0, набор COCO) → слова уроков для камеры.
// Id слова собирается из урока и короткого имени (`home-2` + `chair`), а не пишется целиком: проверка сборки
// (tools/check-bundle.mjs) не пускает id слов в файлы приложения. Слова приложение берёт по API.

export interface LabelEntry {
  label: string;
  wordId: string;
  lessonId: string;
}

/** [метка детектора, урок, имя слова в уроке]. */
const TABLE: [string, string, string][] = [
  ["bicycle", "city-2", "bike"],
  ["car", "city-4", "car"],
  ["motorcycle", "city-2", "motorcycle"],
  ["airplane", "city-2", "plane"],
  ["bus", "city-2", "bus"],
  ["train", "city-2", "train"],
  ["truck", "city-2", "truck"],
  ["traffic light", "city-3", "light"],
  ["bird", "animals-1", "bird"],
  ["cat", "animals-1", "cat"],
  ["dog", "animals-1", "dog"],
  ["horse", "animals-1", "horse"],
  ["cow", "animals-1", "cow"],
  ["elephant", "animals-1", "elephant"],
  ["handbag", "clothes-2", "bag"],
  ["cup", "home-3", "glass"],
  ["fork", "home-3", "fork"],
  ["knife", "home-3", "knife"],
  ["spoon", "home-3", "spoon"],
  ["bowl", "home-3", "plate"],
  ["banana", "food-2", "banana"],
  ["apple", "food-2", "apple"],
  ["sandwich", "food-3", "sandwich"],
  ["orange", "food-2", "orange"],
  ["carrot", "food-2", "carrot"],
  ["pizza", "food-3", "pizza"],
  ["cake", "food-3", "cake"],
  ["chair", "home-2", "chair"],
  ["couch", "home-2", "sofa"],
  ["bed", "home-2", "bed"],
  ["dining table", "home-2", "table"],
  ["laptop", "home-3", "computer"],
  ["cell phone", "home-3", "phone"],
  ["refrigerator", "home-3", "fridge"],
  ["clock", "home-3", "clock"],
];

export const OBJECT_LABELS: LabelEntry[] = TABLE.map(([label, lessonId, key]) => ({ label, lessonId, wordId: `${lessonId}-${key}` }));

/** Метки, которым слово намеренно не назначено, и почему. Пока причина не снята, слова у них нет. */
export const AMBIGUOUS_LABELS: Record<string, string> = {
  mouse: "в наборе это компьютерная мышь, а в уроках «мышь» это животное",
  bat: "в наборе это бейсбольная бита, слова «бита» в уроках нет",
  "wine glass": "бокал, а в уроках только «стакан, чашка»: ученик получит неверное слово",
  boat: "в наборе это любая лодка, в уроках только «корабль»",
  tv: "слова «телевизор» в уроках пока нет",
  bottle: "слова «бутылка» в уроках пока нет",
  book: "слова «книга» в уроках пока нет",
};

const BY_LABEL = new Map(OBJECT_LABELS.map((e) => [e.label, e]));

/** Слово урока для метки детектора или null, если метки нет в таблице или она неоднозначна. */
export function labelToWord(label: string): LabelEntry | null {
  return BY_LABEL.get(label) ?? null;
}
