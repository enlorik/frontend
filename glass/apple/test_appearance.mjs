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
const flat=renderLens(scene(()=>160),rect,shape),busy=renderLens(scene((x,y)=>(Math.floor(x/10)+Math.floor(y/10))%2?70:210),rect,shape);
assert(busy.variance>flat.variance+.01);assert(busy.baseTint>flat.baseTint);assert(busy.shadowAlpha>flat.shadowAlpha);
for(const [name,q] of Object.entries({light,dark,flip,flat,busy})){assert(q.minimumContrast>=4.5);report.variance.push({name,mode:q.mode,mean:q.meanLuminance,variance:q.variance,tint:q.baseTint,shadow:q.shadowAlpha,contrast:q.minimumContrast});}
const tinyRect={x:10,y:10,width:2,height:2},tiny=renderLens(scene(()=>230),tinyRect,glassGeometry(2,2,{radius:1}).outer);
assert.equal(tiny.mode,'light');assert(tiny.meanLuminance>.7);
console.log('Adaptive appearance:',JSON.stringify(report));
if(process.env.GLASS_GEOMETRY_OUT){const out=process.env.GLASS_GEOMETRY_OUT;mkdirSync(out,{recursive:true});writeFileSync(join(out,'adaptive-appearance.json'),JSON.stringify({commit:process.env.GITHUB_SHA??null,node:process.version,report},null,2)+'\n');}
