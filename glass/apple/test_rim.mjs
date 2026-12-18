import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {boundary,glassGeometry} from './geometry.mjs';
import {rimLighting,lensSample,renderLens} from './optics.mjs';
import {createMaterial} from './presets.mjs';

const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<=tol,`${a} != ${b}`);
const report={analytic:[],raster:[]};
for(const thickness of [.1,.75,1.5,3,8]){
 const shape=glassGeometry(100,60,{radius:18,thickness}).outer;
 const angle=Math.PI/4,nx=-Math.cos(angle),ny=-Math.sin(angle);
 const eps=thickness/10000,coeff=d=>rimLighting(d,nx,ny,thickness,-.55,-.83,.12,1);
 const peak=coeff(-.5*thickness);
 near(peak.envelope,1);
 assert(peak.spec>peak.shade);
 near(coeff(-1.5*thickness).envelope,0);near(coeff(.5*thickness).envelope,0);
 assert(coeff(-1.5*thickness+eps).envelope/eps<.1);
 assert(coeff(.5*thickness-eps).envelope/eps<.1);
 const steps=Array.from({length:401},(_,i)=>({d:(i/200-.5)*-thickness,q:coeff((i/200-.5)*-thickness)}));
 const half=steps.filter(s=>s.q.envelope>=.5);
 const halfWidth=half[0].d-half.at(-1).d;
 assert(halfWidth>thickness&&halfWidth<1.12*thickness);
 const dark=rimLighting(-.5*thickness,-nx,-ny,thickness,-.55,-.83,.12,1);
 assert(peak.spec>dark.spec*3&&dark.shade>.1&&peak.shade===0);
 for(const d of [-.25*thickness,-.5*thickness,-thickness]){
  const t=shape.height/2-shape.radius;
  const p=lensSample(shape,shape.width/2+d,t-1e-5),q=lensSample(shape,shape.width/2+d,t+1e-5);
  const a=rimLighting(p.d,p.nx,p.ny,thickness,-.55,-.83,p.fresnel,1);
  const b=rimLighting(q.d,q.nx,q.ny,thickness,-.55,-.83,q.fresnel,1);
  assert(Math.abs(a.spec-b.spec)<1e-5&&Math.abs(a.shade-b.shade)<1e-5);
 }
 for(const light of [[-1,-1],[0,0],[1,1]])for(const fresnel of [0,.5,1]){
  const q=rimLighting(-.5*thickness,nx,ny,thickness,...light,fresnel,1.5);
  assert(q.spec>=0&&q.spec<=.78&&q.shade>=0&&q.shade<=.20);
 }
 report.analytic.push({thickness,fwhm:halfWidth,peakSpec:peak.spec,oppositeSpec:dark.spec,oppositeShade:dark.shade});
}
const width=144,height=96,rect={x:24,y:16,width:96,height:64};
for(const rgb of [[205,215,230],[28,44,74],[64,140,188]])for(const radius of [18,32]){
 const data=new Uint8ClampedArray(width*height*4);
 for(let i=0;i<width*height;i++)data.set([...rgb,255],i*4);
 const frame={width,height,data},shape=glassGeometry(rect.width,rect.height,{radius,thickness:1.5}).outer;
 const off=renderLens(frame,rect,shape,{material:createMaterial('clear',{reflection:0})});
 for(const rimProfile of ['legacy','single']){
  const on=renderLens(frame,rect,shape,{material:createMaterial('clear',{rimProfile})});
  let centerDiff=0,edgeDiff=0,edgePixels=0,clipped=0,peakPositive=0,peakNegative=0;
  const sideProfile=[];
  for(let y=0;y<on.height;y++)for(let x=0;x<on.width;x++){
   const d=boundary(shape,x+.5-on.width/2,y+.5-on.height/2).distance,k=(y*on.width+x)*4;
   assert.equal(on.pixels[k+3],off.pixels[k+3]);
   if(!on.pixels[k+3])continue;
   const delta=[0,1,2].map(c=>on.pixels[k+c]-off.pixels[k+c]);
   if(d<=-5)centerDiff+=delta.reduce((a,b)=>a+Math.abs(b),0);
   else{edgeDiff+=delta.reduce((a,b)=>a+Math.abs(b),0);edgePixels++;clipped+=on.pixels[k]===255&&on.pixels[k+1]===255&&on.pixels[k+2]===255?1:0;peakPositive=Math.max(peakPositive,...delta);peakNegative=Math.min(peakNegative,...delta);}
   if(x===48&&y<8)sideProfile.push({distance:d,meanDelta:delta.reduce((a,b)=>a+b,0)/3});
  }
  if(rimProfile==='single')assert.equal(centerDiff,0);assert(edgeDiff>0);assert(on.minimumContrast>=4.5);
  if(rimProfile==='single'){
   assert.equal(clipped,0);assert(peakPositive>0);if(rgb[0]>100)assert(peakNegative<0);
   assert(sideProfile.filter(s=>s.meanDelta>1).length<=3);
   // On a very dark scene the unlit contour still needs a visible reflection;
   // a pure shadow could disappear into the backdrop at DPR 1.
   if(rgb[0]===28){const k=((on.height-1)*on.width+48)*4;assert(on.pixels[k+1]-off.pixels[k+1]>=10);}
  }
  report.raster.push({rgb,radius,rimProfile,centerDiff,edgeMAE:edgeDiff/(3*edgePixels),clipped,peakPositive,peakNegative,sideProfile,minimumContrast:on.minimumContrast});
 }
}
// An extreme requested rim cannot affect the neutral core of a tiny lens.
const tinyRect={x:0,y:0,width:9,height:5},tinyShape=glassGeometry(9,5,{radius:2.5}).outer;
const tinyFrame={width:9,height:5,data:new Uint8ClampedArray(9*5*4)};
for(let i=0;i<45;i++)tinyFrame.data.set([100,130,170,255],i*4);
const tinyOn=renderLens(tinyFrame,tinyRect,tinyShape,{rimThickness:16});
const tinyOff=renderLens(tinyFrame,tinyRect,tinyShape,{rimThickness:16,material:createMaterial('regular',{reflection:0})});
assert.deepEqual(tinyOn.pixels.slice(22*4,23*4),tinyOff.pixels.slice(22*4,23*4));
for(const rimThickness of [0,-1,NaN,Infinity])assert.throws(()=>renderLens(tinyFrame,tinyRect,tinyShape,{rimThickness}));
console.log('Rim lighting comparison:',JSON.stringify(report));
if(process.env.GLASS_GEOMETRY_OUT){
 const out=process.env.GLASS_GEOMETRY_OUT;mkdirSync(out,{recursive:true});
 writeFileSync(join(out,'rim-lighting.json'),JSON.stringify({commit:process.env.GITHUB_SHA??null,node:process.version,report},null,2)+'\n');
}
