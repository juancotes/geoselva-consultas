#!/usr/bin/env python3
"""Teselas de clases a 30 m en EPSG:3857, solo para exportar. Uso: python tools/preparar_mapbiomas_export.py raster.tif"""
import sys,json,re,math
from pathlib import Path
import rasterio
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.transform import Affine
from rasterio.warp import transform_bounds
from rasterio.windows import Window
from PIL import Image
import numpy as np
root=Path(__file__).resolve().parents[1]; out=root/'data/mb_export';out.mkdir(exist_ok=True)
classes=json.loads(re.search(r'const MB_CLASSES=(\[.*?\]);',(root/'app.js').read_text()).group(1)); palette=[247,247,240]*256
for c in classes:palette[c['id']*3:c['id']*3+3]=bytes.fromhex(c['color'][1:])
size=1024; res=30; span=size*res; origin=20037508.342789244
keys=[]; unknown=set();known={c['id'] for c in classes}
with rasterio.open(sys.argv[1]) as src:
 b=transform_bounds(src.crs,'EPSG:3857',*src.bounds); x0=math.floor((b[0]+origin)/span);x1=math.ceil((b[2]+origin)/span);y0=math.floor((origin-b[3])/span);y1=math.ceil((origin-b[1])/span)
 with WarpedVRT(src,crs='EPSG:3857',transform=Affine(res,0,-origin+x0*span,0,-res,origin-y0*span),width=(x1-x0)*size,height=(y1-y0)*size,resampling=Resampling.nearest,nodata=0,warp_mem_limit=128) as vrt:
  for y in range(y0,y1):
   for x in range(x0,x1):
    a=vrt.read(1,window=Window((x-x0)*size,(y-y0)*size,size,size))
    if not a.any():continue
    vals=np.unique(a);unknown.update(int(v) for v in vals if v and v not in known)
    p=out/str(x);p.mkdir(exist_ok=True);im=Image.fromarray(a,'P');im.putpalette(palette);im.save(p/f'{y}.png',compress_level=3,transparency=0);keys.append(f'{x}/{y}')
   print(y,len(keys),flush=True)
(out/'manifest.json').write_text(json.dumps(dict(resolution=res,size=size,origin=origin,tiles=keys,unknown=sorted(unknown))))
print('DONE',len(keys),unknown,flush=True)
