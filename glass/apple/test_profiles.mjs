import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {glassGeometry,boundary} from './geometry.mjs';
import {lensSample,renderLens} from './optics.mjs';
import {createMaterial} from './presets.mjs';

const profiles=['legacy','smooth'],near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<=tol,`${a} != ${b}`);
const magnitude=q=>Math.hypot(q.dx,q.dy);
const report={};
for(const profile of profiles){
 let maxShiftPerBevel=0;
 for(const [w,h,r] of [[100,60,18],[63.6,25.4,12.7],[20,20,10],[.25,.4,.12],[100,60,0]]){
  const shape=glassGeometry(w,h,{radius:r}).outer;
  for(const bevel of [Math.min(w,h)*.17,Math.min(w,h)*2]){
   for(const ior of [1,1.45,2.5])for(const strength of [0,1,2]){
    const options={bevel,ior,strength,profile},effective=Math.min(bevel,w/2,h/2);
    near(magnitude(lensSample(shape,0,0,options)),0);
    for(let i=0;i<=24;i++)for(let j=0;j<=12;j++){
     const x=w/2*i/24,y=h/2*j/12,q=lensSample(shape,x,y,options);
     for(const v of Object.values(q))assert(Number.isFinite(v));
     assert(q.fresnel>=0&&q.fresnel<=1);
     assert(magnitude(q)<=4*effective+1e-10);
     maxShiftPerBevel=Math.max(maxShiftPerBevel,magnitude(q)/effective);
     if(ior===1||strength===0)near(magnitude(q),0);
     if(x&&y){
      const mx=lensSample(shape,-x,y,options),my=lensSample(shape,x,-y,options);
      near(q.dx,-mx.dx);near(q.dy,mx.dy);near(q.dx,my.dx);near(q.dy,-my.dy);
      near(q.fresnel,mx.fresnel);near(q.fresnel,my.fresnel);
     }
    }
   }
  }
  if(r>0&&w/2>r&&h/2>r){
   for(const [x,y,a,b] of [[w/2,h/2-r,0,1],[w/2-r,h/2,1,0]]){
    const eps=Math.min(1e-5,r*1e-3),options={bevel:Math.min(w,h)*.17,profile};
    const p=lensSample(shape,x-a*eps,y-b*eps,options),q=lensSample(shape,x+a*eps,y+b*eps,options);
    assert(Math.hypot(p.dx-q.dx,p.dy-q.dy)<.001,'no displacement seam at tangent join');
   }
  }
 }
 const shape=glassGeometry(100,60,{radius:18}).outer,bevel=10,eps=.001;
 const shift=t=>magnitude(lensSample(shape,50-bevel+bevel*t,0,{bevel,profile}));
 const samples=Array.from({length:101},(_,i)=>shift(i/100));
 for(let i=1;i<samples.length;i++)assert(samples[i]>=samples[i-1]-1e-10);
 const onsetSlope=(shift(eps)-shift(0))/(eps*bevel),rimSlope=(shift(1)-shift(1-eps))/(eps*bevel);
 if(profile==='smooth'){assert(onsetSlope<.001);assert(rimSlope<.02);}
 report[profile]={maxShiftPerBevel,onsetSlope,rimSlope,peakShift:shift(1),meanShift:samples.reduce((a,b)=>a+b,0)/samples.length,samples};
}
near(report.legacy.peakShift,report.smooth.peakShift);
assert(report.smooth.onsetSlope<report.legacy.onsetSlope/100);
assert(report.smooth.rimSlope<report.legacy.rimSlope/100);
const shape=glassGeometry(100,60,{radius:18}).outer;
for(const bevel of [0,-1,NaN,Infinity])assert.throws(()=>lensSample(shape,0,0,{bevel}));
assert.throws(()=>lensSample(shape,NaN,0));
assert.throws(()=>lensSample({...shape,radius:100},0,0));
assert.throws(()=>lensSample(shape,0,0,{profile:'other'}));

// Multiple spatial frequencies and phases: change in transmitted samples is
// not an error metric; periodic grids can alias with a particular offset.
const rect={x:24,y:16,width:96,height:64},fixtureShape=glassGeometry(96,64,{radius:20}).outer;
for(const profile of profiles){
 const metrics=[];
 const material=createMaterial('regular',{profile,rimProfile:'legacy'});
 for(const step of [3,4,7])for(const phase of [0,1,2]){
  const width=144,height=96,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const v=(Math.floor((x+phase)/step)+Math.floor((y+phase)/step))%2?240:12;
   data.set([v,v,v,255],(y*width+x)*4);
  }
  const frame={width,height,data},on=renderLens(frame,rect,fixtureShape,{material}),off=renderLens(frame,rect,fixtureShape,{material,strength:0});
  let edgeSum=0,edgeCount=0,centerSum=0;
  for(let y=0;y<on.height;y++)for(let x=0;x<on.width;x++){
   const d=boundary(fixtureShape,x+.5-on.width/2,y+.5-on.height/2).distance,k=(y*on.width+x)*4;
   assert.equal(on.pixels[k+3],off.pixels[k+3]);
   const delta=[0,1,2].reduce((sum,c)=>sum+Math.abs(on.pixels[k+c]-off.pixels[k+c]),0);
   if(d<=-14)centerSum+=delta;
   else if(d<=-.5){edgeSum+=delta;edgeCount++;}
  }
  assert.equal(centerSum,0);assert(edgeSum>0);assert(on.minimumContrast>=4.5);
  metrics.push({step,phase,edgeMAE:edgeSum/(3*edgeCount),centerSum,minimumContrast:on.minimumContrast});
 }
 report[profile].fixtures=metrics;
}
console.log('Edge profile comparison:',JSON.stringify(Object.fromEntries(profiles.map(p=>[p,{...report[p],samples:undefined}]))));
if(process.env.GLASS_GEOMETRY_OUT){
 const out=process.env.GLASS_GEOMETRY_OUT;mkdirSync(out,{recursive:true});
 writeFileSync(join(out,'edge-profiles.json'),JSON.stringify({commit:process.env.GITHUB_SHA??null,node:process.version,report},null,2)+'\n');
}
