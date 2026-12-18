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
// Fractional, tiny, capsule, circle and square cases must remain bounded.
for(const [w,h,r,t] of [[.25,.4,.12,.1],[.1,.1,10,2],[63.6,25.4,12.7,1.3],[21.5,21.5,10.75,.7],[2.25,8.5,0,.4],[320.25,48.5,5.75,.25]]){
 const g=glassGeometry(w,h,{radius:r,thickness:t}),R=g.outer.radius,T=g.thickness;
 assert(g.inner.width>0&&g.inner.height>0&&T>0);
 for(const a of [0,.001,.1,.4,.8,Math.PI/2-.001,Math.PI/2]){
  const x=w/2-R+R*Math.cos(a),y=h/2-R+R*Math.sin(a),q=boundary(g.outer,x,y);
  near(q.distance,0);near(Math.hypot(...q.normal),1);
  if(R>0){
   near(q.normal[0],Math.cos(a));near(q.normal[1],Math.sin(a));
   near(boundary(g.inner,x-q.normal[0]*T/2,y-q.normal[1]*T/2).distance,T/2);
  }
  for(const [sx,sy] of [[-1,1],[1,-1],[-1,-1]]){
   const reflected=boundary(g.outer,sx*x,sy*y);
   near(reflected.distance,q.distance);near(Math.hypot(...reflected.normal),1);
   if(x!==0&&y!==0&&R>0){near(reflected.normal[0],sx*q.normal[0]);near(reflected.normal[1],sy*q.normal[1]);}
  }
 }
 if(R>0&&w/2>R&&h/2>R){
  for(const [x,y,a,b] of [[w/2,h/2-R,0,1],[w/2-R,h/2,1,0]]){
   const eps=Math.min(1e-5,R*1e-3);
   const p=boundary(g.outer,x-a*eps,y-b*eps),q=boundary(g.outer,x+a*eps,y+b*eps);
   assert(Math.hypot(p.normal[0]-q.normal[0],p.normal[1]-q.normal[1])<.001);
  }
 }
}
assert.equal(insetRadius(36,13.5),22.5);
assert.throws(()=>glassGeometry(0,20));assert.throws(()=>glassGeometry(100,50,{thickness:0}));
console.log('Concentric geometry: all invariants passed');

// Run independent optical checks in the existing geometry CI step.
await import('./test_optical_fixtures.mjs');
await import('./test_presets.mjs');

await import('./test_profiles.mjs');

await import('./test_rim.mjs');

await import('./test_appearance.mjs');

await import('./test_media_policy.mjs');

await import('./test_accessibility.mjs');
