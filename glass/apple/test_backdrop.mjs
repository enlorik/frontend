import assert from 'node:assert/strict';
import {resolveBackdropAppearance,supportsBackdropBlur} from './backdrop.mjs';
import {contrastRatio} from './appearance.mjs';
import {createMaterial} from './presets.mjs';
assert.equal(supportsBackdropBlur(),false);
for(const material of ['regular','clear','opaque',createMaterial('regular',{tintLight:[120,120,120],inkLight:[0,0,0],tintDark:[117,117,117],inkDark:[255,255,255]})]){
 for(const mode of ['light','dark']){
  const p=resolveBackdropAppearance(material,mode);
  const target=Math.min(5.2,contrastRatio(p.tint,p.ink));
  assert(p.alpha>=.56&&p.alpha<=1);
  for(const r of [0,64,128,192,255])for(const g of [0,64,128,192,255])for(const b of [0,64,128,192,255]){
   const bg=[r,g,b].map((v,i)=>v*(1-p.alpha)+p.tint[i]*p.alpha);
   assert(contrastRatio(bg,p.ink)>=target-1e-8);
   for(const a of [0,.10,.187]){
    const touch=bg.map((v,i)=>v*(1-a)+p.touch[i]*a);
    assert(contrastRatio(touch,p.ink)>=4.6-1e-8);
   }
  }
  console.log(mode,p.alpha,target,p.blur);
 }
}
assert.throws(()=>resolveBackdropAppearance('regular','auto'),RangeError);
console.log('Backdrop preference policy bounds worst-case sRGB and press over unknown DOM without reading pixels.');
