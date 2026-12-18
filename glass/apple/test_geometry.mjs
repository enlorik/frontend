import assert from 'node:assert/strict';
import {glassGeometry,boundary,sampleRim,insetRadius} from './geometry.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
for(const [w,h,r,t] of [[320,180,32,1.5],[240,60,30,2],[60,60,30,1],[9,5,50,10],[100,80,0,1]]){
 const g=glassGeometry(w,h,{radius:r,thickness:t});const R=g.outer.radius,T=g.thickness;
 near(g.outer.width-g.inner.width,2*T);near(g.outer.height-g.inner.height,2*T);
 near(g.inner.radius,Math.max(0,R-T));
 for(const a of [0,.001,.1,.4,.8,Math.PI/2-.001,Math.PI/2]){
  const x=w/2-R+R*Math.cos(a),y=h/2-R+R*Math.sin(a);
  near(boundary(g.outer,x,y).distance,0);
  if(R>0){const nx=Math.cos(a),ny=Math.sin(a);const s=sampleRim(g,x-nx*T/2,y-ny*T/2);near(s.outerDistance,-T/2);near(s.innerDistance,T/2);assert.ok(s.inRim);near(s.normal[0],nx);near(s.normal[1],ny);}
 }
 if(R>0){const edge=boundary(g.outer,w/2,h/2-R-.0001),arc=boundary(g.outer,w/2,h/2-R+.0001);assert.ok(Math.hypot(edge.normal[0]-arc.normal[0],edge.normal[1]-arc.normal[1])<.001);}
}
assert.equal(insetRadius(36,13.5),22.5);
assert.throws(()=>glassGeometry(0,20));assert.throws(()=>glassGeometry(100,50,{thickness:0}));
console.log('Concentric geometry: all invariants passed');

// Run independent optical checks in the existing geometry CI step.
await import('./test_optical_fixtures.mjs');
await import('./test_presets.mjs');
