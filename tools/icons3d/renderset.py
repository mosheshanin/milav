import asyncio, base64, os, io, sys
import numpy as np
from PIL import Image
from playwright.async_api import async_playwright
def dec(d): return Image.open(io.BytesIO(base64.b64decode(d.split(",")[1]))).convert("RGBA")
# usage: renderset.py theme1,theme2 [name1,name2|all]
async def main():
    themes=sys.argv[1].split(","); only=sys.argv[2].split(",") if len(sys.argv)>2 and sys.argv[2]!="all" else None
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
        pg = await b.new_page(viewport={"width":512,"height":512})
        pg.on("pageerror", lambda e: print("ERR:", e))
        pg.on("console", lambda m: print("LOG:", m.text) if m.type=="error" else None)
        await pg.goto("file:///tmp/icons3d/page.html")
        names = only or await pg.evaluate("homeNames")
        for t in themes:
            os.makedirs(f"set/{t}", exist_ok=True)
            for n in names:
                try:
                    if t == "frost":
                        w = np.asarray(dec(await pg.evaluate(f"render('{t}','{n}',0xffffff)")).convert("RGB")).astype(float)
                        k = np.asarray(dec(await pg.evaluate(f"render('{t}','{n}',0x000000)")).convert("RGB")).astype(float)
                        a = np.clip(1 - (w - k).mean(axis=2) / 255.0, 0, 1)
                        col = np.where(a[..., None] > 0.01, k / np.maximum(a[..., None], 0.01), 0)
                        Image.fromarray(np.dstack([np.clip(col, 0, 255), a * 255]).astype(np.uint8), "RGBA").save(f"set/{t}/{n}.png")
                    else:
                        dec(await pg.evaluate(f"render('{t}','{n}',null)")).save(f"set/{t}/{n}.png")
                except Exception as e: print("FAIL",t,n,str(e)[:120])
            print("ok", t, len(names))
        await b.close()
asyncio.run(main())
