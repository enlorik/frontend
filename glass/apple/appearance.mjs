import {relativeLuminance} from './presets.mjs';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
export const luminance=relativeLuminance;
export function contrastRatio(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
// Touch light is a material layer below the text. Light palettes may use
// white; dark palettes use a muted lift whose endpoint remains on the
// contrast-safe side of the ink. sRGB dark-side blends are convex in luminance.
export function touchColor(tint,ink){
 if(luminance(tint)>luminance(ink))return [255,255,255];
 let lo=0,hi=1;
 for(let i=0;i<10;i++){const m=(lo+hi)/2,rgb=tint.map(v=>Math.round(mix(v,255,m)));if(contrastRatio(rgb,ink)>=5)lo=m;else hi=m;}
 return tint.map(v=>Math.round(mix(v,255,lo)));
}

// The initial decision uses the local luminance. Compact regular controls
// use a dead band and a dwell; large regular surfaces keep their chosen palette
// until the owning application explicitly resets it. Contrast tint is still
// recomputed against the current pixels on every render.
export const APPEARANCE_POLICY=Object.freeze({initial:.28,darkBelow:.22,lightAbove:.34,dwellMs:160,compactSide:88,compactArea:24000});
export function resolveAppearance(mean,width,height,variant,previous,now=0){
 if(![mean,width,height,now].every(Number.isFinite)||mean<0||mean>1||width<=0||height<=0)throw new RangeError('Invalid appearance sample');
 const p=APPEARANCE_POLICY,initial=mean<p.initial?'dark':'light';
 if(variant==='media')return {mode:'dark',policy:'media',pending:null,since:null,nextCheckAt:null};
 const policy=variant!=='regular'?'stateless':Math.min(width,height)<=p.compactSide&&width*height<=p.compactArea?'compact':'stable';
 if(policy==='stateless'||!previous||!['dark','light'].includes(previous.mode))return {mode:initial,policy,pending:null,since:null,nextCheckAt:null};
 const mode=previous.mode;
 if(policy==='stable')return {mode,policy,pending:null,since:null,nextCheckAt:null};
 const target=mode==='light'&&mean<p.darkBelow?'dark':mode==='dark'&&mean>p.lightAbove?'light':null;
 if(!target)return {mode,policy,pending:null,since:null,nextCheckAt:null};
 const since=previous.pending===target&&Number.isFinite(previous.since)&&now>=previous.since?previous.since:now;
 if(now-since>=p.dwellMs)return {mode:target,policy,pending:null,since:null,nextCheckAt:null};
 return {mode,policy,pending:target,since,nextCheckAt:since+p.dwellMs};
}
