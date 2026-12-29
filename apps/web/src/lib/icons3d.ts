// Объёмные значки (свои модели под каждую цветовую схему, 12.12.2026): имена, эмодзи главной и значки бейджей.
// Файлы: `apps/web/public/icons3d/<набор>/<имя>.webp`; исходники моделей и рендер: `tools/icons3d/` (docs/IMAGES.md, «Объёмные значки»).
// Тест `apps/api/src/icons3d.test.ts` следит, чтобы у каждого эмодзи главной и каждого бейджа был значок и файл во всех наборах.
import type { BadgeIcon } from "@milav/shared";
import type { Palette } from "./theme";

export const ICON3D_NAMES = [
  "abacus", "alarm", "alef", "ambulance", "anchor", "apple", "arrows", "autumnleaf", "award", "baby", "bags", "baguette", "basket", "biceps", "bishop", "body", "bolt", "book", "box", "brain", "bricks", "briefcase", "bus", "calendar", "calendarcheck", "calendardays", "car", "cart", "castle", "chain", "chart", "check", "city", "clock", "cloudsun", "columns", "compass", "couple", "crown", "cry", "crystal", "cup", "dice", "dog", "door", "dress", "elephant", "eye", "eyes", "family", "flag", "footprints", "gear", "gem", "gift", "goal", "gradcap", "grid", "hand", "handshake", "heart", "hearteyes", "history", "honey", "hospital", "hourglass", "house", "key", "king", "knight", "languages", "layers", "leaf", "loveletter", "mall", "masks", "medal",
  "medalgold",
  "medalsilver",
  "medalbronze", "moneybag", "network", "num10", "num100", "num123", "office", "phone", "oldkey", "openbook", "palette", "pants", "passport", "paw", "pawn", "peach", "pencil", "person", "pill", "pin", "plate", "play", "pray", "pushpin", "puzzle", "queen", "question", "rainbow", "raincloud", "raisedhands", "redball", "refresh", "ring", "rocket", "rook", "ruler", "scales", "shield", "shirttie", "shuffle", "smile", "sneaker", "sofa", "sparkles", "speakhead", "speech", "sprout", "star", "store", "sun", "sunrise", "target", "telescope", "thermometer", "thought", "thumb", "trafficlight", "triangle", "trophy", "tshirt", "tulip", "turtle", "twohearts", "watermelon", "wave", "waves"
] as const;
export type Icon3DName = (typeof ICON3D_NAMES)[number];

/** Папка набора картинок для цветовой схемы: «Хром 3D» берёт картинки «Хрома». */
export function iconSet(palette: Palette): "classic" | "chrome" | "frost" | "stickers" | "zefir" {
  return palette === "chrome3d" ? "chrome" : palette;
}

export function icon3dPath(set: string, name: Icon3DName): string {
  return `/icons3d/${set}/${name}.webp`;
}

const noVariation = (s: string) => s.replace(/\uFE0F/g, "");

const EMOJI_ICON: Record<string, Icon3DName> = {
  "🌊": "waves",
  "🥇": "medal",
  "📘": "book",
  "🎓": "gradcap",
  "📚": "openbook",
  "👋": "wave",
  "🎯": "target",
  "🧱": "bricks",
  "🕰️": "clock",
  "📦": "box",
  "🏃": "bolt",
  "🌈": "rainbow",
  "🔤": "alef",
  "🙋": "person",
  "🔢": "num123",
  "🔗": "chain",
  "⏰": "alarm",
  "👍": "thumb",
  "🤝": "handshake",
  "⏳": "hourglass",
  "🐾": "paw",
  "🍽️": "plate",
  "👨‍👩‍👧": "family",
  "🏠": "house",
  "🏙️": "city",
  "🛒": "cart",
  "👕": "tshirt",
  "💭": "thought",
  "🎨": "palette",
  "🧍": "body",
  "🌦️": "raincloud",
  "🙂": "smile",
  "🏛️": "columns",
  "⚖️": "scales",
  "✍️": "pencil",
  "💬": "speech",
  "🚀": "rocket",
  "🔄": "refresh",
  "👔": "shirttie",
  "🍃": "leaf",
  "🌱": "sprout",
  "👣": "footprints",
  "✋": "hand",
  "👁️": "eye",
  "🏁": "flag",
  "👖": "pants",
  "🔟": "num10",
  "❓": "question",
  "🧮": "abacus",
  "💯": "num100",
  "🎲": "dice",
  "📅": "calendar",
  "🕐": "clock",
  "🍂": "autumnleaf",
  "🌷": "tulip",
  "🍉": "watermelon",
  "💰": "moneybag",
  "📍": "pin",
  "🧭": "compass",
  "📊": "chart",
  "✅": "check",
  "🚦": "trafficlight",
  "☀️": "sun",
  "🙏": "pray",
  "🗣️": "speakhead",
  "🐶": "dog",
  "🥖": "baguette",
  "🍎": "apple",
  "☕": "cup",
  "🍯": "honey",
  "🍑": "peach",
  "💞": "twohearts",
  "👫": "couple",
  "💍": "ring",
  "👶": "baby",
  "🚪": "door",
  "🛋️": "sofa",
  "🧺": "basket",
  "🏢": "office",
  "🏪": "store",
  "🚌": "bus",
  "🚗": "car",
  "🏬": "mall",
  "🛍️": "bags",
  "👗": "dress",
  "👟": "sneaker",
  "📏": "ruler",
  "🔑": "key",
  "🧩": "puzzle",
  "🔭": "telescope",
  "📐": "triangle",
  "🔴": "redball",
  "👀": "eyes",
  "💪": "biceps",
  "💊": "pill",
  "🤒": "thermometer",
  "🚑": "ambulance",
  "⛅": "cloudsun",
  "😢": "cry",
  "🧠": "brain",
  "🛂": "passport",
  "🏥": "hospital",
  "🐘": "elephant",
  "💎": "gem",
  "🐢": "turtle",
  "↔️": "arrows",
  "✏️": "pencil",
  "🙌": "raisedhands",
  "🗝️": "oldkey",
  "🔮": "crystal",
  "💼": "briefcase",
  "📱": "phone",
  "✨": "sparkles",
  "🏦": "columns",
  "📝": "pencil",
  "😎": "smile",
  "💻": "network",
  "🤔": "thought",
  "📁": "briefcase",
  "🔎": "telescope",
  "📖": "openbook",
  "📺": "bolt",
  "▶️": "play",
  "📌": "pushpin",
  "🎭": "masks",
  "😍": "hearteyes",
  "💌": "loveletter",
  "🌅": "sunrise",
  "🎁": "gift"
};
const EMOJI_ICON_PLAIN = new Map(Object.entries(EMOJI_ICON).map(([emoji, name]) => [noVariation(emoji), name]));

/** Значок для эмодзи главной или `undefined`: тогда остаётся картинка Fluent Emoji (`lib/emojiIcon.ts`). */
export function iconForEmoji(emoji: string): Icon3DName | undefined {
  return EMOJI_ICON_PLAIN.get(noVariation(emoji));
}

/** Значки бейджей: имя из каталога (`BADGE_ICONS` в shared, раньше значки lucide) → модель. */
export const BADGE_ICON_MODEL: Record<BadgeIcon, Icon3DName> = {
  Footprints: "footprints",
  Sprout: "sprout",
  Flag: "flag",
  BookOpen: "openbook",
  Layers: "layers",
  Target: "target",
  Compass: "compass",
  Castle: "castle",
  Crown: "crown",
  Medal: "medal",
  Trophy: "trophy",
  Languages: "languages",
  Award: "award",
  Shield: "shield",
  Gem: "gem",
  Sparkles: "sparkles",
  CalendarDays: "calendardays",
  CalendarCheck: "calendarcheck",
  Calendar: "calendar",
  Waves: "waves",
  Goal: "goal",
  Shuffle: "shuffle",
  Network: "network",
  LayoutGrid: "grid",
  Handshake: "handshake",
  RefreshCw: "refresh",
  History: "history",
  Brain: "brain",
  Anchor: "anchor",
  GraduationCap: "gradcap",
  MedalGold: "medalgold",
  MedalSilver: "medalsilver",
  MedalBronze: "medalbronze",
};

/** Фигуры статусов совпадают с ключами `StatusInfo.key`. */
export function statusIcon(key: string): Icon3DName {
  return (ICON3D_NAMES as readonly string[]).includes(key) ? (key as Icon3DName) : "pawn";
}
