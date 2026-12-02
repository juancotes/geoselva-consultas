'use strict';
/* GeoSelva · consultas rápidas · prototipo v0.9. Fondo MapBiomas incluido en la exportación.
 */
const $=id=>document.getElementById(id), R=6378137, WORLD=2*Math.PI*R, TILE=256;
const LAYERS=[
 {id:'ley2',group:'Naturaleza',name:'Reservas forestales de Ley 2.ª',short:'Ley 2.ª',color:'#96b36d',edge:'#4c6835',alpha:.14,desc:'Zonificación de reservas forestales nacionales. Las zonas A, B y C no equivalen a categorías RUNAP. Las áreas con decisión previa están separadas.',url:'https://www.minambiente.gov.co/direccion-de-bosques-biodiversidad-y-servicios-ecosistemicos/ordenacion-y-manejo-de-bosques-2/'},
 {id:'runap',group:'Naturaleza',name:'Áreas protegidas (RUNAP)',short:'Áreas protegidas',color:'#48a889',edge:'#196b56',alpha:.18,desc:'Figuras registradas en el RUNAP, con distintas categorías y autoridades. Su fecha de actualización debe comprobarse.',url:'https://www.parquesnacionales.gov.co/sistema-nacional-de-areas-protegidas/'},
 {id:'resguardos',group:'Territorios colectivos',name:'Resguardos indígenas formalizados',short:'Resguardos',color:'#aa8cce',edge:'#624a94',alpha:.23,desc:'Resguardos formalizados incluidos en estos datos. No equivale a todos los territorios indígenas ni representa por completo la ocupación ancestral.',url:'https://www.ant.gov.co/'},
 {id:'campesinas',group:'Territorios colectivos',name:'Zonas de reserva campesina',short:'Reservas campesinas',color:'#ebbb64',edge:'#956118',alpha:.24,desc:'Zonas de reserva campesina constituidas en el archivo aportado; no representa todas las formas de organización campesina.',url:'https://www.ant.gov.co/'},
 {id:'consejos',group:'Territorios colectivos',name:'Territorios colectivos de comunidades negras',short:'Consejos comunitarios',color:'#d895b7',edge:'#923e72',alpha:.23,desc:'Territorios colectivos titulados. La ausencia de un polígono no significa ausencia de comunidades negras o de derechos territoriales.',url:'https://www.ant.gov.co/'},
 {id:'petroleo',group:'Actividades extractivas',name:'Áreas petroleras asignadas',short:'Petróleo',color:'#dc7953',edge:'#964322',alpha:.24,desc:'Áreas clasificadas ASIGNADA por la ANH en el archivo de junio de 2025. Tener un área asignada no significa que haya pozos en producción.',url:'https://anh.gov.co/es/hidrocarburos/mapa-de-tierras/'},
 {id:'mineria',group:'Actividades extractivas',name:'Títulos mineros activos y suspendidos',short:'Minería',color:'#7295ca',edge:'#315888',alpha:.27,desc:'Títulos con estados Activo o Suspendido en el archivo suministrado. Se han retirado terminados y archivados; el estado jurídico debe confirmarse en ANM.',url:'https://anm.gov.co/liberacion-de-areas'}
];
const byId=Object.fromEntries(LAYERS.map(l=>[l.id,l]));
const SUB={
 ley2:[['Zona A','#6d9556'],['Zona B','#9fbd74'],['Zona C','#c8d6a1'],['Decisión previa','#81977a']],
 runap:[['Parques y santuarios nacionales','#247c63'],['Parques naturales regionales','#3a9b7b'],['Reservas forestales protectoras','#74b39b'],['Reservas naturales de la sociedad civil','#a4cfad'],['Distritos de manejo integrado','#328b8e'],['Otras categorías','#76bdaa']],
 petroleo:[['Producción','#b94e37'],['Exploración','#dd815a'],['Evaluación','#f1ae81'],['Otras áreas asignadas','#aa6d51']],
 mineria:[['Activo','#5c8abe'],['Suspendido','#a7b9d7']]
};
function infoVal(f,k){return (f.props.info||[]).find(x=>x[0]===k)?.[1]??''}
function typeOf(f){if(f.layer==='ley2'){const x=String(infoVal(f,'Zona'));return x==='Tipo A'?'Zona A':x==='Tipo B'?'Zona B':x==='Tipo C'?'Zona C':'Decisión previa'}
 if(f.layer==='runap'){const x=String(infoVal(f,'Categoría'));if(x==='Parques Naturales Regionales')return 'Parques naturales regionales';if(x==='Reserva Natural de la Sociedad Civil')return 'Reservas naturales de la sociedad civil';if(x.includes('Forestales Protectoras'))return 'Reservas forestales protectoras';if(x.includes('Manejo Integrado'))return 'Distritos de manejo integrado';if(/Parque Nacional Natural|Santuario|Vía Parque|Área Natural Única|^Reserva Natural$/.test(x))return 'Parques y santuarios nacionales';return 'Otras categorías'}
 if(f.layer==='petroleo'){const x=String(infoVal(f,'Estado del área')).toUpperCase();if(x.includes('PRODUCCION'))return 'Producción';if(x.includes('EXPLORACION'))return 'Exploración';if(x.includes('EVALUACION'))return 'Evaluación';return 'Otras áreas asignadas'}
 if(f.layer==='mineria')return String(infoVal(f,'Estado'))==='Suspendido'?'Suspendido':'Activo';return ''}
const selectedLayers=new Set();const categoryOpen=new Set();const layerOpacity={};const categoryEnabled=Object.fromEntries(Object.entries(SUB).map(([id,a])=>[id,new Set(a.map(x=>x[0]))]));
let stage=1,furthestStage=1,place=null,territoryIndex=[],countryOutline=null,loadingIndex=false,appBusy=false,searchSerial=0,lastOSMRequest=0,showLabels=true,showTowns=true,showContext=true,showMarker=true,opacityValue=1,showLegend=true,showTitle=true;
let selectionCounts={},findingsCapped=false,chosenTerritory=null,layerData=new Map(),layerPending=new Map(),cursorHits=[],selectedFeature=null;
let adminRecords=[],departmentRecords=[],searchRecords=[],adminDataState='pending',centersState='pending',centersPromise=null,adminPolygons=new Map(),chosenAdminPolygon=null,discoverySerial=0;
// Los puntos para la búsqueda y los topónimos se incluyen en el paquete local; sin consulta al DANE.
const ADMIN_URL='https://raw.githubusercontent.com/ytolosa/mapas-colombia/main/output/geojson/';

const toast=(msg,error=false)=>{const el=$('toast');el.textContent=msg;el.hidden=false;el.classList.toggle('error',error);clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.hidden=true,4600)};
const tidy=(v)=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N} ]/gu,' ').replace(/\s+/g,' ').trim();
const fmt=n=>Number(n).toLocaleString('es-CO');
function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
function merc(lon,lat){lat=Math.max(-85.05112878,Math.min(85.05112878,lat));return{x:(lon+180)/360,y:(1-Math.log(Math.tan(lat*Math.PI/180)+1/Math.cos(lat*Math.PI/180))/Math.PI)/2}}
function lonlat(x,y){return{lon:x*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI}}
const WORLD_BOUNDS=[-82,-5, -65,14];
function geometryBBox(parts){let b=[Infinity,Infinity,-Infinity,-Infinity];for(const poly of parts)for(const ring of poly)for(const [x,y] of ring){if(x<b[0])b[0]=x;if(y<b[1])b[1]=y;if(x>b[2])b[2]=x;if(y>b[3])b[3]=y}return b}
function projectFeature(f,id,i){let geo=f.geometry,orig=(geo.type==='Polygon'?[geo.coordinates]:geo.coordinates);const parts=orig.map(poly=>poly.map(ring=>ring.map(c=>{const p=merc(c[0],c[1]);return[p.x,p.y]})));const bb=geometryBBox(parts);const point=f.properties.punto;const p=point?merc(point[0],point[1]):{x:(bb[0]+bb[2])/2,y:(bb[1]+bb[3])/2};return{layer:id,i,parts,bb,point:[p.x,p.y],props:f.properties,type:null}}
async function ensureLayer(id){if(layerData.has(id))return layerData.get(id);if(layerPending.has(id))return layerPending.get(id);
 const task=(async()=>{const res=await fetch(`data/${id}.geojson`,{cache:'default'});if(!res.ok)throw Error(`No pudimos cargar ${byId[id].short}.`);const raw=await res.json();const feats=raw.features.filter(f=>f.geometry&&['Polygon','MultiPolygon'].includes(f.geometry.type)).map((f,i)=>projectFeature(f,id,i));feats.forEach(f=>f.type=typeOf(f));const dat={features:feats,metadata:raw.metadata||{}};layerData.set(id,dat);return dat})().finally(()=>{layerPending.delete(id);redraw()});layerPending.set(id,task);return task}
async function ensureAllLayers(){await Promise.all(LAYERS.map(l=>ensureLayer(l.id)))}
function featureVisible(f){return selectedLayers.has(f.layer)&&(!SUB[f.layer]||categoryEnabled[f.layer].has(f.type))}
function styleOf(f){const l=byId[f.layer];const c=categoryOpen.has(f.layer)?(SUB[f.layer]?.find(x=>x[0]===f.type)?.[1]||l.color):l.color;return{fill:c,stroke:l.edge,alpha:Math.min(.86,l.alpha*1.32*opacityValue*(layerOpacity[f.layer]||1))}}
const canvas=$('mapa'),ctx=canvas.getContext('2d',{alpha:true}),baseCanvas=$('base-canvas'),baseCtx=baseCanvas.getContext('2d',{alpha:false});
let pickerView=null,editorView=null,initialView=null,stage2Layers=null,mbOpacity=1,exporting=false;
let viewW=900,viewH=550,center=merc(-73.5,4.2),zoom=5.1,raf=0,inPicker=false,pickerAdjust=false,marker=null,pickerPin=null,marking=false,renderTiles=[],tileReadyCount=0,baseMode='mapbiomas',baseStyle='muted',tileCache=new Map(),lastFrame=null;

const MB_CLASSES=[{"id":1,"name":"Formación boscosa","color":"#1f8d49"},{"id":3,"name":"Bosque","color":"#1f8d49"},{"id":5,"name":"Manglar","color":"#04381d"},{"id":6,"name":"Bosque inundable","color":"#026975"},{"id":9,"name":"Silvicultura","color":"#7a5900"},{"id":10,"name":"Formación natural no boscosa","color":"#d6bc74"},{"id":11,"name":"Formación natural no forestal inundable","color":"#519799"},{"id":12,"name":"Formación herbácea","color":"#d6bc74"},{"id":13,"name":"Otra formación natural no forestal","color":"#d89f5c"},{"id":14,"name":"Área agropecuaria","color":"#ffefc3"},{"id":21,"name":"Mosaico de agricultura o pasto","color":"#ffefc3"},{"id":22,"name":"Área sin vegetación","color":"#d4271e"},{"id":23,"name":"Playas, dunas y bancos de arena","color":"#ffa07a"},{"id":24,"name":"Infraestructura urbana","color":"#d4271e"},{"id":25,"name":"Otra área sin vegetación","color":"#db4d4f"},{"id":26,"name":"Cuerpo de agua","color":"#2532e4"},{"id":27,"name":"No observado","color":"#ffffff"},{"id":29,"name":"Afloramiento rocoso","color":"#ffaa5f"},{"id":30,"name":"Minería","color":"#9c0027"},{"id":31,"name":"Acuicultura","color":"#091077"},{"id":32,"name":"Planicie de marea hipersalina","color":"#fc8114"},{"id":33,"name":"Río, lago u océano","color":"#2532e4"},{"id":34,"name":"Glaciar y nival","color":"#93dfe6"},{"id":35,"name":"Palma aceitera","color":"#9065d0"},{"id":49,"name":"Vegetación leñosa sobre arena","color":"#02d659"},{"id":50,"name":"Vegetación herbácea sobre arena","color":"#ad5100"},{"id":68,"name":"Otra área natural sin vegetación","color":"#e97a7a"},{"id":74,"name":"Plátano y banano (beta)","color":"#be83f7"},{"id":75,"name":"Parques solares","color":"#c12100"},{"id":81,"name":"Herbazales o arbustales andinos","color":"#dfeb62"},{"id":82,"name":"Herbazales o arbustales andinos inundables","color":"#6fc179"}];
const MB_BY_COLOR=new Map();for(const c of MB_CLASSES){const old=MB_BY_COLOR.get(c.color);if(!old||(![1,10,14,22,26].includes(c.id)&&[1,10,14,22,26].includes(old.id)))MB_BY_COLOR.set(c.color,c)}
const MB_BY_RGB=new Map([...MB_BY_COLOR].map(([k,v])=>[parseInt(k.slice(1),16),v]));let mbVisible=[];
function pixels(){return TILE*Math.pow(2,zoom)}
function pScreen(p,w=viewW,h=viewH){const z=pixels();return{x:(p[0]-center.x)*z+w/2,y:(p[1]-center.y)*z+h/2}}
function screenPoint(x,y){const z=pixels();return[center.x+(x-viewW/2)/z,center.y+(y-viewH/2)/z]}
function viewport(){const z=pixels();return[center.x-viewW/(2*z),center.y-viewH/(2*z),center.x+viewW/(2*z),center.y+viewH/(2*z)]}
function viewLonLat(){const b=viewport(),a=lonlat(b[0],b[3]),c=lonlat(b[2],b[1]);return [a.lon,a.lat,c.lon,c.lat]}
function overlaps(a,b){return a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1]}
function clampCenter(){center.x=Math.max(.001,Math.min(.999,center.x));center.y=Math.max(.025,Math.min(.975,center.y))}
function zoomTo(value,atX=viewW/2,atY=viewH/2){const p=screenPoint(atX,atY);zoom=Math.max(4.1,Math.min(16,value));const z=pixels();center.x=p[0]-(atX-viewW/2)/z;center.y=p[1]-(atY-viewH/2)/z;clampCenter();redraw();scheduleTowns()}
function fitBounds(b){let sw=merc(b[0],b[1]),ne=merc(b[2],b[3]);let dx=Math.max(.000003,Math.abs(ne.x-sw.x)),dy=Math.max(.000003,Math.abs(ne.y-sw.y));center={x:(sw.x+ne.x)/2,y:(sw.y+ne.y)/2};zoom=Math.max(4.1,Math.min(15,Math.log2(Math.min(viewW*.67/(TILE*dx),viewH*.67/(TILE*dy)))));clampCenter();redraw();scheduleTowns()}
function setCanvasSize(){const r=canvas.getBoundingClientRect();if(r.width&&r.height){viewW=r.width;viewH=r.height}redraw()}
new ResizeObserver(setCanvasSize).observe($('map-area'));
// Metateselas MapBiomas, preparadas localmente desde el GeoTIFF original.
// Cada imagen representa un bloque de 4x4 teselas XYZ, sin servidor externo.
// Índice local de teselas existente: nunca pedir miles de archivos ausentes.
let tileManifest=null,missingBaseWarned=false;
async function loadTileManifest(){
 try {const res=await fetch('data/mb/manifest.json');if(!res.ok)throw Error('Sin manifiesto MapBiomas');
  tileManifest=new Set(await res.json());redraw()}
 catch(err){tileManifest=new Set();console.warn(err);toast('No se puede abrir el fondo MapBiomas. Comprueba que extrajiste todo el ZIP.',true)}
}
function requestTile(z,mx,my){const key=`${z}/${mx}/${my}`;
 if(!tileManifest||!tileManifest.has(key))return null;
 if(tileCache.has(key))return tileCache.get(key);
 const img=new Image();const t={img,loaded:false,error:false};tileCache.set(key,t);
 img.onload=()=>{t.loaded=true;redraw()};img.onerror=()=>{t.error=true;redraw()};
 img.src=`data/mb/${key}.png`;
 if(tileCache.size>100){for(const k of tileCache.keys())if(k!==key){tileCache.delete(k);if(tileCache.size<=75)break}}
 return t;
}
function drawBackground(){const dpr=Math.min(devicePixelRatio||1,2),w=Math.max(1,Math.round(viewW*dpr)),h=Math.max(1,Math.round(viewH*dpr));if(baseCanvas.width!==w||baseCanvas.height!==h){baseCanvas.width=w;baseCanvas.height=h}
 baseCtx.setTransform(dpr,0,0,dpr,0,0);baseCtx.fillStyle='#f7f7f0';baseCtx.fillRect(0,0,viewW,viewH);
 baseCtx.imageSmoothingEnabled=false;tileReadyCount=0;renderTiles=[];
 if(baseMode!=='mapbiomas'){mbVisible=[];return}
 const z=Math.max(5,Math.min(10,Math.floor(zoom))),metasize=1024*pixels()/(256*Math.pow(2,z));
 const left=center.x*pixels()-viewW/2,top=center.y*pixels()-viewH/2;
 const mx0=Math.floor(left/metasize),mx1=Math.ceil((left+viewW)/metasize),my0=Math.floor(top/metasize),my1=Math.ceil((top+viewH)/metasize);
 // Se dibujan solo las teselas existentes; no se cancela el fondo por un encuadre amplio.
 for(let my=my0;my<=my1;my++)for(let mx=mx0;mx<=mx1;mx++){
  if(mx<0||my<0||mx>=2**z/4||my>=2**z/4)continue;
  const t=requestTile(z,mx,my);if(!t)continue;renderTiles.push(t);if(t.loaded){
   if(baseStyle==='muted'){baseCtx.save();baseCtx.globalAlpha=.43;baseCtx.filter='grayscale(90%) saturate(25%) contrast(60%) brightness(126%)'}
   baseCtx.drawImage(t.img,mx*metasize-left,my*metasize-top,metasize+.3,metasize+.3);
   if(baseStyle==='muted')baseCtx.restore();tileReadyCount++;
  }
 }
 // La leyenda cromática solo corresponde al fondo original, sin atenuación.
 if(baseStyle==='muted'){mbVisible=[];applyBaseOpacity();return}
 // La leyenda se calcula bajo demanda, nunca durante el desplazamiento.
 applyBaseOpacity();
}
function applyBaseOpacity(){if(mbOpacity<1){baseCtx.save();baseCtx.globalAlpha=1-mbOpacity;baseCtx.fillStyle='#f7f7f0';baseCtx.fillRect(0,0,viewW,viewH);baseCtx.restore()}}
function pathFeature(g,f,w,h){const z=pixels(),x0=center.x*z-w/2,y0=center.y*z-h/2;g.beginPath();for(const poly of f.parts)for(const ring of poly){for(let i=0;i<ring.length;i++){const p=ring[i],x=p[0]*z-x0,y=p[1]*z-y0;i?g.lineTo(x,y):g.moveTo(x,y)}g.closePath()}}

// Referencias cartográficas preparadas por cuadrícula 1°.
// Solo se piden los archivos presentes en el índice y requeridos por la escala.
let contextManifest={},contextCache=new Map(),contextFailures=new Map(),contextPending=new Set(),majorRivers=[],allPlaces=[],contextBusy=0;
const CTX_LEVELS={roads_main:7.6,roads_mid:9.6,roads_local:11.7,streams_named:10.1,streams_local:12.25};
const CTX_COLORS={roads_main:'#8c7766',roads_mid:'#aa9c85',roads_local:'#bcb9ae',streams_named:'#7ba8bb',streams_local:'#b2cbd6'};
function contextKinds(){return Object.keys(CTX_LEVELS).filter(k=>zoom>=CTX_LEVELS[k]);}
async function loadContextData(){
 try{const r=await fetch('data/context/manifest.json');if(r.ok)contextManifest=await r.json();
  const m=await fetch('data/context/rivers_main.json');if(m.ok){majorRivers=(await m.json()).map(x=>prepContext(x));redraw()}
 }catch(e){console.warn('Capas de referencia locales',e)}
 requestContextTiles();
}
function prepContext(raw){
 const [id,rings,name]=raw;let bb=[Infinity,Infinity,-Infinity,-Infinity];const parts=[];
 for(const ring of rings){const arr=ring.map(([lon,lat])=>{const q=merc(lon,lat);bb[0]=Math.min(bb[0],q.x);bb[1]=Math.min(bb[1],q.y);bb[2]=Math.max(bb[2],q.x);bb[3]=Math.max(bb[3],q.y);return [q.x,q.y]});if(arr.length>1)parts.push(arr)}
 return {id,parts,bb,name};
}
function requestContextTiles(){
 if(!showContext||(!inPicker&&stage!==3))return;
 const area=viewLonLat(),left=Math.max(-82,Math.floor(area[0])),right=Math.min(-66,Math.floor(area[2]));
 const low=Math.max(-5,Math.floor(area[1])),high=Math.min(14,Math.floor(area[3]));
 const ks=contextKinds();let requested=0;
 for(const k of ks){const allowed=new Set(contextManifest[k]||[]);for(let x=left;x<=right;x++)for(let y=low;y<=high;y++){
  const t=`${x}_${y}`,key=k+'/'+t;if(!allowed.has(t)||contextCache.has(key)||contextPending.has(key)||(contextFailures.get(key)||0)>Date.now())continue;
  if(contextPending.size>=9||requested>=10)break;
  requested++;contextPending.add(key);fetch('data/context/'+key+'.json').then(r=>{if(!r.ok)throw Error('Contexto '+key);return r.json()})
   .then(raw=>{contextCache.set(key,raw.map(prepContext));if(contextCache.size>220){for(const old of contextCache.keys()){contextCache.delete(old);if(contextCache.size<170)break}};redraw()})
   .catch(e=>{contextFailures.set(key,Date.now()+60000);console.warn(e)}).finally(()=>{contextPending.delete(key);if(stage===3||inPicker)setTimeout(requestContextTiles,150)});
 }}
}
function contextLine(g,w,h,f){const z=pixels(),x0=center.x*z-w/2,y0=center.y*z-h/2;g.beginPath();
 for(const part of f.parts){for(let i=0;i<part.length;i++){const xx=part[i][0]*z-x0,yy=part[i][1]*z-y0;i?g.lineTo(xx,yy):g.moveTo(xx,yy)}}
}
function drawCartographicContext(g,w,h){
 if(!showContext)return;const v=viewport(),seen=new Set();g.save();g.lineCap='round';g.lineJoin='round';
 // Polígonos de ríos principales del IGAC: relleno transparente y borde discreto.
 if(zoom>=7.0){for(const f of majorRivers){if(!overlaps(f.bb,v))continue;contextLine(g,w,h,f);g.fillStyle='#91bfd0';g.globalAlpha=.62;g.fill('evenodd');g.globalAlpha=.77;g.strokeStyle='#6598ae';g.lineWidth=zoom<9?.8:1.15;g.stroke()}}
 for(const kind of ['streams_local','streams_named','roads_local','roads_mid','roads_main']){
  if(zoom<CTX_LEVELS[kind])continue;
  seen.clear();g.strokeStyle=CTX_COLORS[kind];g.globalAlpha=kind==='roads_main'?.85:kind==='streams_named'?.74:kind==='streams_local'?.5:.63;
  g.lineWidth=kind==='roads_main'?(zoom>=10?1.65:1.1):kind==='roads_mid'?1.05:kind==='roads_local'?.55:kind==='streams_named'?1.15:.65;
  for(const [key,features] of contextCache){if(!key.startsWith(kind+'/'))continue;const [lon,lat]=key.split('/')[1].split('_').map(Number),nw=merc(lon,lat+1),se=merc(lon+1,lat);if(!overlaps([nw.x,nw.y,se.x,se.y],v))continue;
   for(const f of features){if(seen.has(f.id)||!overlaps(f.bb,v))continue;seen.add(f.id);contextLine(g,w,h,f);g.stroke()}
  }
 }
 g.restore();
}
// Recuadro de ubicación integrado en el mapa, sin depender del panel lateral.
function drawContextInset(g,w,h){if(!countryOutline||inPicker||stage!==3)return;
 const wide=w>=520,ww=wide?100:76,hh=wide?116:90,x=12,y=h-hh-36;
 if(y<105)return;g.save();g.fillStyle='#fffef9f2';g.strokeStyle='#c9d3c9';g.lineWidth=1;g.fillRect(x,y,ww,hh);g.strokeRect(x+.5,y+.5,ww-1,hh-1);
 const geo=countryOutline.geometry,polys=geo.type==='Polygon'?[geo.coordinates]:geo.coordinates;
 const px=lon=>x+9+(lon+80)*((ww-18)/17),py=lat=>y+hh-19-(lat+5)*((hh-28)/19);
 g.beginPath();for(const poly of polys)for(const ring of poly){ring.forEach((q,i)=>{i?g.lineTo(px(q[0]),py(q[1])):g.moveTo(px(q[0]),py(q[1]))});g.closePath()}
 g.fillStyle='#d2ded1';g.fill();g.strokeStyle='#719484';g.lineWidth=.7;g.stroke();
 if(place){const b=place.bbox,cx=(b[0]+b[2])/2,cy=(b[1]+b[3])/2;g.fillStyle='#1c2b28';g.strokeStyle='#fffefa';g.lineWidth=2.2;g.beginPath();g.arc(px(cx),py(cy),3.4,0,Math.PI*2);g.stroke();g.fill()}
 g.font='700 8px system-ui';g.fillStyle='#3f5b50';g.textAlign='center';g.fillText('COLOMBIA',x+ww/2,y+hh-6);g.restore();
}

function drawReference(g,w,h,force=false){if(!force&&baseMode==='mapbiomas'&&tileReadyCount>0)return;g.save();const b=viewport(),ll=viewLonLat();let step=zoom<6?5:zoom<9?1:zoom<11?.2:.05;const range=ll[2]-ll[0];if(range/step>15)step*=2;
 g.strokeStyle='#dfe6db';g.lineWidth=.8;g.font='10px system-ui';g.fillStyle='#a2b2a4';for(let lon=Math.ceil(ll[0]/step)*step;lon<=ll[2];lon+=step){const x=(merc(lon,4).x-center.x)*pixels()+w/2;g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke()}for(let lat=Math.ceil(ll[1]/step)*step;lat<=ll[3];lat+=step){const y=(merc(-74,lat).y-center.y)*pixels()+h/2;g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}
 if(countryOutline&&zoom<=6.7){const polys=countryOutline.geometry.type==='Polygon'?[countryOutline.geometry.coordinates]:countryOutline.geometry.coordinates;g.beginPath();for(const poly of polys)for(const ring of poly){for(let i=0;i<ring.length;i++){const p=merc(ring[i][0],ring[i][1]),s=pScreen([p.x,p.y],w,h);i?g.lineTo(s.x,s.y):g.moveTo(s.x,s.y)}g.closePath()}g.strokeStyle='#bdcabe';g.lineWidth=1.5;g.stroke()}
 g.restore()}
function abbreviate(s){return String(s).replace(/^Consejo Comunitario (de |del |la |el )?/i,'').replace(/^Resguardo Indígena /i,'').replace(/^Zona de Reserva Campesina /i,'').replace(/^ZRC /i,'')}
let leyHatchCanvas=null;function hatchPattern(g){if(!leyHatchCanvas){leyHatchCanvas=document.createElement('canvas');leyHatchCanvas.width=16;leyHatchCanvas.height=16;const h=leyHatchCanvas.getContext('2d');h.strokeStyle='#4c6835';h.lineWidth=1.15;h.beginPath();h.moveTo(-3,13);h.lineTo(13,-3);h.moveTo(3,19);h.lineTo(19,3);h.stroke()}return g.createPattern(leyHatchCanvas,'repeat')}
let occupiedLabels=[];function drawFeatures(g,w,h){const view=viewport();let visible=0,labels=[];occupiedLabels=[];const present=new Set();
 // Ley 2.ª bajo otras capas, contornos y bordes preservados con una segunda pasada.
 const ordered=LAYERS.filter(l=>l.id==='ley2').concat(LAYERS.filter(l=>l.id!=='ley2'));
 for(const layer of ordered){if(!selectedLayers.has(layer.id))continue;const dat=layerData.get(layer.id);if(!dat)continue;for(const f of dat.features){if(!featureVisible(f)||!overlaps(f.bb,view)||!intersectsRect(f,view))continue;visible++;present.add(layer.id);let dw=(f.bb[2]-f.bb[0])*pixels(),dh=(f.bb[3]-f.bb[1])*pixels();if(dw<.35&&dh<.35)continue;
 const st=styleOf(f);pathFeature(g,f,w,h);g.fillStyle=st.fill;g.globalAlpha=st.alpha;g.fill('evenodd');g.globalAlpha=.86;g.strokeStyle='#fffefa';g.lineWidth=selectedFeature===f?5:layer.id==='ley2'?3.1:3.5;g.setLineDash([]);g.stroke();g.globalAlpha=1;g.strokeStyle=selectedFeature===f?'#172f36':st.stroke;g.lineWidth=selectedFeature===f?2.6:layer.id==='ley2'?1.45:1.65;g.setLineDash(layer.id==='petroleo'?[4,3]:[]);g.stroke();g.setLineDash([]);
 if(showLabels&&zoom>=9&&labels.length<100&&dw>35&&dh>19)labels.push(f)
 }}
 // Resaltar bordes de las reservas aunque RUNAP esté encendido por encima.
 if(selectedLayers.has('ley2')){const dat=layerData.get('ley2');if(dat)for(const f of dat.features){if(!featureVisible(f)||!overlaps(f.bb,view)||!intersectsRect(f,view))continue;pathFeature(g,f,w,h);if(selectedLayers.size>1){g.fillStyle=hatchPattern(g);g.globalAlpha=.21;g.fill('evenodd');g.globalAlpha=1}g.strokeStyle='#4c6835';g.lineWidth=1.65;g.setLineDash([7,4]);g.stroke();g.setLineDash([])}}
 if(labels.length&&labels.length<=45){const placed=[];g.font='650 11px system-ui';g.textAlign='center';g.textBaseline='middle';for(const f of labels){const p=pScreen(f.point,w,h);if(p.x<46||p.x>w-46||p.y<24||p.y>h-20)continue;let name=abbreviate(f.props.nombre||'');if(name.length>27)name=name.slice(0,26)+'…';const width=g.measureText(name).width;if(placed.some(q=>Math.abs(p.x-q.x)<(q.w+width)/2+9&&Math.abs(p.y-q.y)<22))continue;placed.push({x:p.x,y:p.y,w:width});occupiedLabels.push([p.x-width/2-6,p.y-12,p.x+width/2+6,p.y+12]);g.lineWidth=3.4;g.strokeStyle='#fffdf6';g.strokeText(name,p.x,p.y);g.fillStyle=byId[f.layer].edge;g.fillText(name,p.x,p.y)}}
 return {visible,present:present.size}}

// Topónimos puntuales locales: cabeceras municipales antes que centros poblados.
function drawTownLabels(g,w,h){
 if(!showTowns||zoom<7.45||!allPlaces.length)return;
 const view=viewport(),occupied=[];g.save();g.textBaseline='middle';g.textAlign='left';
 // Se priorizan cabeceras (1), después los demás centros poblados (2).
 const candidates=allPlaces.filter(t=>t[5]===1||zoom>=10.65).filter(t=>{const p=merc(t[3],t[4]);return inRect([p.x,p.y],view)});
 candidates.sort((a,b)=>a[5]-b[5]||a[0].length-b[0].length);
 const max=zoom<8.8?15:zoom<10?27:zoom<12?45:65;
 for(const t of candidates){const capital=t[5]===1;if(!capital&&zoom<10.65)continue;
  const q=merc(t[3],t[4]),sp=pScreen([q.x,q.y],w,h),name=t[0].length>27?t[0].slice(0,26)+'…':t[0];
  const fs=capital?11:10;g.font=`${capital?'700':'500'} ${fs}px 'IBM Plex Sans',sans-serif`;
  const tw=g.measureText(name).width,box=[sp.x-5,sp.y-10,sp.x+tw+21,sp.y+11];
  if(box[0]<6||box[2]>w-6||box[1]<60||box[3]>h-29)continue;
  if([...occupied,...occupiedLabels].some(q=>!(box[2]<q[0]-4||box[0]>q[2]+4||box[3]<q[1]-4||box[1]>q[3]+4)))continue;
  occupied.push(box);g.beginPath();g.arc(sp.x,sp.y,capital?3.3:2,0,Math.PI*2);g.fillStyle=capital?'#344743':'#81938c';g.fill();
  if(capital){g.strokeStyle='#fffdf8';g.lineWidth=1.3;g.stroke()}
  g.lineWidth=3.5;g.strokeStyle='#fffdf8';g.strokeText(name,sp.x+7,sp.y);
  g.fillStyle=capital?'#243e38':'#536761';g.fillText(name,sp.x+7,sp.y);
  if(occupied.length>=max)break;
 }
 g.restore();
}
function scheduleTowns(){requestContextTiles();redraw()}
function drawMarker(g,w,h){if(!marker||!showMarker||(!inPicker&&place?.kind==='populated'))return;const p=pScreen([marker.x,marker.y],w,h);if(p.x<0||p.x>w||p.y<0||p.y>h)return;g.save();g.shadowBlur=6;g.shadowColor='#1d38384d';g.fillStyle='#c6514a';g.strokeStyle='#fffef5';g.lineWidth=3;g.beginPath();g.arc(p.x,p.y,7,0,Math.PI*2);g.fill();g.stroke();g.restore()}

// Barra de escala aproximada, ajustada por latitud para Web Mercator.
function drawScaleBar(g,w,h){
 if(inPicker||stage!==3||w<290)return;
 const lat=lonlat(center.x,center.y).lat,metersPerPixel=WORLD/pixels()*Math.cos(lat*Math.PI/180);
 const wanted=75*metersPerPixel,pow=Math.pow(10,Math.floor(Math.log10(wanted)));
 const value=[1,2,5,10].filter(x=>x*pow<=wanted).at(-1)*pow||pow;
 const length=value/metersPerPixel,x=w<570?106:129,y=h-43;
 if(x+length+22>w) return;
 const label=value>=1000?(value/1000).toLocaleString('es-CO')+' km':Math.round(value)+' m';
 g.save();g.fillStyle='#fffefaf2';g.strokeStyle='#d1d9d0';g.lineWidth=1;
 g.fillRect(x-5,y-20,length+18,32);g.strokeRect(x-4.5,y-19.5,length+17,31);
 g.strokeStyle='#263d33';g.lineWidth=2;g.beginPath();g.moveTo(x,y);g.lineTo(x+length,y);g.moveTo(x,y-4);g.lineTo(x,y+4);g.moveTo(x+length,y-4);g.lineTo(x+length,y+4);g.stroke();
 g.fillStyle='#263d33';g.font='10px system-ui';g.textAlign='left';g.fillText(label,x,y-7);g.restore();
}
function drawDecor(g,w,h,exported=false){g.save();const compact=w<570,fs=compact?10:12;
 const margin=12;
 if(showTitle){const title=($('map-title').value||'Consulta territorial').slice(0,compact?40:68);
  g.font=`700 ${compact?12:15}px 'IBM Plex Sans',sans-serif`;
  const tw=Math.min(w-(compact?70:40),g.measureText(title).width+23);
  g.fillStyle='#fffef9f4';g.strokeStyle='#d9e0d8';g.lineWidth=1;g.fillRect(margin,margin,tw,compact?37:43);g.strokeRect(margin+.5,margin+.5,tw-1,compact?36:42);
  g.fillStyle='#244437';g.textAlign='left';g.fillText(title,margin+9,margin+16);
  g.font=`${compact?9:10}px 'IBM Plex Sans',sans-serif`;g.fillStyle='#53665b';g.fillText('GeoSelva · Colombia',margin+9,margin+(compact?30:34))
 }
 if(showLegend){const v=viewport(),items=[];
  for(const l of LAYERS){if(!selectedLayers.has(l.id))continue;const dat=layerData.get(l.id);if(!dat)continue;
   const hits=dat.features.filter(f=>featureVisible(f)&&overlaps(f.bb,v)&&intersectsRect(f,v));if(!hits.length)continue;
   if(SUB[l.id]&&categoryOpen.has(l.id)){
    for(const [name,color] of SUB[l.id])if(hits.some(f=>f.type===name))items.push({name,color,edge:l.edge,hatch:l.id==='ley2'});
   }else items.push({name:l.short,color:l.color,edge:l.edge,hatch:l.id==='ley2'});
  }
  if(chosenAdminPolygon)items.unshift({name:place?.description?.startsWith('Departamento')?'Departamento seleccionado':'Municipio seleccionado',color:'#fff',edge:'#161c1b',line:true});
  const width=compact?Math.min(230,w-20):252,row=compact?18:21,x=compact?10:w-width-64,y=compact?(showTitle?62:10):13;
  const available=Math.max(0,Math.floor((h-y-(compact?133:70))/row));const shown=items.slice(0,Math.min(available,compact?(exported?9:4):16));
  if(shown.length){const bh=27+shown.length*row+(items.length>shown.length?17:0);
   g.fillStyle='#fffefaF5';g.strokeStyle='#ccd7ce';g.lineWidth=1;g.fillRect(x,y,width,bh);g.strokeRect(x+.5,y+.5,width-1,bh-1);
   g.font=`700 ${compact?10:11}px 'IBM Plex Sans',sans-serif`;g.fillStyle='#203d33';g.fillText('FIGURAS PRESENTES',x+11,y+16);
   for(let i=0;i<shown.length;i++){const it=shown[i],yy=y+26+i*row;
    g.fillStyle=it.color;g.fillRect(x+11,yy,12,12);g.strokeStyle=it.edge;g.lineWidth=it.line?2.4:1.4;g.strokeRect(x+11,yy,12,12);
    if(it.hatch){g.save();g.beginPath();g.rect(x+11,yy,12,12);g.clip();g.strokeStyle=it.edge;g.lineWidth=.7;for(let d=-14;d<25;d+=5){g.beginPath();g.moveTo(x+11+d,yy+12);g.lineTo(x+23+d,yy);g.stroke()}g.restore()}
    let name=it.name;g.font=`${compact?10:11}px 'IBM Plex Sans',sans-serif`;
    while(name.length>6&&g.measureText(name).width>width-43)name=name.slice(0,-2)+'…';
    g.fillStyle='#233b32';g.fillText(name,x+32,yy+10)
   }
   if(shown.length<items.length){g.font='10px system-ui';g.fillStyle='#53695e';g.fillText(`+ ${items.length-shown.length} capas / categorías`,x+11,y+bh-6)}
  }
 }
 // La leyenda del MapBiomas original no se confunde con la de figuras.
 if(showLegend&&baseMode==='mapbiomas'&&baseStyle==='original'&&mbVisible.length&&w>=650){
  const items=mbVisible.slice(0,12),ww=240,lh=15,xx=12,yy=h-48-items.length*lh;
  if(yy>160){g.fillStyle='#fffefaF5';g.fillRect(xx,yy,ww,24+items.length*lh);g.font='700 10px system-ui';g.fillStyle='#365447';g.fillText('COBERTURAS · MAPBIOMAS',xx+10,yy+15);
   items.forEach((it,i)=>{const y0=yy+23+i*lh;g.fillStyle=it.color;g.fillRect(xx+10,y0,10,10);g.fillStyle='#34483c';g.font='10px system-ui';g.fillText(it.name.slice(0,32),xx+28,y0+9)})}
 }
 g.textAlign='right';g.font='9px system-ui';g.fillStyle='#fffefbe6';g.fillRect(w-Math.min(285,w-13),h-20,Math.min(285,w-13),18);
 g.fillStyle='#53675e';g.fillText(baseMode==='mapbiomas'?'MapBiomas Colombia C3 · IGAC · archivos aportados':'IGAC · archivos aportados',w-9,h-7);g.restore();
}

function drawSelectedPoint(g,w,h){
 if(place?.kind!=='populated'||!place.point)return;
 const p=merc(place.point[0],place.point[1]),s=pScreen([p.x,p.y],w,h),name=place.name||'Punto seleccionado';
 if(s.x<5||s.x>w-5||s.y<5||s.y>h-5)return;
 g.save();g.beginPath();g.arc(s.x,s.y,5,0,Math.PI*2);g.fillStyle='#182622';g.fill();g.strokeStyle='#fffdf7';g.lineWidth=2.3;g.stroke();
 g.font='700 12px system-ui';const size=g.measureText(name).width,xx=Math.max(8,Math.min(w-size-20,s.x+10)),yy=Math.min(h-35,Math.max(70,s.y-12));
 g.fillStyle='#fffef7f5';g.fillRect(xx-4,yy-13,size+10,19);g.fillStyle='#182622';g.fillText(name,xx,yy+1);g.restore();
}
function drawChosenBoundary(g,w,h){
 if(chosenAdminPolygon){g.save();pathFeature(g,chosenAdminPolygon,w,h);g.strokeStyle='#fffefa';g.lineWidth=4.4;g.setLineDash([]);g.stroke();g.strokeStyle='#161c1b';g.lineWidth=2.35;g.stroke();g.restore()}
 if(chosenTerritory&&selectedLayers.has(chosenTerritory.layer)){const data=layerData.get(chosenTerritory.layer);for(const i of chosenTerritory.indices){const f=data?.features[i];if(f){pathFeature(g,f,w,h);g.strokeStyle='#fffefa';g.lineWidth=4;g.stroke();g.strokeStyle=byId[f.layer]?.edge||'#1b4b42';g.lineWidth=2.6;g.setLineDash([9,4]);g.stroke();g.setLineDash([])}}}
}
function drawMap(g,w,h,exported=false){
 g.save();g.setTransform(w/viewW,0,0,h/viewH,0,0);if(!exported)g.clearRect(0,0,viewW,viewH);
 drawReference(g,viewW,viewH,false);
 const stats=inPicker?{visible:0,present:0}:drawFeatures(g,viewW,viewH);if(inPicker)occupiedLabels=[];
 drawCartographicContext(g,viewW,viewH);
 if(!inPicker)drawChosenBoundary(g,viewW,viewH);
 drawTownLabels(g,viewW,viewH);drawMarker(g,viewW,viewH);if(!inPicker)drawSelectedPoint(g,viewW,viewH);
 if(!inPicker&&stage===3&&!exported&&viewW>700){drawContextInset(g,viewW,viewH);drawScaleBar(g,viewW,viewH)}
 g.restore();return stats
}
function redraw(){if(raf)return;raf=requestAnimationFrame(()=>{raf=0;if(!canvas.isConnected||(!inPicker&&stage!==3)||!viewW||!viewH)return;const dpr=Math.min(devicePixelRatio||1,2),w=Math.round(viewW*dpr),h=Math.round(viewH*dpr);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}drawBackground();const stats=drawMap(ctx,w,h);$('map-credit').textContent=(baseMode==='mapbiomas'?`Fondo: MapBiomas Colombia · C3 · 2024 · ${baseStyle==='muted'?'atenuado · ':''}CC BY-SA · `:'')+'Figuras y referencias: archivos aportados';if(!inPicker&&stage===3){requestContextTiles();const meters=Math.round(WORLD/pixels());$('map-status').textContent=`${stats.visible.toLocaleString('es-CO')} figuras dibujadas · ${stats.present} capas · ~${fmt(meters)} m/píxel${['department','municipality'].includes(place?.kind)&&!chosenAdminPolygon?' · límite administrativo no disponible':''}${baseMode==='mapbiomas'&&zoom>10?' · fondo MapBiomas ampliado; detalle limitado por la resolución web':''}`;updateLocator()}if(inPicker){requestContextTiles();}if(inPicker&&!pickerPin)$('picker-info').textContent='Acerca, arrastra y confirma el área que se ve en pantalla.'})}
let pointers=new Map(),firstPointer=null,pinch=null,moved=false;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);const r=canvas.getBoundingClientRect(),p={x:e.clientX-r.left,y:e.clientY-r.top};pointers.set(e.pointerId,p);if(pointers.size===1){firstPointer={...p};moved=false}else if(pointers.size===2){const v=[...pointers.values()];pinch={dist:Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y),zoom}}canvas.classList.add('grabbing')});
canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;const r=canvas.getBoundingClientRect(),p={x:e.clientX-r.left,y:e.clientY-r.top},old=pointers.get(e.pointerId);pointers.set(e.pointerId,p);if(pointers.size===1){center.x-=(p.x-old.x)/pixels();center.y-=(p.y-old.y)/pixels();clampCenter();if(firstPointer&&Math.hypot(p.x-firstPointer.x,p.y-firstPointer.y)>5)moved=true;redraw()}else if(pointers.size===2&&pinch){const v=[...pointers.values()],dist=Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y);if(dist>15)zoomTo(pinch.zoom+Math.log2(dist/Math.max(1,pinch.dist)));moved=true}});
function pointerEnd(e){if(!pointers.has(e.pointerId))return;const p=pointers.get(e.pointerId);pointers.delete(e.pointerId);if(!pointers.size){canvas.classList.remove('grabbing');if(!moved)tap(p.x,p.y);else scheduleTowns();pinch=null}else if(pointers.size===1){firstPointer=[...pointers.values()][0];pinch=null;moved=true}}
canvas.addEventListener('pointerup',pointerEnd);canvas.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);if(!pointers.size){canvas.classList.remove('grabbing');scheduleTowns()}});
canvas.addEventListener('wheel',e=>{e.preventDefault();const r=canvas.getBoundingClientRect();zoomTo(zoom+(e.deltaY<0?.35:-.35),e.clientX-r.left,e.clientY-r.top)},{passive:false});
canvas.addEventListener('dblclick',e=>{e.preventDefault();const r=canvas.getBoundingClientRect();zoomTo(zoom+.65,e.clientX-r.left,e.clientY-r.top)});
$('mas').onclick=()=>zoomTo(zoom+.65);$('menos').onclick=()=>zoomTo(zoom-.65);$('inicio').onclick=()=>{if(inPicker)fitBounds(pickerAdjust&&place?place.bbox:[-79.6,-4.5,-66.5,13.2]);else if(initialView){center={...initialView.center};zoom=initialView.zoom+Math.log2(Math.min(viewW/initialView.w,viewH/initialView.h));scheduleTowns()}else if(place)fitBounds(place.bbox)};
function pointInRing(p,ring){let yes=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes}return yes}
function pointInFeature(p,f){for(const poly of f.parts)if(pointInRing(p,poly[0])&&!poly.slice(1).some(r=>pointInRing(p,r)))return true;return false}
function tap(x,y){if(inPicker){pickerPin=screenPoint(x,y);marker={x:pickerPin[0],y:pickerPin[1]};$('picker-info').textContent='Marcador colocado. Puedes elegir otro punto o confirmar el área.';redraw();return}const p=screenPoint(x,y);const hits=[];for(const layer of [...LAYERS].reverse()){if(!selectedLayers.has(layer.id))continue;const data=layerData.get(layer.id);if(!data)continue;for(const f of data.features)if(featureVisible(f)&&overlaps(f.bb,[p[0],p[1],p[0],p[1]])&&pointInFeature(p,f))hits.push(f)}if(!hits.length){$('feature-card').hidden=true;selectedFeature=null;redraw();return}
 hits.sort((a,b)=>(a.bb[2]-a.bb[0])*(a.bb[3]-a.bb[1])-(b.bb[2]-b.bb[0])*(b.bb[3]-b.bb[1]));cursorHits=hits;showHitList(hits)}
function showHitList(hits){const box=$('ficha-cuerpo');box.replaceChildren();if(hits.length>1){box.append(el('h3',`${hits.length} figuras coinciden aquí`));for(const f of hits.slice(0,20)){const b=el('button',`${f.props.nombre} · ${byId[f.layer].short}`,'hit-option');b.onclick=()=>showOne(f);box.append(b)}if(hits.length>20)box.append(el('p','Acércate para diferenciar las figuras que se superponen.'))}else showOne(hits[0]);$('feature-card').hidden=false}
function showOne(f){selectedFeature=f;const box=$('ficha-cuerpo');box.replaceChildren();if(cursorHits.length>1){const b=el('button','← Ver todas las figuras','hit-option');b.onclick=()=>showHitList(cursorHits);box.append(b)}box.append(el('h3',f.props.nombre),el('p',byId[f.layer].name));const dl=el('dl');for(const [key,value] of f.props.info||[])if(value!==undefined&&value!==null&&String(value).trim()){dl.append(el('dt',key),el('dd',String(value)))}box.append(dl);if(f.props.url&&/^https:\/\//.test(f.props.url)){const a=el('a','Ver documento o ficha oficial ↗');a.href=f.props.url;a.target='_blank';a.rel='noopener noreferrer';box.append(a)}$('feature-card').hidden=false;redraw()}
$('cerrar-ficha').onclick=()=>{$('feature-card').hidden=true;selectedFeature=null;redraw()};
function lineHitsRect(a,b,r){let t0=0,t1=1,dx=b[0]-a[0],dy=b[1]-a[1],p=[-dx,dx,-dy,dy],q=[a[0]-r[0],r[2]-a[0],a[1]-r[1],r[3]-a[1]];for(let i=0;i<4;i++){if(p[i]===0){if(q[i]<0)return false}else{let u=q[i]/p[i];if(p[i]<0){if(u>t1)return false;t0=Math.max(t0,u)}else{if(u<t0)return false;t1=Math.min(t1,u)}}}return t0<=t1}
function inRect(p,r){return p[0]>=r[0]&&p[0]<=r[2]&&p[1]>=r[1]&&p[1]<=r[3]}
function intersectsRect(f,r){if(!overlaps(f.bb,r))return false;if(f.bb[0]>=r[0]&&f.bb[2]<=r[2]&&f.bb[1]>=r[1]&&f.bb[3]<=r[3])return true;let corners=[[r[0],r[1]],[r[2],r[1]],[r[0],r[3]],[r[2],r[3]]];for(const p of corners)if(pointInFeature(p,f))return true;for(const poly of f.parts)for(const ring of poly)for(let j=0;j<ring.length;j++){const a=ring[j],b=ring[(j+1)%ring.length];if(inRect(a,r)||lineHitsRect(a,b,r))return true}return false}
// Para un territorio elegido del índice, verificar la intersección entre
// geometrías, no solo entre sus cajas envolventes.
// Intersección de superficies. Prueba de caja solo como filtro rápido;
// se verifican vértices interiores y cruces de segmentos (incluidos contactos).
function segmentCross(a,b,c,d){
 const cross=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
 const eps=1e-13,ab1=cross(a,b,c),ab2=cross(a,b,d),cd1=cross(c,d,a),cd2=cross(c,d,b);
 const within=(p,q,r)=>r[0]>=Math.min(p[0],q[0])-eps&&r[0]<=Math.max(p[0],q[0])+eps&&r[1]>=Math.min(p[1],q[1])-eps&&r[1]<=Math.max(p[1],q[1])+eps;
 if(Math.abs(ab1)<eps&&within(a,b,c))return true;
 if(Math.abs(ab2)<eps&&within(a,b,d))return true;
 if(Math.abs(cd1)<eps&&within(c,d,a))return true;
 if(Math.abs(cd2)<eps&&within(c,d,b))return true;
 return ((ab1>eps&&ab2< -eps)||(ab1< -eps&&ab2>eps))&&((cd1>eps&&cd2< -eps)||(cd1< -eps&&cd2>eps));
}
function featureIntersects(a,b){
 if(a===b)return true;if(!overlaps(a.bb,b.bb))return false;
 for(const poly of a.parts)if(poly[0].some(p=>pointInFeature(p,b)))return true;
 for(const poly of b.parts)if(poly[0].some(p=>pointInFeature(p,a)))return true;
 for(const ap of a.parts)for(const ar of ap)for(let i=0;i<ar.length;i++){
  const u=ar[i],v=ar[(i+1)%ar.length];
  if(Math.max(u[0],v[0])<b.bb[0]||Math.min(u[0],v[0])>b.bb[2]||Math.max(u[1],v[1])<b.bb[1]||Math.min(u[1],v[1])>b.bb[3])continue;
  for(const bp of b.parts)for(const br of bp)for(let j=0;j<br.length;j++){
   const c=br[j],d=br[(j+1)%br.length];
   if(Math.max(c[0],d[0])<Math.min(u[0],v[0])||Math.min(c[0],d[0])>Math.max(u[0],v[0])||Math.max(c[1],d[1])<Math.min(u[1],v[1])||Math.min(c[1],d[1])>Math.max(u[1],v[1]))continue;
   if(segmentCross(u,v,c,d))return true;
  }
 }
 return false;
}
function findInView(){const r=viewport(),counts={};
 const featureMasks=chosenTerritory?chosenTerritory.indices.map(i=>layerData.get(chosenTerritory.layer)?.features[i]).filter(Boolean):[];
 const masks=chosenAdminPolygon?[chosenAdminPolygon]:featureMasks;
 for(const l of LAYERS){const data=layerData.get(l.id);if(!data){counts[l.id]=0;continue}
  counts[l.id]=data.features.filter(f=>
   overlaps(f.bb,r)&&intersectsRect(f,r)&&(!masks.length||masks.some(m=>featureIntersects(f,m)))
  ).length;
 }
 return counts;
}
async function discover(initial=true,exact=true){
 const serial=++discoverySerial;
 findingsCapped=false;$('findings-count').textContent='Comprobando intersecciones…';
 $('findings-help').textContent='Cruce geométrico sobre el área visible.';
 try {await ensureAllLayers();if(serial!==discoverySerial)return;
  const newCounts=findInView();if(serial!==discoverySerial)return;
  selectionCounts=newCounts;
  const nonzero=LAYERS.filter(l=>(selectionCounts[l.id]||0)>0);
  if(initial){selectedLayers.clear();for(const l of nonzero)selectedLayers.add(l.id);if(place?.layer)selectedLayers.add(place.layer)}
  renderLayerPickers();updateArt();
  $('findings-count').textContent=nonzero.length?`${nonzero.length} capas con figuras en el área`:'No se encontraron figuras en esta zona';
  $('findings-help').textContent=(['department','municipality'].includes(place?.kind)&&!chosenAdminPolygon)?'Sin límite administrativo cargado: el cruce usa el encuadre aproximado. Comprueba la conexión.':(chosenTerritory||chosenAdminPolygon?'Todas las capas con intersecciones están encendidas. Puedes desactivarlas.':'Todas las capas presentes están encendidas. Puedes desactivarlas.');
 }catch(err){if(serial!==discoverySerial)return;console.error(err);
  $('findings-count').textContent='No se pudieron verificar las intersecciones';
  $('findings-help').textContent='Comprueba los archivos. Los conteos no están disponibles.';toast(err.message||'Fallo al leer las capas',true);
 }finally{if(serial===discoverySerial){appBusy=false;redraw()}}
}
function layerMarkup(l,forEditor=false){const outer=el('div',undefined,forEditor?'editor-layer':'layer-item');outer.classList.toggle('is-on',selectedLayers.has(l.id));const main=el('div',undefined,'layer-main');const cb=document.createElement('input');cb.type='checkbox';cb.checked=selectedLayers.has(l.id);cb.id=(forEditor?'edit-':'pick-')+l.id;cb.setAttribute('aria-label','Mostrar '+l.name);cb.onchange=()=>{if(cb.checked){selectedLayers.add(l.id);if(stage===3)ensureLayer(l.id).catch(err=>{selectedLayers.delete(l.id);renderLayerPickers();toast(err.message,true)})}else selectedLayers.delete(l.id);renderLayerPickers();updateArt();redraw()};const sw=el('span',undefined,'color-dot');sw.style.setProperty('--tone',l.color);sw.style.setProperty('--edge',l.edge);if(l.id==='ley2')sw.style.backgroundImage='repeating-linear-gradient(135deg,transparent 0 4px,#56764166 4px 6px)';const name=el('label',l.name,'layer-name');name.htmlFor=cb.id;const count=el('span',`${fmt(selectionCounts[l.id]||0)}`,'count-tag');count.title='Figuras que intersectan el territorio o encuadre consultado';main.append(cb,sw,name,count);
 if(SUB[l.id]||forEditor){const b=el('button',(SUB[l.id]?'Categorías':'Estilo')+(categoryOpen.has(l.id)?' ▴':' ▾'),'small-control');b.type='button';b.title=SUB[l.id]?'Desglosar por categorías':'Personalizar estilo';b.onclick=()=>{if(categoryOpen.has(l.id))categoryOpen.delete(l.id);else categoryOpen.add(l.id);renderLayerPickers();updateArt();redraw()};main.append(b)}
 const help=el('button','ⓘ','small-control');help.title='Qué representa esta capa';help.type='button';help.setAttribute('aria-label','Información de '+l.name);main.append(help);outer.append(main);
 const detail=el('div',undefined,'layer-detail');detail.hidden=true;detail.append(el('div',l.desc));const link=el('a','Consultar información oficial ↗');link.href=l.url;link.target='_blank';link.rel='noopener noreferrer';detail.append(link);help.onclick=()=>{detail.hidden=!detail.hidden};outer.append(detail);
 if(categoryOpen.has(l.id)&&(SUB[l.id]||forEditor)){const cats=el('div',undefined,'layer-detail');if(SUB[l.id])cats.append(el('div','Activa o desactiva las categorías:','layer-explainer'));for(const [key,color] of (SUB[l.id]||[])){const row=el('label',undefined,'category-check');const cb2=document.createElement('input');cb2.type='checkbox';cb2.checked=categoryEnabled[l.id].has(key);cb2.onchange=()=>{if(cb2.checked){categoryEnabled[l.id].add(key);selectedLayers.add(l.id)}else categoryEnabled[l.id].delete(key);renderLayerPickers();redraw();updateArt()};const dot=el('span',undefined,'color-dot');dot.style.setProperty('--tone',color);dot.style.setProperty('--edge',l.edge);row.append(cb2,dot,el('span',key));cats.append(row)}if(forEditor){const lab=el('label','Intensidad de esta capa','layer-explainer');lab.style.display='block';lab.style.marginTop='9px';const slider=document.createElement('input');slider.type='range';slider.min='30';slider.max='180';slider.step='10';slider.value=String(Math.round((layerOpacity[l.id]||1)*100));slider.style.width='100%';slider.setAttribute('aria-label','Intensidad de '+l.name);slider.oninput=()=>{layerOpacity[l.id]=+slider.value/100;redraw()};cats.append(lab,slider)}outer.append(cats)}return outer}
function renderLayerPickers(){const ids=[...LAYERS].sort((a,b)=>{const ia=place?.layer===a.id?100:0,ib=place?.layer===b.id?100:0;return (ib+(selectionCounts[b.id]>0?10:0))-(ia+(selectionCounts[a.id]>0?10:0))||LAYERS.indexOf(a)-LAYERS.indexOf(b)});
 const a=$('layer-picker'),b=$('editor-layers');a.replaceChildren();b.replaceChildren();for(const l of ids){if(selectionCounts[l.id]>0||selectedLayers.has(l.id))a.append(layerMarkup(l));else{const el=layerMarkup(l);el.style.opacity='.70';a.append(el)}b.append(layerMarkup(l,true))}}
function updateArt(){ /* No hay esquema decorativo: las figuras se gestionan desde el panel de capas. */ }
function defaultMapTitle(name){return `Consulta territorial · ${name.slice(0,48)}`}
function resetAppearance(){baseMode='mapbiomas';baseStyle='muted';mbOpacity=1;opacityValue=1;showLabels=showTowns=showContext=showMarker=true;showLegend=showTitle=true;selectedFeature=null;cursorHits=[];marking=false;for(const id of Object.keys(layerOpacity))delete layerOpacity[id];categoryOpen.clear();for(const [id,cats] of Object.entries(SUB))categoryEnabled[id]=new Set(cats.map(x=>x[0]));$('background-select').value='mapbiomas';$('mb-opacity').value=100;$('mb-opacity-output').textContent='100 %';$('opacity-range').value=100;$('opacity-output').textContent='100 %';for(const id of ['labels-toggle','towns-toggle','context-toggle','legend-toggle','title-toggle','sources-toggle','scale-toggle','locator-toggle'])$(id).checked=true;$('export-frame').value='current';$('export-format').value='pdf';$('export-quality').value='native';$('map-title').value=defaultMapTitle(place?.name||'Colombia');$('download-message').textContent='';$('feature-card').hidden=true;document.querySelector('.editor-side').classList.remove('mobile-open');$('mobile-layers').setAttribute('aria-expanded','false')}
function snapshotView(){return {center:{...center},zoom,viewW,viewH,marker,baseMode,baseStyle,mbOpacity,showContext,showTowns,showMarker}}
function restoreView(v){if(!v)return;({center,zoom,viewW,viewH,marker,baseMode,baseStyle,mbOpacity,showContext,showTowns,showMarker}=v);center={...center}}
function goStage(n,fromMenu=false){
 if(exporting)return;const prev=stage;
 if(n>=2&&!place){toast('Primero elige un lugar.');return}
 if(n===3&&fromMenu&&furthestStage<3){toast('Antes elige las figuras que quieres mostrar.');return}
 if(prev===3&&n<3){discoverySerial++;resetAppearance();if(stage2Layers){selectedLayers.clear();for(const id of stage2Layers.ids)selectedLayers.add(id);for(const id of stage2Layers.open)categoryOpen.add(id);for(const [id,values] of stage2Layers.cats)categoryEnabled[id]=new Set(values)}initialView=null;furthestStage=2;renderLayerPickers()}
 if(n===1&&prev!==1){discoverySerial++;searchSerial++;appBusy=false;place=null;chosenTerritory=null;chosenAdminPolygon=null;selectedLayers.clear();selectionCounts={};stage2Layers=null;marker=null;initialView=null;furthestStage=1;resetAppearance()}
 if(n===3&&prev!==3)stage2Layers={ids:[...selectedLayers],open:[...categoryOpen],cats:Object.entries(categoryEnabled).map(([id,s])=>[id,[...s]])};
 stage=n;furthestStage=Math.max(furthestStage,n);document.body.classList.toggle('editing-map',n===3);
 $('journey').hidden=n===3;$('screen-3').hidden=n!==3;
 for(const num of [1,2]){$(`screen-${num}`).hidden=num!==n;$(`screen-${num}`).classList.toggle('active',num===n)}
 for(const btn of document.querySelectorAll('.progress-step')){
  const i=+btn.dataset.jump;btn.disabled=(i>1&&!place)||(i===3&&furthestStage<3);
  btn.classList.toggle('active',i===n);btn.classList.toggle('done',i<n);
  btn.setAttribute('aria-current',i===n?'step':'false');
 }
 if(n===2){$('place-label').textContent=place.name;$('place-sub').textContent=place.description||place.group||'Colombia'}
 if(n===3){Promise.all([...selectedLayers].map(id=>ensureLayer(id))).catch(err=>toast(err.message,true));$('editor-place').textContent=place.name;renderLayerPickers();setTimeout(()=>{if(stage!==3||inPicker)return;setCanvasSize();if(prev!==3){fitBounds(place.bbox);marker=place.mark?merc(place.mark[0],place.mark[1]):null;initialView={center:{...center},zoom,w:viewW,h:viewH}}redraw();scheduleTowns()},25)}
 window.scrollTo({top:0,behavior:'smooth'});updateArt();
}
function selectPlace(p){
 if(!p.bbox||p.bbox.some(x=>!Number.isFinite(x))){toast('El lugar no tiene un encuadre comprobable. Prueba la búsqueda en línea.',true);return}
 place=p;discoverySerial++;selectedFeature=null;cursorHits=[];selectionCounts={};selectedLayers.clear();
 $('feature-card').hidden=true;
 // Una consulta nueva empieza con un título, marcador y selección propios.
 $('map-title').value=defaultMapTitle(p.name);
 $('download-message').textContent='';marker=null;pickerPin=null;marking=false;
 resetAppearance();initialView=null;furthestStage=2;
 categoryOpen.clear();for(const id of Object.keys(layerOpacity))delete layerOpacity[id];
 for(const [id,cats] of Object.entries(SUB))categoryEnabled[id]=new Set(cats.map(x=>x[0]));
 chosenTerritory=p.layer&&Number.isInteger(p.featureIndex)?{layer:p.layer,indices:p.featureIndices||[p.featureIndex]}:null;
 chosenAdminPolygon=p.geometry&&['Polygon','MultiPolygon'].includes(p.geometry.type)?projectFeature({geometry:p.geometry,properties:{}},'_admin',0):null;
 $('search-results').hidden=true;$('search').value='';fitBounds(p.bbox);marker=p.mark?merc(p.mark[0],p.mark[1]):null;
 // Desde que se ha elegido un lugar, el menú conserva las etapas accesibles.
 goStage(2);discover(true);scheduleTowns();
}
document.querySelectorAll('.progress-step').forEach(btn=>{
 btn.addEventListener('click',()=>goStage(+btn.dataset.jump,true));
});
$('home-logo').addEventListener('click',e=>{e.preventDefault();goStage(1)});
const presets={putumayo:{name:'Putumayo',description:'Departamento · encuadre aproximado',bbox:[-77.9,-1.0,-73.5,1.65]},guaviare:{name:'Guaviare',description:'Departamento · encuadre aproximado',bbox:[-73.5,-2.1,-69.9,3.2]},choco:{name:'Chocó',description:'Departamento · encuadre aproximado',bbox:[-77.7,3.0,-75.0,8.9]}};
document.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>{const preset=presets[b.dataset.example],match=departmentRecords.find(r=>tidy(r.name)===tidy(preset.name));if(match)selectResult(match);else selectPlace({...preset,kind:'department'})});
// Nombres por jerarquía: departamento, municipio, centro poblado, figura.
const osmCache=new Map(),asyncAdmin={timeout:11000};
function territorialRows(){return territoryIndex.map(r=>({...r,kind:'territory',municipality:'',source:byId[r.layer].short}));}
function rebuildSearch(){searchRecords=[...departmentRecords,...adminRecords,...territorialRows()];if($('search').value.trim())showLocalResults()}
function currentScope(){return ''}
function localMatches(q){return GeoSearch.matches(searchRecords,q,currentScope(),12)}
async function fetchTimed(url, timeout=11000){
 const ctrl=new AbortController();const t=setTimeout(()=>ctrl.abort(),timeout);
 try{const r=await fetch(url,{signal:ctrl.signal,cache:'default'});if(!r.ok)throw Error(`HTTP ${r.status}`);return await r.json()}
 finally{clearTimeout(t)}
}
function geoBBox(geometry){let b=[Infinity,Infinity,-Infinity,-Infinity];
 function walk(x){if(!Array.isArray(x))return;
  if(x.length>=2&&typeof x[0]==='number'&&typeof x[1]==='number'){b=[Math.min(b[0],x[0]),Math.min(b[1],x[1]),Math.max(b[2],x[0]),Math.max(b[3],x[1])]}else for(const item of x)walk(item)
 }
 walk(geometry?.coordinates);return b.every(Number.isFinite)?b:null;
}
async function loadAdminIndex(){
 try{
  // GeoJSON simplificado MGN 2025 distribuido por ytolosa/mapas-colombia.
  const [departments,municipalities]=await Promise.all([
   fetchTimed(ADMIN_URL+'col_departamentos_real_nacional.geojson',15000),
   fetchTimed(ADMIN_URL+'col_municipios_real_nacional.geojson',15000)
  ]);
  const lookup=new Map(departmentRecords.map(r=>[GeoSearch.clean(r.name),r]));
  for(const f of departments.features||[]){const props=f.properties||{},name=props.dpto_nombre||props.nombre||'';
   const dep=lookup.get(GeoSearch.clean(name));if(dep){dep.bbox=geoBBox(f.geometry)||dep.bbox;dep.geometry=f.geometry;dep.source='MGN 2025 (polígonos simplificados)'}
  }
  const muni=[];for(const f of municipalities.features||[]){const a=f.properties||{},name=a.mpio_nombre,dep=a.dpto_nombre;
   if(!name||!dep)continue;const r={kind:'municipality',name,dept:dep,municipality:name,code:a.divipola_mun,bbox:geoBBox(f.geometry),geometry:f.geometry,source:'MGN 2025 (polígonos simplificados)'};
   muni.push(r)
  }
  adminRecords.push(...muni);
  const byCode=new Map(muni.map(r=>[String(r.code).padStart(5,'0'),r]));
  for(const r of adminRecords.filter(x=>x.kind==='populated')){
   const m=byCode.get(String(r.municipalityCode||r.code.slice(0,5)).padStart(5,'0'));
   if(m){r.municipality=m.name;r.dept=m.dept}
  }
  adminDataState='ready';rebuildSearch();
  if(place&&!chosenAdminPolygon&&['department','municipality'].includes(place.kind)){const found=place.kind==='department'?departmentRecords.find(r=>r.code===place.code||tidy(r.name)===tidy(place.name)):muni.find(r=>r.code===place.code||tidy(r.name)===tidy(place.name));if(found?.geometry){place.geometry=found.geometry;chosenAdminPolygon=projectFeature({geometry:found.geometry,properties:{}},'_admin',0);discover(stage===2);redraw()}}
  $('search-note').textContent=`Disponible: ${muni.length} municipios, 33 departamentos, ${allPlaces.length} puntos poblados y figuras territoriales.`;
 }catch(err){adminDataState='error';console.warn('Índice municipal externo no disponible',err);
  $('search-note').textContent='Municipios: consulta en línea no disponible. Departamentos, puntos poblados y figuras: índice local.';
  showLocalResults();
 }
}

async function loadDaneCenters(){
 if(centersPromise)return centersPromise;
 centersState='loading';centersPromise=(async()=>{
  const r=await fetch('data/places.json');if(!r.ok)throw Error('No se encontró data/places.json');allPlaces=await r.json();
  const depByCode=new Map(departmentRecords.map(d=>[String(d.code),d.name]));
  const munByCode=new Map(adminRecords.filter(x=>x.kind==='municipality').map(x=>[String(x.code),x]));
  const rows=allPlaces.map(t=>{
   const [name,code,municipalityCode,lon,lat,cls]=t,mun=munByCode.get(municipalityCode),dep=mun?.dept||depByCode.get(municipalityCode.slice(0,2))||'';
   return {kind:'populated',name,dept:dep,municipality:mun?.name||'',municipalityCode,code,point:[lon,lat],source:'Puntos geográficos locales',class:cls,bbox:null};
  });
  adminRecords.push(...rows);centersState='ready';rebuildSearch();redraw();return true;
 })().catch(err=>{centersState='error';console.warn('Puntos locales',err);return false});
 return centersPromise;
}

async function selectResult(r){
 if(r.kind==='populated'&&r.point){
  const [lon,lat]=r.point,dy=.075,dx=dy/Math.max(.3,Math.cos(lat*Math.PI/180));
  const bbox=[lon-dx,lat-dy,lon+dx,lat+dy];
  const label=r.class===1?'Cabecera municipal':'Centro poblado';
  selectPlace({name:r.name,kind:'populated',point:r.point,bbox,mark:r.point,
   description:`${label} · referencia puntual, sin polígono de delimitación${r.municipality?' · '+r.municipality:''}${r.dept?' · '+r.dept:''}`});return;
 }
 const desc=r.kind==='department'?'Departamento':r.kind==='municipality'?'Municipio':byId[r.layer]?.name||'Figura territorial';
 selectPlace({name:r.name,kind:r.kind,code:r.code,layer:r.layer,featureIndex:r.i,featureIndices:r.indices||[r.i],
  description:[desc,r.municipality!==r.name?r.municipality:'',r.dept].filter(Boolean).join(' · '),bbox:r.bbox,geometry:r.geometry});
}
function resultButton(r){const b=el('button');b.type='button';b.setAttribute('role','option');
 const label=r.kind==='department'?'Departamento':r.kind==='municipality'?'Municipio':r.kind==='populated'?'Centro poblado':byId[r.layer]?.short||'Figura';
 const loc=[r.municipality&&r.municipality!==r.name?r.municipality:null,r.dept].filter(Boolean).join(', ');
 b.append(el('strong',r.name),el('small',`${label} · ${loc||'Colombia'}`));b.onclick=()=>selectResult(r);return b;
}
function showLocalResults(){const q=$('search').value.trim(),out=$('search-results');out.replaceChildren();
 if(q.length<2){out.hidden=true;return}out.hidden=false;
 const matches=localMatches(q);for(const r of matches)out.append(resultButton(r));
 if(!matches.length){out.append(el('div',loadingIndex?'Cargando territorios…':
  `Sin resultados locales${adminDataState!=='ready'?' (índice de municipios no disponible)':''}. Usa «Buscar en línea».`,'result-info'))}
 if(centersState==='loading')out.append(el('div','Cargando nombres locales de cabeceras y centros poblados…','result-info'));
 if(centersState==='error')out.append(el('div','No se pudo cargar el archivo local de poblados.','result-info'));
}
async function loadIndex(){
 try{loadingIndex=true;const [res,outline,depts]=await Promise.all([
  fetch('data/territory_index.json'),fetch('data/colombia_outline.json'),fetch('data/departments.json')]);
  if(!res.ok||!depts.ok)throw Error('Índices locales incompletos');territoryIndex=await res.json();departmentRecords=await depts.json();
  if(outline.ok)countryOutline=await outline.json();
  rebuildSearch();
  await loadDaneCenters();loadAdminIndex(); // La búsqueda local de puntos funciona incluso sin el índice de polígonos.
 }catch(err){console.error(err);toast('No se pudieron cargar los archivos de nombres y territorios.',true)}
 finally{loadingIndex=false;redraw()}
}
$('search').addEventListener('input',()=>{
 showLocalResults();const q=GeoSearch.splitQuery($('search').value).name;
 if(q.length>=3&&centersState==='pending'){loadDaneCenters()}
});

$('search').addEventListener('keydown',e=>{if(e.key==='Escape')$('search-results').hidden=true;
 if(e.key==='Enter'){e.preventDefault();const first=$('search-results').querySelector('button');if(first)first.click();else searchOSM()}});
async function searchOSM(){const q=$('search').value.trim();if(q.length<2){toast('Escribe al menos dos caracteres.',true);return}
 const out=$('search-results'),serial=++searchSerial,local=localMatches(q),scope=currentScope();
 out.hidden=false;out.replaceChildren(...local.map(resultButton),el('div','Buscando otros lugares…','result-info'));
 const btn=$('search-osm');btn.disabled=true;
 try{let s=GeoSearch.clean(q+'|'+scope),results=osmCache.get(s);
  if(!results){if(Date.now()-lastOSMRequest<1300){toast('Intenta otra búsqueda dentro de un momento.',true);return}
   lastOSMRequest=Date.now();const term=scope&&!GeoSearch.clean(q).includes(GeoSearch.clean(scope))?`${q}, ${scope}, Colombia`:q;
   const endpoint=`https://nominatim.openstreetmap.org/search?format=json&countrycodes=co&limit=10&addressdetails=1&q=${encodeURIComponent(term)}`;
   results=await fetchTimed(endpoint,13000);if(osmCache.size>35)osmCache.delete(osmCache.keys().next().value);osmCache.set(s,results)
  }
  if(serial!==searchSerial)return;
  out.replaceChildren(...local.map(resultButton));
  let count=0;for(const r of results){
   const addr=r.address||{};if(scope&&GeoSearch.clean(addr.state||addr.region||'')!==GeoSearch.clean(scope))continue;
   const b=el('button');b.type='button';b.setAttribute('role','option');
   b.append(el('strong',r.name||String(r.display_name).split(',')[0]),el('small',`OSM · ${r.display_name}`));
   b.onclick=()=>{const bb=r.boundingbox?.map(Number);if(!bb||bb.some(x=>!Number.isFinite(x))){toast('OSM no devolvió una extensión válida',true);return}
     selectPlace({name:r.name||r.display_name.split(',')[0],description:r.display_name,bbox:[bb[2],bb[0],bb[3],bb[1]]})};out.append(b);count++;
  }
  if(!count&&!local.length)out.append(el('div','Sin resultados. Prueba con otro nombre o elige el encuadre en el mapa.','result-info'));
 }catch(err){if(serial===searchSerial){out.replaceChildren(...local.map(resultButton),el('div','No se pudo consultar OSM. Los resultados locales siguen disponibles.','result-info'));toast(err.message,true)}}
 finally{btn.disabled=false}
}
$('search-osm').onclick=searchOSM;
function locate(){if(!navigator.geolocation){toast('Tu navegador no ofrece ubicación GPS.',true);return}const btn=$('my-location');btn.disabled=true;navigator.geolocation.getCurrentPosition(p=>{btn.disabled=false;let lat=p.coords.latitude,lon=p.coords.longitude,acc=Math.max(p.coords.accuracy||300,5000),km=acc/1000,dlon=km/(111*Math.max(.25,Math.cos(lat*Math.PI/180))),dlat=km/111;
 selectPlace({name:'Alrededor de mi ubicación',description:`Ubicación aproximada · precisión informada ±${Math.round(p.coords.accuracy||0)} m`,bbox:[lon-dlon*2,lat-dlat*2,lon+dlon*2,lat+dlat*2],mark:[lon,lat]});toast('Tu ubicación se usa aquí y no se guarda en un servidor propio.')},e=>{btn.disabled=false;toast('No obtuvimos tu ubicación. Puedes elegir un lugar o abrir el mapa.',true)},{enableHighAccuracy:false,timeout:15000,maximumAge:60000})}
$('my-location').onclick=locate;
function pickerOpen(adjust=false){if(inPicker)return;editorView=snapshotView();inPicker=true;pickerAdjust=adjust;pickerPin=null;marker=null;baseMode='mapbiomas';baseStyle='muted';mbOpacity=1;showContext=showTowns=showMarker=true;$('feature-card').hidden=true;const dlg=$('picker-dialog');$('picker-host').append($('map-area'));dlg.showModal();setCanvasSize();if(adjust&&place)fitBounds(place.bbox);else if(pickerView){center={...pickerView.center};zoom=pickerView.zoom;marker=pickerView.marker;pickerPin=marker?[marker.x,marker.y]:null}else fitBounds([-79.5,-4.5,-66.5,13]);scheduleTowns()}
function pickerClose(){if(!inPicker)return;if(!pickerAdjust)pickerView=snapshotView();inPicker=false;restoreView(editorView);editorView=null;$('map-host').append($('map-area'));$('picker-dialog').close();setCanvasSize();redraw()}
$('open-picker').onclick=()=>pickerOpen(false);$('adjust-frame').onclick=()=>pickerOpen(true);$('close-picker').onclick=pickerClose;
$('picker-dialog').addEventListener('cancel',e=>{e.preventDefault();pickerClose()});
$('confirm-picker').onclick=()=>{const bounds=viewLonLat();const pin=pickerPin?(()=>{const a=lonlat(pickerPin[0],pickerPin[1]);return[a.lon,a.lat]})():null;const p=pickerAdjust&&place?{...place,bbox:bounds,mark:pin||(marker?(()=>{const t=lonlat(marker.x,marker.y);return[t.lon,t.lat]})():null),description:(place.description||'Zona elegida')+' · encuadre ajustado'}: {name:'Área elegida en el mapa',description:'Encuadre seleccionado manualmente',bbox:bounds,mark:pin};pickerClose();selectPlace(p)};
$('change-place').onclick=()=>goStage(1);$('back-place').onclick=()=>goStage(1);$('edit-location').onclick=()=>goStage(1);$('select-other').onclick=()=>goStage(2);$('back-layers').onclick=()=>goStage(2);
$('to-map').onclick=()=>goStage(3);
$('refresh-findings').onclick=async()=>{if(appBusy)return;await discover(false,true);toast('Cruces recalculados en el encuadre actual.');};
$('background-select').onchange=e=>{baseMode=e.target.value==='none'?'none':'mapbiomas';baseStyle=e.target.value==='mapbiomas-original'?'original':'muted';redraw()};
$('opacity-range').oninput=e=>{opacityValue=+e.target.value/100;$('opacity-output').textContent=`${e.target.value} %`;redraw()};
$('labels-toggle').onchange=e=>{showLabels=e.target.checked;redraw()};$('towns-toggle').onchange=e=>{showTowns=e.target.checked;redraw()};$('context-toggle').onchange=e=>{showContext=e.target.checked;requestContextTiles();redraw()};;
$('mb-opacity').oninput=e=>{mbOpacity=+e.target.value/100;$('mb-opacity-output').textContent=`${e.target.value} %`;redraw()};
function updateLocator(){ /* Recuadro de ubicación ahora dibujado sobre el mapa. */ }
// GeoTIFF de una sola banda RGB entrelazada y georreferencia WGS 84 / Pseudo-Mercator.
function makeTIFF(rgb,w,h,minX,maxY,pixelX,pixelY,compressed){const tags=[],enc=new TextEncoder();const tag=(id,type,val)=>tags.push({id,type,val});tag(256,4,w);tag(257,4,h);tag(258,3,[8,8,8]);tag(259,3,compressed?8:1);tag(262,3,2);tag(270,2,'GeoSelva v1.0 - MapBiomas Colombia C3 2024; datos territoriales aportados');tag(273,4,0);tag(277,3,3);tag(278,4,h);tag(279,4,rgb.length);tag(282,5,[[72,1]]);tag(283,5,[[72,1]]);tag(284,3,1);tag(296,3,2);tag(305,2,'GeoSelva v1.0');tag(33550,12,[pixelX,pixelY,0]);tag(33922,12,[0,0,0,minX,maxY,0]);tag(34735,3,[1,1,0,4,1024,0,1,1,1025,0,1,1,3072,0,1,3857,3076,0,1,9001]);tags.sort((a,b)=>a.id-b.id);
 const bytesPer={2:1,3:2,4:4,5:8,12:8};function encode(t){if(t.type===2){const b=enc.encode(t.val),a=new Uint8Array(b.length+1);a.set(b);return{bytes:a,count:a.length}}const v=Array.isArray(t.val)?t.val:[t.val],a=new Uint8Array(v.length*bytesPer[t.type]),dv=new DataView(a.buffer);let o=0;for(const x of v){if(t.type===3){dv.setUint16(o,x,true);o+=2}else if(t.type===4){dv.setUint32(o,x,true);o+=4}else if(t.type===12){dv.setFloat64(o,x,true);o+=8}else if(t.type===5){dv.setUint32(o,x[0],true);dv.setUint32(o+4,x[1],true);o+=8}}return{bytes:a,count:v.length}}
 let ptr=8+2+tags.length*12+4;for(const t of tags){const e=encode(t);t.bytes=e.bytes;t.count=e.count;if(t.bytes.length>4){ptr+=ptr%2;t.offset=ptr;ptr+=t.bytes.length}}ptr+=ptr%2;const offset=ptr,out=new Uint8Array(offset+rgb.length),dv=new DataView(out.buffer);out[0]=73;out[1]=73;dv.setUint16(2,42,true);dv.setUint32(4,8,true);dv.setUint16(8,tags.length,true);for(let i=0;i<tags.length;i++){const t=tags[i],p=10+i*12;dv.setUint16(p,t.id,true);dv.setUint16(p+2,t.type,true);dv.setUint32(p+4,t.count,true);if(t.id===273)dv.setUint32(p+8,offset,true);else if(t.bytes.length<=4)out.set(t.bytes,p+8);else{dv.setUint32(p+8,t.offset,true);out.set(t.bytes,t.offset)}}dv.setUint32(10+tags.length*12,0,true);out.set(rgb,offset);return out}
async function compressRGB(rgb){if(!('CompressionStream' in window))return {bytes:rgb,compressed:false};const a=await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();return{bytes:new Uint8Array(a),compressed:true}}
// Escritura directa de un PDF 1.7 con viewport geoespacial Adobe/ISO.
// No es un PDF ordinario con una imagen: incluye /VP, /Measure, /GCS y /GPTS.
// Esta implementación es experimental y requiere prueba de importación con Avenza.
async function makeGeospatialPDF(canvas,bounds,mapRect={x:0,y:0,w:canvas.width,h:canvas.height}){const w=canvas.width,h=canvas.height,pageW=840,pageH=pageW*h/w;const rgba=canvas.getContext('2d').getImageData(0,0,w,h).data,rgb=new Uint8Array(w*h*3);for(let i=0,j=0;i<rgba.length;i+=4){rgb[j++]=rgba[i];rgb[j++]=rgba[i+1];rgb[j++]=rgba[i+2]}const payload=await compressRGB(rgb),jpg=payload.bytes;
 const [minLon,minLat,maxLon,maxLat]=bounds,fmtv=n=>Number(n).toFixed(9).replace(/0+$/,'').replace(/\.$/,'');
 const bbox=`0 0 ${fmtv(pageW)} ${fmtv(pageH)}`, scale=pageW/w, vpbox=[mapRect.x*scale,(h-mapRect.y-mapRect.h)*scale,(mapRect.x+mapRect.w)*scale,(h-mapRect.y)*scale].map(fmtv).join(' ');
 const wkt='PROJCS["WGS 84 / Pseudo-Mercator",GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],PROJECTION["Mercator_1SP"],PARAMETER["central_meridian",0],PARAMETER["scale_factor",1],PARAMETER["false_easting",0],PARAMETER["false_northing",0],UNIT["metre",1],EXTENSION["PROJ4","+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +wktext +no_defs"],AUTHORITY["EPSG","3857"]]';
 const gpts=[minLat,minLon,maxLat,minLon,maxLat,maxLon,minLat,maxLon].map(fmtv).join(' ');
 const encoder=new TextEncoder(),blocks=[],offsets=[0];let pos=0;
 function push(x){const b=typeof x==='string'?encoder.encode(x):x;blocks.push(b);pos+=b.length}
 function obj(n,str){offsets[n]=pos;push(`${n} 0 obj\n${str}\nendobj\n`)}
 push('%PDF-1.7\n%GeoSelva\n');
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
 obj(3,`<< /Type /Page /Parent 2 0 R /MediaBox [${bbox}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R /VP [6 0 R] >>`);
 const content=`q\n${fmtv(pageW)} 0 0 ${fmtv(pageH)} 0 0 cm\n/Im0 Do\nQ\n`;
 obj(4,`<< /Length ${encoder.encode(content).length} >>\nstream\n${content}endstream`);
 offsets[5]=pos;push(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 ${payload.compressed?'/Filter /FlateDecode':''} /Length ${jpg.length} >>\nstream\n`);push(jpg);push('\nendstream\nendobj\n');
 obj(6,`<< /Type /Viewport /Name (GeoSelva) /BBox [${vpbox}] /Measure << /Type /Measure /Subtype /GEO /Bounds [0 0 0 1 1 1 1 0] /LPTS [0 0 0 1 1 1 1 0] /GPTS [${gpts}] /GCS << /Type /PROJCS /EPSG 3857 /WKT (${wkt}) >> >> >>`);
 const xref=pos;push('xref\n0 7\n0000000000 65535 f \n');for(let i=1;i<=6;i++)push(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 push(`trailer\n<< /Root 1 0 R /Size 7 >>\nstartxref\n${xref}\n%%EOF\n`);
 return new Blob(blocks,{type:'application/pdf'});
}
function saveBlob(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),45000)}
// El lienzo se reutiliza físicamente, pero cada mapa conserva su estado propio.
const mapHost=el('div');mapHost.id='map-host';mapHost.style.display='contents';$('map-area').parentElement.insertBefore(mapHost,$('map-area'));mapHost.append($('map-area'));
loadTileManifest();loadIndex();loadContextData();updateArt();
