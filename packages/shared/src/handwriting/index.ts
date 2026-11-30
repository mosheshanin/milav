// Распознавание рукописных букв. Чистый TypeScript без браузерных API: работает и в приложении, и в Worker.
// Шаблоны (шрифты, записанные владельцем и из датасета HHD) подгружаются лениво через loadTemplates(); сервер берёт те же файлы
// статически из staticTemplates.ts (точка входа «@milav/shared/static-templates»).
export * from "./canvas";
export * from "./hhd";
export * from "./ownCalibration";
export * from "./recognizer";
export * from "./skeleton";
export * from "./types";
export { buildTemplates, loadBaseTemplates, loadTemplates, type RawTemplate } from "./templates";
