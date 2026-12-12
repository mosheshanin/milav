import sys
from PIL import Image, ImageDraw
theme=sys.argv[1]; names=sys.argv[2].split(","); out=sys.argv[3]; cols=int(sys.argv[4]) if len(sys.argv)>4 else 6
bg=(240,244,250,255) if theme!="frost" else (225,236,248,255)
S=int(sys.argv[5]) if len(sys.argv)>5 else 200; rows=(len(names)+cols-1)//cols
W=Image.new("RGBA",(cols*S,rows*(S+16)),bg); d=ImageDraw.Draw(W)
for i,n in enumerate(names):
    try: im=Image.open(f"/tmp/icons3d/set/{theme}/{n}.png").resize((S,S),Image.LANCZOS); W.alpha_composite(im,((i%cols)*S,(i//cols)*(S+16)))
    except Exception as e: pass
    d.text(((i%cols)*S+6,(i//cols)*(S+16)+S),n,fill=(80,80,80,255))
W.save(out)
