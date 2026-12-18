import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {glassGeometry} from './geometry.mjs';
import {resolveAppearance,APPEARANCE_POLICY,renderLens} from './optics.mjs';
const decide=(mean,state,now=0,w=160,h=54,variant='regular')=>resolveAppearance(mean,w,h,variant,state,now);
const report={compact:[],stable:[],variance:[]};
let state=decide(.6);
assert.equal(state.mode,'light');assert.equal(state.policy,'compact');
for(let i=0;i<20;i++){state=decide(i%2?.29:.27,state,i*30);assert.equal(state.mode,'light');assert.equal(state.nextCheckAt,null);}
for(let i=0;i<20;i++){state=decide(i%2?.8:.05,state,1000+i*30);assert.equal(state.mode,'light');report.compact.push({time:1000+i*30,mode:state.mode,pending:state.pending});}
state=decide(.05,state,2000);assert.equal(state.nextCheckAt,2000+APPEARANCE_POLICY.dwellMs);
state=decide(.05,state,2159);assert.equal(state.mode,'light');
state=decide(.05,state,2160);assert.equal(state.mode,'dark');assert.equal(state.pending,null);
for(let i=0;i<20;i++){state=decide(i%2?.29:.27,state,2200+i*30);assert.equal(state.mode,'dark');}
state=decide(.8,state,3000);state=decide(.8,state,3160);assert.equal(state.mode,'light');
let large=decide(.6,undefined,0,180,120);
assert.equal(large.policy,'stable');for(const mean of [.02,.99,.05,.27,.85]){large=decide(mean,large,5000,180,120);assert.equal(large.mode,'light');report.stable.push({mean,mode:large.mode});}
assert.equal(decide(.03,undefined,0,180,120).mode,'dark','explicit reset samples a new initial mode');
assert.equal(decide(.02,state,0,160,54,'clear').mode,'dark','clear remains separately governed');
assert.equal(decide(.02,state,0,400,70).policy,'stable','wide bar is not compact');
const width=220,height=160,rect={x:20,y:20,width:180,height:120},shape=glassGeometry(rect.width,rect.height,{radius:22}).outer;
function scene(paint){const data=new Uint8ClampedArray(width*height*4);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const v=paint(x,y);data.set([v,v,v,255],(y*width+x)*4);}return {width,height,data};}
const light=renderLens(scene(()=>190),rect,shape);
const dark=renderLens(scene(()=>35),rect,shape,{appearanceState:light.appearanceState,now:500});
assert.equal(light.mode,'light');assert.equal(dark.mode,'light');assert(dark.minimumContrast>=4.5,'stability must not sacrifice interior contrast');
const flip=renderLens(scene(()=>35),rect,shape);assert.equal(flip.mode,'dark');
// A stable light surface over a dark scene (and the reverse) must not create
// a second interior contour at the bevel cutoff. A uniform backdrop should
// remain uniform between the analytic rim and the neutral center.
const reverse=renderLens(scene(()=>230),rect,shape,{appearanceState:flip.appearanceState,now:500});
assert.equal(reverse.mode,'dark');assert(reverse.minimumContrast>=4.5);
const pixel=(result,x,y)=>[...result.pixels.slice((y*result.width+x)*4,(y*result.width+x)*4+3)];
const gap=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
report.held=[];
for(const [name,q,prior] of [['light-on-dark',dark,light],['dark-on-light',reverse,flip]]){
 assert(q.heldAppearance);assert(q.surfaceTint>q.baseTint);
 const center=pixel(q,90,60),edge=pixel(q,90,4);
 const span=Math.max(...Array.from({length:20},(_,i)=>gap(pixel(q,90,i+4),center)));
 assert(span<=1,name+' must have no inset contour: '+span);
 // Retain intensity ordering and measurable transmission rather than
 // flattening every dark/light pixel independently to the contrast floor.
 const textured=renderLens(scene((x)=>name==='light-on-dark'?30+(x%40<20?0:30):190+(x%40<20?0:45)),rect,shape,{appearanceState:prior.appearanceState,now:1000});
 const lo=pixel(textured,70,60),hi=pixel(textured,90,60);
 assert(hi[0]-lo[0]>=6,name+' must preserve backdrop texture');
 assert(textured.minimumContrast>=4.5);
 report.held.push({name,center,edge,maxInteriorRimJump:span,tint:q.surfaceTint,contrast:q.minimumContrast,textureDelta:hi[0]-lo[0],textureContrast:textured.minimumContrast});
}
// A textured near-threshold backdrop must not jump in tint when the
// instantaneous decision crosses 0.28 while the held ink is unchanged.
const nearA=renderLens(scene(x=>x%40<20?50:192),rect,shape,{appearanceState:light.appearanceState,now:1000});
const nearB=renderLens(scene(x=>x%40<20?50:194),rect,shape,{appearanceState:nearA.appearanceState,now:1020});
assert(nearA.meanLuminance<APPEARANCE_POLICY.initial&&nearB.meanLuminance>APPEARANCE_POLICY.initial);
assert.equal(nearA.mode,nearB.mode);assert(Math.abs(nearA.surfaceTint-nearB.surfaceTint)<.005);
assert(gap(pixel(nearA,70,60),pixel(nearB,70,60))<=2);
report.threshold={mean:[nearA.meanLuminance,nearB.meanLuminance],tint:[nearA.surfaceTint,nearB.surfaceTint]};
const flat=renderLens(scene(()=>160),rect,shape),busy=renderLens(scene((x,y)=>(Math.floor(x/10)+Math.floor(y/10))%2?70:210),rect,shape);
assert(busy.variance>flat.variance+.01);assert(busy.baseTint>flat.baseTint);assert(busy.shadowAlpha>flat.shadowAlpha);
for(const [name,q] of Object.entries({light,dark,flip,flat,busy})){assert(q.minimumContrast>=4.5);report.variance.push({name,mode:q.mode,mean:q.meanLuminance,variance:q.variance,tint:q.baseTint,shadow:q.shadowAlpha,contrast:q.minimumContrast});}
const tinyRect={x:10,y:10,width:2,height:2},tiny=renderLens(scene(()=>230),tinyRect,glassGeometry(2,2,{radius:1}).outer);
assert.equal(tiny.mode,'light');assert(tiny.meanLuminance>.7);
console.log('Adaptive appearance:',JSON.stringify(report));
if(process.env.GLASS_GEOMETRY_OUT){const out=process.env.GLASS_GEOMETRY_OUT;mkdirSync(out,{recursive:true});writeFileSync(join(out,'adaptive-appearance.json'),JSON.stringify({commit:process.env.GITHUB_SHA??null,node:process.version,report},null,2)+'\n');}
