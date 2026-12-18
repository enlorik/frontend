import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {glassGeometry,boundary} from './geometry.mjs';
import {lensSample,renderLens,luminance} from './optics.mjs';

// Browser-independent, synthetic scenes. No reference raster enters the tests.
// A frame has the same width/height/data contract as ImageData.
function scene(width,height,paint){
 const data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)
  data.set([...paint(x,y),255],(y*width+x)*4);
 return {width,height,data};
}
const rect={x:24,y:16,width:96,height:64};
const shape=glassGeometry(rect.width,rect.height,{radius:20}).outer;
const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<=tol,`${a} != ${b}`);
const pixel=(out,x,y)=>Array.from(out.pixels.slice((y*out.width+x)*4,(y*out.width+x)*4+4));
const center=[48,32];
const fixtures={
 flat:scene(144,96,()=>[168,187,209]),
 ramp:scene(144,96,(x,y)=>[Math.round(x/143*255),Math.round(y/95*255),120]),
 grid:scene(144,96,(x,y)=>(Math.floor(x/4)+Math.floor(y/4))%2?[240,240,240]:[12,12,12]),
 mixed:scene(144,96,(x,y)=>(x<34||x>94)?[25,33,48]:[230,242,250]),
};
function compare(a,b){
 let edge=0,interior=0,edgeCount=0,interiorCount=0;
 for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
  const d=boundary(shape,x+.5-a.width/2,y+.5-a.height/2).distance;
  const p=pixel(a,x,y),q=pixel(b,x,y);
  const delta=p.slice(0,3).reduce((sum,v,i)=>sum+Math.abs(v-q[i]),0);
  assert.equal(p[3],q[3],'refraction strength cannot change surface coverage');
  if(d<=-14){interior+=delta;interiorCount++;}
  else if(d<=-.5){edge+=delta;edgeCount++;}
 }
 return {edgeMAE:edge/(3*edgeCount),interiorMAE:interior/(3*interiorCount)};
}
const report={};
for(const [name,frame] of Object.entries(fixtures)){
 const on=renderLens(frame,rect,shape,{strength:1});
 const off=renderLens(frame,rect,shape,{strength:0});
 assert.equal(on.width,rect.width);assert.equal(on.height,rect.height);
 assert.equal(pixel(on,0,0)[3],0,'outside corner must be transparent');
 assert.equal(pixel(on,...center)[3],255,'center must be opaque in the optical canvas');
 assert.deepEqual(pixel(on,...center),pixel(off,...center),'center must not be displaced');
 assert(on.minimumContrast>=4.5,'interior contrast target, not a full WCAG audit');
 const delta=compare(on,off);
 near(delta.interiorMAE,0);
 if(name==='flat')near(delta.edgeMAE,0);
 else assert(delta.edgeMAE>0,`${name} must bend nonuniform scene pixels`);
 report[name]={...delta,appearance:on.mode,minimumInteriorContrast:on.minimumContrast};
}
for(const [x,y] of [[47,0],[44,23],[36,27],[0,31],[0,0]]){
 const q=lensSample(shape,x,y),mx=lensSample(shape,-x,y),my=lensSample(shape,x,-y);
 near(q.dx,-mx.dx);near(q.dy,mx.dy);near(q.dx,my.dx);near(q.dy,-my.dy);
 near(q.fresnel,mx.fresnel);near(q.fresnel,my.fresnel);
 assert(Number.isFinite(q.dx)&&Number.isFinite(q.dy));
}
const c=lensSample(shape,0,0);
near(c.dx,0);near(c.dy,0);
assert(lensSample(shape,47,0).fresnel>c.fresnel,'reflection increases near edge');
near(luminance([0,0,0]),0);near(luminance([255,255,255]),1);
const reduced=renderLens(fixtures.grid,rect,shape,{reduced:true});
const reducedOff=renderLens(fixtures.grid,rect,shape,{strength:0,reduced:true});
assert.deepEqual(reduced.pixels,reducedOff.pixels);
console.log('Optical fixture metrics (CSS px, synthetic scenes):');
console.log(JSON.stringify(report,null,2));

if(process.env.GLASS_GEOMETRY_OUT){
 const out=process.env.GLASS_GEOMETRY_OUT;
 mkdirSync(out,{recursive:true});
 writeFileSync(join(out,'optical-fixtures.json'),JSON.stringify({
  node:process.version,platform:process.platform,commit:process.env.GITHUB_SHA??null,
  scene:{width:144,height:96,rect,radius:shape.radius},
  metrics:report
 },null,2)+'\n');
}
