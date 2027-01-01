import { cityViews, regionalNames } from './customerTourViews';
export const radians = Math.PI / 180;
export const projectLatitude = latitude => -Math.log(Math.tan(Math.PI / 4 + latitude * radians / 2)) / radians;
const rasterScale=1.5;
const originY=projectLatitude(31);
const place=center=>[(center[0]-35.5)*160,(projectLatitude(center[1])-originY)*160];
const bound=(v,min,max)=>Math.min(max,Math.max(min,v));
function unpackLayer(data) {
  if (typeof data === 'string') return unpackPath(data);
  // Each box encloses complete polylines, including roads crossing grid boundaries.
  return data.map(([west,north,east,south,encoded]) => ({ west,north,east,south,path:unpackPath(encoded) }));
}

function unpackPath(encoded) {
  const bytes=atob(encoded), path=new Path2D();
  let index=0,x=0,y=0;
  function read(){let n=0,s=1,b;do{b=bytes.charCodeAt(index++);n+=(b&127)*s;s*=128;}while(b&128);return n;}
  const signed=n=>n%2?-(n+1)/2:n/2;
  while(index<bytes.length){
    const op=read();
    if(op===2){path.closePath();continue;}
    x+=signed(Math.floor(op/4));y+=signed(read());
    if(op%4) path.moveTo(x,y);
    else path.lineTo(x,y);
  }
  return path;
}
function decodeGeometry(encoded) {
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(encoded);
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function inflate(encoded){
  const bytes=decodeGeometry(encoded);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

let geometry;
const districtImports = import.meta.glob('./tour-geography/*.json', { import: 'default' });
const districtPromises = new Map();
export function loadTourGeometry() {
  geometry ??= import('./customerTourGeography').then(async ({ encodedRegion }) => {
    const region = await inflate(encodedRegion);
    const towns = region.towns.filter(point => regionalNames[point[2]])
      .map(point => [...point, regionalNames[point[2]]]);
    towns.unshift([...place(cityViews.amman.center), 'عمّان', 'Amman']);
    return {
      major: unpackPath(region.major),
      minor: unpackPath(region.minor),
      water: new Path2D(region.water),
      towns,
    };
  }).catch(error => {
    geometry = undefined;
    throw error;
  });
  return geometry;
}

export function preloadTourDistrict(code) {
  const city = code.toLowerCase();
  if (Object.hasOwn(cityViews, city)) loadDistrict(city).catch(() => {});
}

function loadDistrict(city) {
  if (districtPromises.has(city)) return districtPromises.get(city);
  const promise = districtImports['./tour-geography/' + city + '.json']().then(async district => {
    const blob = new Blob([decodeGeometry(district.geometry)]);
    const bytes = new Uint8Array(await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    let index = 0, x = 0, y = 0;
    const buildings = [];
    let path;
    let polygons = 0;
    let start = performance.now();
    function readInt() {
      let value = 0, scale = 1, byte;
      do {
        byte = bytes[index++];
        value += (byte & 127) * scale;
        scale *= 128;
      } while (byte & 128);
      return value;
    }
    function readDelta() {
      const value = readInt();
      return value % 2 ? -(value + 1) / 2 : value / 2;
    }
    while (index < bytes.length) {
      // Bound path complexity and yield between batches during map startup.
      if (polygons++ % 128 === 0) {
        if (performance.now() - start > 6) {
          if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
          else await new Promise(resolve => setTimeout(resolve, 0));
          start = performance.now();
        }
        path = new Path2D();
        buildings.push(path);
      }
      const count = readInt();
      for (let point = 0; point < count; point++) {
        x += readDelta();
        y += readDelta();
        if (point === 0) path.moveTo(x / 2, y / 2);
        else path.lineTo(x / 2, y / 2);
      }
      path.closePath();
    }
    return {
      buildings, south: district.south ?? 730, names: district.names, labels: district.labels,
      paths: Object.fromEntries(['park', 'water', 'coast', 'roads', 'avenues']
        .map(key => [key, unpackLayer(district[key])])),
    };
  }).catch(error => {
    districtPromises.delete(city);
    throw error;
  });
  districtPromises.set(city, promise);
  return promise;
}

export async function createTourPainter(scene, canvas, camera, getLanguage, isActive = () => true) {
  const ctx = canvas.getContext('2d');
  const mapFont = getComputedStyle(scene).fontFamily;
  const overview = await loadTourGeometry();
  const districts = new Map();
  const pending = new Set();
  const cities = Object.entries(cityViews).map(([city, view]) => ({
    city, point: place(view.center), ratio: view.ratio,
  }));
  let palette, paintTheme, tiles = {};
  function prepareDistrict(city) {
    if (pending.has(city)) return;
    pending.add(city);
    loadDistrict(city).then(district => {
      districts.set(city, district);
      paint();
    }).catch(() => {});
  }
  const tr = pair => pair[getLanguage() === 'ar' ? 0 : 1];
  function refreshColors() {
    const style = getComputedStyle(scene);
    const theme = style.getPropertyValue('--tour-map');
    if (theme === paintTheme) return;
    paintTheme = theme;
    palette = Object.fromEntries(['map','water','park','street','route','soft','building','building-edge','street-edge'].map(key => [key, style.getPropertyValue('--tour-' + key).trim()]));
    tiles = {};
  }
  function drawDistrict(brush,city,view){
    const { paths, buildings } = districts.get(city);
    brush.lineCap='round';brush.lineJoin='round';
    for(const key of ['park','water']){brush.fillStyle=palette[key];brush.fill(paths[key]);}
    brush.fillStyle=palette.building;for (const path of buildings) brush.fill(path);brush.lineWidth=.32;brush.strokeStyle=palette['building-edge'];for (const path of buildings) brush.stroke(path);
    brush.strokeStyle=palette.water;brush.lineWidth=2;brush.stroke(paths.coast);
    for(const [key,width,edge] of [['roads',1.35,.48],['avenues',2.5,.7]]){
      const layer = paths[key];
      const roads = Array.isArray(layer) ? new Path2D() : layer;
      if (Array.isArray(layer)) {
        for (const part of layer) {
          if (view && (part.east < view.left || part.west > view.right ||
              part.south < view.top || part.north > view.bottom)) continue;
          roads.addPath(part.path);
        }
      }
      brush.strokeStyle=palette['street-edge'];brush.lineWidth=width+edge;brush.stroke(roads);
      brush.strokeStyle=palette[key==='roads'?'street':'route'];brush.lineWidth=width;brush.stroke(roads);
    }
  }
  function makeTile(city,height){
    // Keep the animation buffer within the original pixel budget for taller districts.
    const scale=Math.min(rasterScale,Math.sqrt(840/height)*rasterScale);
    const tile=document.createElement('canvas');tile.width=Math.round(1680*scale);tile.height=Math.round(height*scale);
    const brush=tile.getContext('2d');brush.scale(tile.width/1680,tile.height/height);brush.translate(290,110);drawDistrict(brush,city);return tile;
  }
  let lastFrame;
  function paint(){
    if (!isActive() || !scene.clientWidth) return;
    refreshColors();
    const w=scene.clientWidth,h=scene.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
    const size=[Math.round(w*dpr),Math.round(h*dpr)];
    const center=camera.getCenter(),s=512*2**camera.getZoom()/(360*160);
    // Home camera events, layout and pin selection can request the same still frame.
    const frame = camera.deferDistricts || camera.isEasing() ? null
      : [w,h,dpr,center.lng,center.lat,s,paintTheme,getLanguage(),districts.size];
    if (frame && lastFrame && frame.every((value,i) => value === lastFrame[i])
        && canvas.width === size[0] && canvas.height === size[1]) return;
    lastFrame = frame;
    if(canvas.width!==size[0]||canvas.height!==size[1]){canvas.width=size[0];canvas.height=size[1];}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);

    const [cx,cy]=place([center.lng,center.lat]);
    const tx=w/2-cx*s,ty=h/2-cy*s;
    ctx.save();ctx.translate(tx,ty);ctx.scale(s,s);
    ctx.fillStyle=palette.water;ctx.fill(overview.water);
    ctx.lineJoin='round';ctx.lineCap='round';
    let cityDistance=Infinity;
    for(const {point:[x,y]} of cities) cityDistance=Math.min(cityDistance,Math.hypot(x-cx,y-cy));
    const roadOpacity=1-bound((s-12)/13,0,1)*bound((26-cityDistance)/12,0,1);
    if (roadOpacity > 0) {
      ctx.globalAlpha=roadOpacity;
      ctx.strokeStyle=palette.street;ctx.lineWidth=1.05/s;ctx.stroke(overview.minor);
      ctx.strokeStyle=palette.route;ctx.lineWidth=1.9/s;ctx.stroke(overview.major);
    }
    ctx.restore();
    function label(x,y,text,px){
      ctx.font='600 '+px+'px '+mapFont;ctx.textAlign='center';
      ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle=palette.map;ctx.fillStyle=palette.soft;
      ctx.strokeText(text,x,y);ctx.fillText(text,x,y);
    }
    const occupied=[];
    if(s<16){
      ctx.globalAlpha=bound((16-s)/6,0,1);
      for(const [x,y,ar,en] of overview.towns){
        const px=tx+x*s,py=ty+y*s;
        if(px<0||py<0||px>w||py>h||occupied.some(([ox,oy])=>Math.abs(px-ox)<72&&Math.abs(py-oy)<23))continue;
        label(px,py,tr([ar,en]),13);occupied.push([px,py]);
      }
      ctx.globalAlpha=1;
    }
    for(const {city,point:[x,y],ratio} of cities){
      const z=s*160/ratio;
      const left=tx+x*s-550*z,top=ty+y*s-310*z;
      const south=districts.get(city)?.south ?? 1120;
      if(z<.075||left-290*z>w||top-110*z>h||left+1390*z<0||top+south*z<0)continue;
      const district = districts.get(city);
      // Search flights cross several districts. Decode only the destination.
      if (!district) {
        if (!camera.deferDistricts || !camera.isEasing()) prepareDistrict(city);
        continue;
      }
      ctx.save();
      ctx.globalAlpha=bound((z-.075)/.23,0,1);
      if(z>1&&!camera.isEasing()){
        ctx.save();ctx.translate(left,top);ctx.scale(z,z);drawDistrict(ctx,city,{
          left:-left/z-2, right:(w-left)/z+2, top:-top/z-2, bottom:(h-top)/z+2,
        });ctx.restore();
      }else ctx.drawImage(tiles[city]||=makeTile(city,south+110),left-290*z,top-110*z,1680*z,(south+110)*z);
      ctx.globalAlpha=bound((z-.30)/.38,0,1);
      if(z>1){
        const visibleNames=[];
        for(const [lx,ly,ar,en] of district.names){
          const sx=left+lx*z,sy=top+ly*z,name=tr([ar,en]);
          if(name.length>31||sx<42||sx>w-42||sy<18||sy>h-20||visibleNames.some(([x,y])=>Math.abs(x-sx)<125&&Math.abs(y-sy)<53))continue;
          if(district.labels.some(([x,y])=>Math.abs(x-lx)*z<100&&Math.abs(y-ly)*z<31))continue;
          visibleNames.push([sx,sy]);ctx.save();ctx.globalAlpha=.91;label(sx,sy,name,12);ctx.restore();if(visibleNames.length===16)break;
        }
      }
      for(const [lx,ly,ar,en] of district.labels) label(left+lx*z,top+ly*z,tr([ar,en]),bound(18*z,12,24));
      ctx.restore();
    }
  }
  return paint;
}
