import assert from 'node:assert/strict';
import {touchColor,contrastRatio,luminance} from './optics.mjs';
import {createMaterial} from './presets.mjs';
const recipes=[createMaterial('regular'),createMaterial('clear',{tintLight:[18,27,42],inkLight:[255,255,255]}),createMaterial('regular',{tintDark:[115,115,115],inkDark:[255,255,255]})];
for(const recipe of recipes)for(const mode of ['Light','Dark']){
 const tint=recipe['tint'+mode],ink=recipe['ink'+mode],touch=touchColor(tint,ink),light=luminance(tint)>luminance(ink);
 assert(contrastRatio(touch,ink)>=4.6);
 for(let t=0;t<=1;t+=.05){
  const rgb=tint.map((c,i)=>Math.round(c+(touch[i]-c)*t));assert(contrastRatio(rgb,ink)>=4.5);
 }
 if(light)assert.deepEqual(touch,[255,255,255]);
}
console.log('Touch color endpoint and all intermediate palette blends pass contrast bounds.');
