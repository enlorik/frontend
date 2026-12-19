import assert from 'node:assert/strict';
import {renderLens,createCachedCpuBackend} from './cpu-renderer.mjs';
import {glassGeometry} from './geometry.mjs';
const frame={width:320,height:200,data:new Uint8ClampedArray(320*200*4)};
for(let y=0;y<frame.height;y++)for(let x=0;x<frame.width;x++){const k=(y*frame.width+x)*4;frame.data.set([80+x%160,100+y%140,(x+y)%200+40,255],k);}
const cache=createCachedCpuBackend({maxBytes:1_000_000}),result=[];
for(const dpr of [1,2,3]){
 const shape=glassGeometry(60,32,{radius:15}).outer,rect={x:10,y:15,width:60,height:32},opts={pixelRatio:dpr,sceneScaleX:1,sceneScaleY:1};
 for(let i=0;i<5;i++){
  const r={...rect,x:rect.x+i},a=renderLens(frame,r,shape,opts),t=performance.now(),b=cache.render(frame,r,shape,opts);
  assert.deepEqual(b,a);result.push({dpr,ms:performance.now()-t});
 }
}
assert(cache.getStats().hits>=9);assert(cache.getStats().bytes<=1_000_000);
const shape=glassGeometry(40,20,{radius:10}).outer,r={x:5,y:5,width:40,height:20};
for(let i=0;i<50;i++){const o={strength:i/50};assert.deepEqual(cache.render(frame,r,shape,o),renderLens(frame,r,shape,o));}
assert(cache.getStats().pendingKeys<=32);cache.dispose();cache.dispose();assert.equal(cache.getStats().bytes,0);assert.equal(cache.getStats().entries,0);assert.throws(()=>cache.render(frame,r,shape),/disposed/);
console.log('Exact cached/uncached pixels, DPR/translation/strength keys, byte budget, one-use admission, disposal.',JSON.stringify(result));
