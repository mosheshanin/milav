# Датасет HHD (parquet из ветки data-hhd) -> hhd-bitmaps.json: чёрно-белые картинки букв для tools/own-templates.ts hhd.
# Запуск: python3 tools/hhd/convert.py <папка ветки data-hhd> <выходной файл>
# Нужны pyarrow, pillow, numpy. Подробности: docs/DEPLOY.md, «Шаблоны букв», «Датасет HHD».
import base64, io, json, sys
from collections import deque
import numpy as np
import pyarrow.parquet as pq
from PIL import Image

# Порядок классов из карточки датасета; класс 0 (апостроф) не буква, пропускаем.
NAMES = [None, "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט", "י", "ך", "כ", "ל", "ם", "מ", "ן", "נ", "ס", "ע", "ף", "פ", "ץ", "צ", "ק", "ר", "ש", "ת"]
# Длинная сторона картинки перед утончением (шрифтовые шаблоны рисуются с буквой высотой 100 px).
SIDE = 100


def otsu(gray: np.ndarray) -> int:
    hist = np.bincount(gray.ravel(), minlength=256).astype(float)
    total = gray.size
    sum_all = np.dot(np.arange(256), hist)
    w_b = sum_b = 0.0
    best, threshold = -1.0, 128
    for t in range(256):
        w_b += hist[t]
        if w_b == 0:
            continue
        w_f = total - w_b
        if w_f == 0:
            break
        sum_b += t * hist[t]
        m_b, m_f = sum_b / w_b, (sum_all - sum_b) / w_f
        between = w_b * w_f * (m_b - m_f) ** 2
        if between > best:
            best, threshold = between, t
    return threshold


def keep_big_parts(ink: np.ndarray, share: float = 0.04) -> np.ndarray:
    """Убирает соринки скана: связные куски меньше `share` всех чернил."""
    h, w = ink.shape
    label = np.zeros((h, w), dtype=np.int32)
    sizes = [0]
    for y in range(h):
        for x in range(w):
            if ink[y, x] and not label[y, x]:
                n = len(sizes)
                label[y, x] = n
                q, size = deque([(y, x)]), 0
                while q:
                    cy, cx = q.popleft()
                    size += 1
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            ny, nx = cy + dy, cx + dx
                            if 0 <= ny < h and 0 <= nx < w and ink[ny, nx] and not label[ny, nx]:
                                label[ny, nx] = n
                                q.append((ny, nx))
                sizes.append(size)
    total = sum(sizes)
    keep = np.array([s >= share * total for s in sizes])
    keep[0] = False
    return keep[label]


def crop(ink: np.ndarray) -> np.ndarray:
    ys, xs = np.nonzero(ink)
    return ink[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]


def convert(png: bytes):
    gray = np.asarray(Image.open(io.BytesIO(png)).convert("L"))
    ink = gray < otsu(gray)
    if ink.sum() < 10:
        return None
    ink = crop(keep_big_parts(ink))
    ink_h, ink_w = ink.shape
    scale = SIDE / max(ink_h, ink_w)
    w, h = max(1, round(ink_w * scale)), max(1, round(ink_h * scale))
    small = Image.fromarray((ink * 255).astype(np.uint8)).resize((w, h), Image.BILINEAR)
    bits = np.pad(np.asarray(small) >= 128, 2)  # рамка в 2 пикселя нужна утончению
    return {
        "inkHeight": int(ink_h),
        "inkWidth": int(ink_w),
        "width": int(bits.shape[1]),
        "height": int(bits.shape[0]),
        "bits": base64.b64encode(np.packbits(bits.ravel()).tobytes()).decode(),
    }


def main(root: str, out: str) -> None:
    items, skipped = [], 0
    for split in ("train", "test"):
        table = pq.read_table(f"{root}/parquet/default/{split}/0000.parquet")
        for i, (image, label) in enumerate(zip(table.column("image").to_pylist(), table.column("label").to_pylist())):
            letter = NAMES[label]
            item = convert(image["bytes"]) if letter else None
            if not item:
                skipped += 1
                continue
            items.append({"split": split, "letter": letter, "id": f"{split}/{image['path'] or i}", **item})
    with open(out, "w", encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Картинок: {len(items)}, пропущено {skipped} (апостроф и пустые). Файл: {out}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
