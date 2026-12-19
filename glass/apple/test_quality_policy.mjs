import assert from 'node:assert/strict';
import {chooseGlassQuality} from './quality-policy.mjs';
function row(mode,p95=10,droppedRatio=0,verified=true){return {mode,verified,workloads:Object.fromEntries(['scroll','resize','interaction'].map(k=>[k,{update:{p95},droppedRatio}]))};}
assert.equal(chooseGlassQuality([row('webgl'),row('cpu'),row('blur'),row('solid')]).mode,'webgl');
assert.equal(chooseGlassQuality([row('webgl',10,0,false),row('cpu',20),row('blur')]).mode,'blur');
assert.equal(chooseGlassQuality([row('webgl',10,.2),row('cpu',20),row('blur',17),row('solid',18)]).withinBudget,false);
assert.equal(chooseGlassQuality([row('webgl')],{forceSolid:true}).mode,'solid');
assert.equal(chooseGlassQuality([]).mode,'solid');assert.throws(()=>chooseGlassQuality([row('blur'),row('blur')]),TypeError);
console.log('Quality policy: measured workload, verified backend, frame drops, preference and unknown-workload fallback.');
