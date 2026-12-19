import assert from 'node:assert/strict';
import {springStep, motionRecipe} from './motion.mjs';
let s = {progress:0,velocity:0};
for (let n=0;n<150;n++) {
 const target = n < 7 || n >= 14 ? 1 : 0;
 s = springStep(s,target,[.005,.016,.063,.12][n%4]);
 assert(s.progress>=0 && s.progress<=1 && Number.isFinite(s.velocity));
}
assert.deepEqual(s,{progress:1,velocity:0});
assert.deepEqual(springStep(s,0,500),{progress:0,velocity:0});
s={progress:0,velocity:0};
for(let i=0;i<100;i++){const p=s.progress;s=springStep(s,1,.016);assert(s.progress>=p);}
assert.equal(s.progress,1);
const a=springStep({progress:.23,velocity:.4},1,.04);
const b=springStep(springStep({progress:.23,velocity:.4},1,.02),1,.02);
assert(Math.abs(a.progress-b.progress)<1e-12 && Math.abs(a.velocity-b.velocity)<1e-12);
assert.deepEqual(motionRecipe(0),{width:166,height:52,radius:25,strength:.65});
for(let i=0;i<=100;i++){const r=motionRecipe(i/100);assert(r.radius<=Math.min(r.width,r.height)/2&&r.strength>=.65&&r.strength<=1.201);}
assert.throws(()=>springStep({progress:-1,velocity:0},1,.1),RangeError);
assert.throws(()=>springStep({progress:0,velocity:0},.5,.1),RangeError);
assert.throws(()=>motionRecipe(NaN),RangeError);
console.log('Motion: bounded reversal, cadence invariance, exact endpoints, long suspension, shared radius/strength.');
