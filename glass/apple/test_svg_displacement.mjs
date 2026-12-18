import assert from 'node:assert/strict';
import {buildDisplacementMap} from './svg-displacement.mjs';
import {lensSample} from './optical-profile.mjs';
for(const shape of [{width:160,height:64,radius:20},{width:64,height:64,radius:32},{width:80.25,height:45.75,radius:0}]){
 for(const pixelRatio of [1,2,3]){
  const m=buildDisplacementMap(shape,{pixelRatio});
  let error=0,edge=0;
  for(let y=0;y<m.height;y++)for(let x=0;x<m.width;x++){
   const k=(y*m.width+x)*4,q=lensSample(shape,(x+.5)*shape.width/m.width-shape.width/2,(y+.5)*shape.height/m.height-shape.height/2,m.ray);
   const dx=(m.data[k]-128)*m.scale/255,dy=(m.data[k+1]-128)*m.scale/255;
   if(q.d>0){assert.equal(dx,0);assert.equal(dy,0);continue;}
   error=Math.max(error,Math.abs(dx-q.dx),Math.abs(dy-q.dy));edge=Math.max(edge,Math.hypot(dx,dy));
  }
  assert(error<=m.scale/510+1e-8);assert(edge>0);
  const k=(Math.floor(m.height/2)*m.width+Math.floor(m.width/2))*4;assert.equal(m.data[k],128);assert.equal(m.data[k+1],128);
  assert(buildDisplacementMap(shape,{strength:0,pixelRatio}).data.every((v,i)=>v===(i%4===3?255:128)));
  console.log({shape,pixelRatio,scale:m.scale,maxQuantizationError:error,maxEncodedShift:edge});
 }
}
