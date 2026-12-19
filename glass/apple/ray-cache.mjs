import {sampleOpticalRay} from './optical-profile.mjs';
// Exact doubles preserve the reference arithmetic. Admit only repeated shapes;
// an animated resize cannot fill the budget with one-use maps.
const FIELDS=6, BYTES=FIELDS*Float64Array.BYTES_PER_ELEMENT;
export function createRayCache({maxBytes=8*1024*1024}={}){
 if(!Number.isSafeInteger(maxBytes)||maxBytes<0||maxBytes>64*1024*1024)throw new RangeError('Invalid ray map budget');
 const maps=new Map(),seen=new Set();let bytes=0,hits=0,misses=0,builds=0,bypasses=0,disposed=false;
 function get(state){
  if(disposed)throw new Error('Ray cache disposed');
  const {w,h,cssWidth,cssHeight,outputScaleX,outputScaleY,shape,ray}=state;
  const key=JSON.stringify([w,h,cssWidth,cssHeight,outputScaleX,outputScaleY,shape.width,shape.height,shape.radius,ray.bevel,ray.ior,ray.strength,ray.profile]);
  if(maps.has(key)){const map=maps.get(key);maps.delete(key);maps.set(key,map);hits++;return map;}
  misses++;
  const cost=w*h*BYTES;if(!Number.isSafeInteger(cost)||cost>maxBytes){bypasses++;return null;}
  if(!seen.has(key)){seen.add(key);if(seen.size>32)seen.delete(seen.values().next().value);return null;}
  seen.delete(key);
  while(bytes+cost>maxBytes&&maps.size){const k=maps.keys().next().value;bytes-=maps.get(k).byteLength;maps.delete(k);}
  const map=new Float64Array(w*h*FIELDS);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const q=sampleOpticalRay(shape,(x+.5)/outputScaleX-cssWidth/2,(y+.5)/outputScaleY-cssHeight/2,ray);
   const k=(y*w+x)*FIELDS;map[k]=q.d;map[k+1]=q.nx;map[k+2]=q.ny;map[k+3]=q.dx;map[k+4]=q.dy;map[k+5]=q.fresnel;
  }
  maps.set(key,map);bytes+=map.byteLength;builds++;return map;
 }
 return {get,stats:()=>({entries:maps.size,bytes,hits,misses,builds,bypasses,pendingKeys:seen.size,disposed}),dispose(){if(disposed)return;disposed=true;maps.clear();seen.clear();bytes=0;}};
}
export function rayAt(map,index){const k=index*FIELDS;return {d:map[k],nx:map[k+1],ny:map[k+2],dx:map[k+3],dy:map[k+4],fresnel:map[k+5]};}
