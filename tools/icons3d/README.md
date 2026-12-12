# Исходники объёмных значков

Модели (three.js) для значков статусов, шестерёнки, наград и главной. Картинки в приложении (`apps/web/public/icons3d/<схема>/<имя>.webp`) получены отсюда; сам three.js в приложение не попадает.

Как перерисовать (нужен Chromium Playwright и Python):

1. Рабочая папка вне репозитория, например `/tmp/icons3d`: положить туда `models.js` как `icons.js`, `page.html`, `render.py`; `npm i three`.
2. Собрать: `esbuild icons.js --bundle --outfile=bundle.js --format=iife`.
3. `python3 render.py` кладёт `set/<схема>/<имя>.png` (512 px, прозрачный фон).
4. PNG обрезать по содержимому, уменьшить до 192 px и сохранить в webp (качество 88) в `apps/web/public/icons3d/<схема>/`.
5. `npm run icons3d:css` пересобирает `apps/web/src/icons3d.generated.css`.

Наборы: `classic` (Обычная), `chrome` (Хром и Хром 3D), `frost` (Иней), `stickers` (Стикеры, цвета логотипа с чёрной обводкой), `zefir` (Зефир). Подробно `docs/IMAGES.md`, «Объёмные значки».
