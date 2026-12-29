// Эмодзи тем и уроков на главной. Это оформление, а не контент урока, поэтому оно живёт здесь, а не в JSON уроков.
// Новому уроку или теме нужно добавить эмодзи сюда: это проверяет тест `homeEmoji.test.ts`.
// Если эмодзи нет, урок получает эмодзи своей темы, тема получает книгу.
// Показываются они картинками Fluent Emoji 3D (`lib/emojiIcon.ts`): после нового эмодзи здесь запустить
// `npm run emoji:icons`, иначе тест `emojiIcon.test.ts` покажет, какой картинки нет.

import type { AnyLesson, Section } from "@milav/shared";

export const DEFAULT_EMOJI = "📘";

/** Карточка новичка «С чего начнём?» (вопрос 149). */
export const WELCOME_EMOJI = "👋";

/** Общая викторина по всем буквам в «Алфавите». */
export const ALPHABET_ALL_EMOJI = "🎯";

/** Главные разделы слов на главной (21.10). Алфавит берёт эмодзи своей темы. */
export const SECTION_EMOJI: Record<Section, string> = {
  basics: "🧱",
  numbers: "🕰️",
  nouns: "📦",
  verbs: "🏃",
  adjectives: "🌈",
};

/** По `topicId`. */
export const TOPIC_EMOJI: Record<string, string> = {
  alphabet: "🔤",
  pronouns: "🙋",
  numbers: "🔢",
  connectors: "🔗",
  adverbs: "⏰",
  yesno: "👍",
  phrases: "🤝",
  time: "⏳",
  animals: "🐾",
  food: "🍽️",
  family: "👨‍👩‍👧",
  home: "🏠",
  city: "🏙️",
  shops: "🛒",
  clothes: "👕",
  abstract: "💭",
  colors: "🎨",
  body: "🧍",
  nature: "🌦️",
  mood: "🙂",
  gov: "🏛️",
  qualities: "⚖️",
  study: "🎓",
  work: "💼",
  paal: "✍️",
  piel: "💬",
  hifil: "🚀",
  nifal: "🔄",
  hitpael: "👔",
  weak: "🍃",
  taste: "🍯",
  morning: "☀️",
  around: "🧭",
  holidays: "🎁",
  money: "💰",
  kitchen: "🍽️",
  clinic: "🏥",
  motion: "🏃",
  tech: "📱",
  comms: "📱",
};

/** По id урока. */
export const LESSON_EMOJI: Record<string, string> = {
  "alphabet-1": "🌱",
  "alphabet-2": "👣",
  "alphabet-3": "✋",
  "alphabet-4": "👁️",
  "alphabet-5": "🏁",
  "alphabet-6": "👖",
  "pronouns-1": "👋",
  "numbers-1": "🔟",
  "pronouns-2": "❓",
  "pronouns-3": "👁️",
  "pronouns-4": "🎁",
  "numbers-2": "🧮",
  "numbers-3": "💯",
  "numbers-4": "🔢",
  "numbers-5": "🎲",
  "numbers-6": "📅",
  "numbers-7": "💰",
  "time-1": "🕐",
  "time-2": "🍂",
  "time-3": "🌷",
  "time-4": "🍉",
  "time-5": "💰",
  "connectors-1": "🔗",
  "connectors-2": "📍",
  "connectors-3": "🧱",
  "adverbs-1": "⏰",
  "adverbs-2": "🧭",
  "adverbs-3": "📊",
  "adverbs-4": "⏳",
  "yesno-1": "✅",
  "yesno-2": "🚦",
  "phrases-1": "☀️",
  "phrases-2": "🙏",
  "phrases-3": "🗣️",
  "animals-1": "🐶",
  "food-1": "🥖",
  "food-2": "🍎",
  "food-3": "☕",
  "food-4": "🍯",
  "food-5": "🍑",
  "family-1": "💞",
  "family-2": "🤝",
  "family-3": "👫",
  "family-4": "💍",
  "family-5": "👶",
  "home-1": "🚪",
  "home-2": "🛋️",
  "home-3": "🧺",
  "home-4": "🏢",
  "city-1": "🏪",
  "city-2": "🚌",
  "city-3": "🚦",
  "city-4": "🚗",
  "shops-1": "🏬",
  "shops-2": "🛍️",
  "clothes-1": "👗",
  "clothes-2": "👟",
  "clothes-3": "📏",
  "abstract-1": "🔑",
  "abstract-2": "🧩",
  "abstract-3": "🔭",
  "abstract-4": "📐",
  "colors-1": "🔴",
  "study-1": "📚",
  "work-1": "💼",
  "body-1": "👀",
  "body-2": "💪",
  "body-3": "💊",
  "body-4": "🤒",
  "body-5": "🚑",
  "nature-1": "⛅",
  "nature-2": "🌊",
  "mood-1": "😢",
  "mood-2": "🧠",
  "gov-1": "🛂",
  "gov-2": "🏥",
  "qualities-1": "🐘",
  "qualities-2": "💎",
  "qualities-3": "🐢",
  "qualities-4": "↔️",
  "qualities-5": "🥇",
  "paal-1": "✏️",
  "paal-2": "🙌",
  "paal-3": "🔟",
  "paal-4": "🗝️",
  "paal-5": "🔮",
  "paal-6": "❓",
  "piel-1": "🗣️",
  "piel-2": "💼",
  "piel-3": "✨",
  "piel-4": "🔭",
  "hifil-1": "▶️",
  "hifil-2": "📌",
  "hifil-3": "🧩",
  "nifal-1": "🚪",
  "nifal-2": "🎭",
  "nifal-3": "📦",
  "hitpael-1": "👕",
  "hitpael-2": "😍",
  "hitpael-3": "💌",
  "weak-1": "🧭",
  "weak-2": "🌅",
  "weak-3": "🏃",
  "weak-4": "🎁",
  "weak-5": "⏳",
  "weak-6": "👀",
  "taste-1": "🍉",
  "morning-1": "🌅",
  "home-5": "🍽️",
  "food-6": "🍉",
  "around-1": "📍",
  "holidays-1": "🎁",
  "money-1": "💰",
  "food-7": "🍽️",
  "shops-3": "💰",
  "kitchen-1": "🍯",
  "clinic-1": "🤒",
  "holidays-2": "✨",
  "food-8": "🛒",
  "home-6": "✨",
  "city-5": "📍",
  "motion-1": "🏃",
  "work-2": "🙋",
  "work-3": "🏢",
  "study-2": "🎓",
  "tech-1": "📱",
  "comms-1": "📱",
  "around-2": "🛍️",
  "shops-4": "🛒",
  "city-6": "🏛️",
  "holidays-3": "💍",
  "around-3": "☕",
  "around-4": "✅",
};

export function sectionEmoji(section: Section): string {
  return SECTION_EMOJI[section] ?? DEFAULT_EMOJI;
}

export function topicEmoji(topicId: string): string {
  return TOPIC_EMOJI[topicId] ?? DEFAULT_EMOJI;
}

export function lessonEmoji(lesson: Pick<AnyLesson, "id" | "topicId">): string {
  return LESSON_EMOJI[lesson.id] ?? topicEmoji(lesson.topicId);
}

/** Все эмодзи главной без повторов: по ним `npm run emoji:icons` кладёт картинки, тест проверяет файлы. */
export function homeEmojiList(): string[] {
  return [
    ...new Set([
      DEFAULT_EMOJI,
      WELCOME_EMOJI,
      ALPHABET_ALL_EMOJI,
      ...Object.values(SECTION_EMOJI),
      ...Object.values(TOPIC_EMOJI),
      ...Object.values(LESSON_EMOJI),
    ]),
  ];
}
