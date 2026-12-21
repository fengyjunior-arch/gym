import sys, os, re, json
from PIL import Image, ImageSequence, ImageFilter, ImageChops
src, outdir = sys.argv[1], sys.argv[2]
M=int(os.environ.get('M','320')); Q=int(os.environ.get('Q','50'))
rel = src.split('/ORGANIZADOS/',1)[1]
base = os.path.basename(src)[:-4]
g = 'f' if '(female)' in base.lower() else 'm'
slug = re.sub(r'_+converted$','',base); slug = re.sub(r'[^a-z0-9]+','-',slug.lower()).strip('-')
import hashlib
slug = slug[:70].strip('-') + '-' + hashlib.md5(rel.encode()).hexdigest()[:4]
out = os.path.join(outdir, slug + '.webp')
try:
  im = Image.open(src); W,H = im.size; box=None
  frames=[]; durs=[]
  for i,fr in enumerate(ImageSequence.Iterator(im)):
    rgb = fr.convert('RGB'); frames.append(rgb); durs.append(fr.info.get('duration',100) or 100)
    if i%3: continue
    L = rgb.convert('L').filter(ImageFilter.MaxFilter(5)).point(lambda v: 255 if v<230 else 0)
    b = L.getbbox()
    if b: box = b if not box else (min(box[0],b[0]),min(box[1],b[1]),max(box[2],b[2]),max(box[3],b[3]))
  if not box: box=(0,0,W,H)
  x0,y0,x1,y1 = box; w,h = x1-x0, y1-y0; pad = int(max(w,h)*0.05)
  x0,y0,x1,y1 = x0-pad,y0-pad,x1+pad,y1+pad; w,h = x1-x0,y1-y0
  if w < h*0.75: d=int(h*0.75)-w; x0-=d//2; x1+=d-d//2
  elif w > h*4/3: d=int(w*0.75)-h; y0-=d//2; y1+=d-d//2
  x0=max(0,x0); y0=max(0,y0); x1=min(W,x1); y1=min(H,y1); w,h=x1-x0,y1-y0
  s = M/max(w,h); tw,th = round(w*s), round(h*s)
  outf=[]
  for rgb in frames:
    f = rgb.crop((x0,y0,x1,y1)).resize((tw,th), Image.LANCZOS)
    mask = f.convert('L').point(lambda v: 255 if v>=236 else 0)
    f.paste((255,255,255), mask=mask); outf.append(f)
  outf[0].save(out, save_all=True, append_images=outf[1:], duration=durs, loop=0, quality=Q, method=4, minimize_size=True, allow_mixed=True)
  print(json.dumps({'rel':rel,'slug':slug,'g':g,'ok':True,'kb':os.path.getsize(out)//1024,'size':[tw,th],'n':len(frames)},ensure_ascii=False))
except Exception as e:
  print(json.dumps({'rel':rel,'slug':slug,'g':g,'ok':False,'err':str(e)},ensure_ascii=False))
