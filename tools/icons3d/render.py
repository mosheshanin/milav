import asyncio, base64, os, io
import numpy as np
from PIL import Image
from playwright.async_api import async_playwright
def dec(d): return Image.open(io.BytesIO(base64.b64decode(d.split(",")[1]))).convert("RGBA")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
        pg = await b.new_page(viewport={"width":512,"height":512})
        pg.on("pageerror", lambda e: print("ERR:", e))
        await pg.goto("file:///tmp/icons3d/page.html")
        names = await pg.evaluate("names"); themes = await pg.evaluate("themes")
        for t in themes:
            os.makedirs(f"set/{t}", exist_ok=True)
            for n in names:
                if t == "frost":
                    w = np.asarray(dec(await pg.evaluate(f"render('{t}','{n}',0xffffff)")).convert("RGB")).astype(float)
                    k = np.asarray(dec(await pg.evaluate(f"render('{t}','{n}',0x000000)")).convert("RGB")).astype(float)
                    a = np.clip(1 - (w - k).mean(axis=2) / 255.0, 0, 1)
                    col = np.where(a[..., None] > 0.01, k / np.maximum(a[..., None], 0.01), 0)
                    out = np.dstack([np.clip(col, 0, 255), a * 255]).astype(np.uint8)
                    Image.fromarray(out, "RGBA").save(f"set/{t}/{n}.png")
                else:
                    dec(await pg.evaluate(f"render('{t}','{n}',null)")).save(f"set/{t}/{n}.png")
            print("ok", t)
        await b.close()
asyncio.run(main())
