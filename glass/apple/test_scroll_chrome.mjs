import assert from 'node:assert/strict';
import {scrollEdgeState} from './scroll-chrome.mjs';
for(const [pos,h,c,expected] of [[0,100,100,[0,0]],[-8,200,100,[0,1]],[0,200,100,[0,1]],[12,200,100,[.5,1]],[50,200,100,[1,1]],[94,200,100,[1,.25]],[110,200,100,[1,0]],[0,100.5,100,[0,0]],[1,104,100,[1/24,3/24]]]){
 const v=scrollEdgeState(pos,h,c);assert.deepEqual([v.start,v.end],expected);
}
for(const args of [[NaN,100,50],[0,-1,50],[0,100,50,0]])assert.throws(()=>scrollEdgeState(...args),RangeError);
console.log('Scroll edge state: exact boundaries, short/no overflow, overscroll and invalid input.');
