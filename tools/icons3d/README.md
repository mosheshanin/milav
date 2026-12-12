# Исходники объёмных значков

Модели (three.js) для значков статусов, шестерёнки, наград и главной. Картинки в приложении (`apps/web/public/icons3d/<схема>/<имя>.webp`) получены отсюда; сам three.js в приложение не попадает.

Как перерисовать (нужен Chromium Playwright и Python):

1. Рабочая папка вне репозитория, например `/tmp/icons3d`: положить туда `models.js` как `icons.js`, `home.js`, `page.html`, `render.py`, `renderset.py`, `sheet.py`; `npm i three`.
2. Собрать: `esbuild icons.js --bundle --outfile=bundle.js --format=iife`.
3. `python3 renderset.py <схемы через запятую> [имена|all]` кладёт `set/<схема>/<имя>.png` (512 px, прозрачный фон); `sheet.py` собирает лист для просмотра.
4. PNG обрезать по содержимому, сделать квадратным, уменьшить до 160 px и сохранить в webp (качество 86) в `apps/web/public/icons3d/<схема>/`.
5. Имена и сопоставления с эмодзи главной и бейджами: `apps/web/src/lib/icons3d.ts`.

Наборы: `classic` (Обычная), `chrome` (Хром и Хром 3D), `frost` (Иней), `stickers` (Стикеры, цвета логотипа с чёрной обводкой), `zefir` (Зефир). Подробно `docs/IMAGES.md`, «Объёмные значки».
