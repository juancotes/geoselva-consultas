#!/usr/bin/env python3
"""Genera archivos de referencia por cuadrícula 1° (WGS84) para GeoSelva.
Separa por tipo y generaliza según la escala de publicación; no sustituye los insumos fuente.
"""
from pathlib import Path
import glob,json,math,collections
import shapefile
from shapely.geometry import LineString
from pyproj import CRS,Transformer
B=Path(__file__).resolve().parents[1]; DAT=B/'data'; OUT=DAT/'context';OUT.mkdir(exist_ok=True)
import os
ROOT=Path(os.environ.get('GEOSELVA_GIS_EXTRACT',str(B/'fuentes')))
def dump(p,a):
 p.parent.mkdir(exist_ok=True,parents=True)
 p.write_text(json.dumps(a,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
def reader(group):
 shp=next((ROOT/group).glob('*.shp')); wkt=next((ROOT/group).glob('*.prj')).read_text()
 return shapefile.Reader(str(shp)),Transformer.from_crs(CRS.from_wkt(wkt),4326,always_xy=True)
def simplify_part(part,tol,trans):
 if len(part)<2:return None
 # simplify in projected native meter coordinates
 if len(part)>4:
  try:part=list(LineString(part).simplify(tol,preserve_topology=False).coords)
  except Exception:pass
 xx,yy=trans.transform([p[0] for p in part],[p[1] for p in part]);pts=[]
 for x,y in zip(xx,yy):
  if not (math.isfinite(x) and math.isfinite(y)):continue
  p=[round(x,4),round(y,4)]
  if not pts or p!=pts[-1]:pts.append(p)
 return pts if len(pts)>1 else None
def prepare(group):
 r,trans=reader(group); fields=[f[0] for f in r.fields][1:]; chunks=collections.defaultdict(list); nr=0; npts=0
 for i,sr in enumerate(r.iterShapeRecords()):
  rec=sr.record; shape=sr.shape
  length=float(rec[fields.index('SHAPE_Leng')] or 0)
  if group=='roads':
   code=int(rec[fields.index('TIPO_VIA')]); band='roads_main' if code<=3 else 'roads_mid' if code<=5 else 'roads_local';tol=48 if code<=3 else 68 if code<=5 else 95
  elif group=='streams':
   name=str(rec[fields.index('NOMBRE_GEO')] or '').strip();band='streams_named' if name and name!='<Null>' else 'streams_local'
   if length<(250 if band=='streams_local' else 100):continue
   tol=90 if band=='streams_named' else 120
  else:band='rivers_main';tol=180
  coords=shape.points; breaks=list(shape.parts)+[len(coords)]; parts=[]
  for lo,hi in zip(breaks,breaks[1:]):
   if hi-lo<2:continue
   pp=simplify_part(coords[lo:hi],tol,trans)
   if pp and (band!='rivers_main' or len(pp)>=3):
    if band=='rivers_main' and pp[0]!=pp[-1]:pp.append(pp[0]);parts.append(pp)
    else:parts.append(pp)
  if not parts:continue
  name=str(rec[fields.index('NOMBRE_GEO')] or '').strip() if 'NOMBRE_GEO' in fields else ''
  if name=='<Null>':name=''
  feature=[i,parts,name[:70]];npts+=sum(len(pt) for pt in parts);nr+=1
  if band=='rivers_main':chunks[(band,'all')].append(feature)
  else:
   x0=min(p[0] for pts in parts for p in pts);y0=min(p[1] for pts in parts for p in pts)
   x1=max(p[0] for pts in parts for p in pts);y1=max(p[1] for pts in parts for p in pts)
   if x1<-82 or x0>-66 or y1<-5 or y0>14:continue
   for x in range(max(-82,math.floor(x0)),min(-66,math.floor(x1))+1):
    for y in range(max(-5,math.floor(y0)),min(14,math.floor(y1))+1):
     chunks[(band,f'{x}_{y}')].append(feature)
  if i and i%75000==0:print(group,'processed',i,flush=True)
 for (band,key),rows in chunks.items():
  dump(OUT/(band+'.json' if key=='all' else f'{band}/{key}.json'),rows)
 manifest=collections.defaultdict(list)
 for band,key in chunks:
  if key!='all':manifest[band].append(key)
 dump(OUT/(group+'_manifest.json'),manifest)
 print('DONE',group,'records',nr,'vertices',npts,'files',len(chunks),flush=True)
if __name__=='__main__':
 import sys
 for gr in sys.argv[1:] or ['roads','streams','mainrivers']:prepare(gr)
