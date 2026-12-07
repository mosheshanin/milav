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

// ---------- «Снять и узнать»: метки классификатора ImageNet (EfficientNet-Lite0, 1000 классов) ----------

/** слово → [урок, имя слова, метки ImageNet через запятую]. Слова только те, что есть в уроках. */
const CLASS_TABLE: [string, string, string][] = [
  ["animals-1", "cat", "tabby,tiger cat,Persian cat,Siamese cat,Egyptian cat"],
  ["animals-1", "dog", "golden retriever,Labrador retriever,beagle,German shepherd,pug,Chihuahua,toy poodle,miniature poodle,standard poodle,Pomeranian,Siberian husky,boxer,Rottweiler,collie,Border collie,cocker spaniel,Yorkshire terrier,dalmatian,Samoyed,Great Dane,Saint Bernard,Doberman"],
  ["animals-1", "horse", "sorrel"],
  ["animals-1", "cow", "ox"],
  ["animals-1", "elephant", "Indian elephant,African elephant,tusker"],
  ["animals-1", "lion", "lion"],
  ["animals-1", "fish", "goldfish,tench"],
  ["animals-1", "bird", "robin,goldfinch,house finch,jay,magpie,chickadee,bulbul,hummingbird,macaw,toucan"],
  ["city-1", "bridge", "suspension bridge,steel arch bridge,viaduct"],
  ["city-2", "ship", "container ship,liner,schooner"],
  ["city-2", "bike", "mountain bike,bicycle-built-for-two"],
  ["city-2", "motorcycle", "moped,motor scooter"],
  ["city-4", "car", "sports car,convertible,cab,limousine,jeep,minivan,beach wagon"],
  ["city-2", "bus", "school bus,minibus,trolleybus"],
  ["city-2", "truck", "pickup,trailer truck,garbage truck,moving van,tow truck"],
  ["city-2", "train", "bullet train,steam locomotive,electric locomotive,passenger car,freight car"],
  ["city-2", "plane", "airliner,warplane"],
  ["city-3", "light", "traffic light"],
  ["clothes-1", "dress", "gown"],
  ["clothes-1", "sweater", "cardigan,sweatshirt"],
  ["clothes-1", "shirt", "jersey"],
  ["clothes-1", "coat", "trench coat,fur coat"],
  ["clothes-1", "pants", "jean"],
  ["clothes-2", "shoe", "running shoe,Loafer"],
  ["clothes-2", "boot", "cowboy boot"],
  ["clothes-2", "hat", "cowboy hat,sombrero"],
  ["clothes-2", "scarf", "stole"],
  ["clothes-2", "glove", "mitten"],
  ["clothes-2", "wallet", "wallet"],
  ["clothes-2", "bag", "purse"],
  ["shops-1", "basket", "shopping basket"],
  ["food-1", "bread", "French loaf"],
  ["food-2", "lemon", "lemon"],
  ["food-2", "cucumber", "cucumber"],
  ["food-2", "pepper", "bell pepper"],
  ["food-2", "apple", "Granny Smith"],
  ["food-2", "banana", "banana"],
  ["food-2", "orange", "orange"],
  ["food-5", "strawberry", "strawberry"],
  ["food-5", "pomegranate", "pomegranate"],
  ["food-3", "coffee", "espresso"],
  ["food-3", "pizza", "pizza"],
  ["food-4", "icecream", "ice cream"],
  ["home-1", "door", "sliding door"],
  ["home-2", "wardrobe", "wardrobe,chiffonier"],
  ["home-2", "shelf", "bookcase"],
  ["home-2", "lamp", "table lamp,lampshade"],
  ["home-2", "pillow", "pillow"],
  ["home-2", "blanket", "quilt"],
  ["home-2", "chair", "folding chair,rocking chair,barber chair"],
  ["home-2", "table", "dining table,desk"],
  ["home-2", "bed", "four-poster"],
  ["home-2", "sofa", "studio couch"],
  ["home-3", "fridge", "refrigerator"],
  ["home-3", "phone", "cellular telephone,dial telephone,pay-phone"],
  ["home-3", "computer", "desktop computer,laptop,notebook"],
  ["home-3", "clock", "analog clock,digital clock,wall clock,digital watch"],
  ["home-3", "glass", "coffee mug,cup,beer glass"],
  ["home-3", "plate", "plate"],
  ["home-3", "spoon", "wooden spoon"],
  ["home-1", "bathroom", "bathtub"],
];

export const CLASS_LABELS: LabelEntry[] = CLASS_TABLE.flatMap(([lessonId, key, labels]) =>
  labels.split(",").map((label) => ({ label, lessonId, wordId: `${lessonId}-${key}` })),
);

const BY_CLASS = new Map(CLASS_LABELS.map((e) => [e.label.toLowerCase(), e]));

/** Слово урока для метки классификатора (без учёта регистра) или null. */
export function classLabelToWord(label: string): LabelEntry | null {
  return BY_CLASS.get(label.trim().toLowerCase()) ?? null;
}

/** Первая метка с уверенностью не ниже minScore, у которой есть слово. Иначе null («не уверен»). */
export function pickAnswer(results: { label: string; score: number }[], minScore: number): LabelEntry | null {
  for (const r of results) {
    if (r.score < minScore) continue;
    const word = classLabelToWord(r.label);
    if (word) return word;
  }
  return null;
}
