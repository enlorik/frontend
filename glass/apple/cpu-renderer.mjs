import {prepareLens,lensResult} from './lens-state.mjs';
import {sampleOpticalRay,rimLighting} from './optical-profile.mjs';
import {createRayCache,rayAt} from './ray-cache.mjs';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
function render(frame,rect,shape,options={},cache=null){
 const state=prepareLens(frame,rect,shape,options);
 const {w,h,cssWidth,cssHeight,outputScaleX,outputScaleY,coverageScale,integerRaster,recipe,opaque,ray,bevel,blur,thickness,sample,dark,tint,lightX,lightY,reflection,coherent,contrast,neededTint,surfaceTint,ambient}=state;
 const map=cache?.get(state);
 const pixels=new Uint8ClampedArray(w*h*4);
 let minimum=21;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const localX=(x+.5)/outputScaleX,localY=(y+.5)/outputScaleY;
  const q=map?rayAt(map,y*w+x):sampleOpticalRay(shape,localX-cssWidth/2,localY-cssHeight/2,ray);
  if(q.d*coverageScale>=.5)continue;
  const sx=rect.x+(integerRaster?x:localX)+q.dx,sy=rect.y+(integerRaster?y:localY)+q.dy;
  let rgb=sample(sx,sy);
  if(blur&&!opaque){const taps=[[blur,0],[-blur,0],[0,blur],[0,-blur]];for(const [a,b] of taps){const s=sample(sx+a,sy+b);rgb=rgb.map((v,i)=>v+s[i]);}rgb=rgb.map(v=>v/5);}
  const opacity=coherent?neededTint(rgb,surfaceTint):surfaceTint;
  rgb=rgb.map((v,i)=>mix(v,tint[i],opacity));
  if(!opaque&&recipe.rimProfile==='legacy'){
   const lit=clamp(lightX*q.nx+lightY*q.ny+.15),opposite=clamp(-lightX*q.nx-lightY*q.ny);
   const rim=Math.exp(-.5*((q.d+.65)/.55)**2),inner=Math.exp(-.5*((q.d+2.2)/.72)**2);
   const spec=clamp((.15+.72*lit)*rim*(.7+q.fresnel)*reflection);
   rgb=rgb.map((v,i)=>mix(mix(v,dark?ambient[i]*.32:ambient[i]*.62,inner*opposite*.30*reflection),255,spec));
  }else if(!opaque){
   const {spec,shade}=rimLighting(q.d,q.nx,q.ny,thickness,lightX,lightY,q.fresnel,reflection);
   if(spec||shade)rgb=rgb.map(v=>mix(v*(1-shade),255,spec));
  }
  if(q.d < -bevel){let lo=0,hi=1;if(!coherent&&contrast(rgb)<4.6){for(let i=0;i<9;i++){const m=(lo+hi)/2;if(contrast(rgb.map((v,j)=>mix(v,tint[j],m)))>=4.6)hi=m;else lo=m;}rgb=rgb.map((v,j)=>mix(v,tint[j],hi));}minimum=Math.min(minimum,contrast(rgb.map(Math.round)));}
  const k=(y*w+x)*4;pixels.set([...rgb,255*smooth(.5-q.d*coverageScale)],k);
 }
 return lensResult(state,pixels,minimum);
}

export function renderLens(frame,rect,shape,options={}){return render(frame,rect,shape,options);}

// Synchronous owned-scene backend; no DOM reads, writes or retained resources.
export const cpuSceneBackend=Object.freeze({render:renderLens});

// The owner opts in and disposes this bounded cache; the stateless reference
// and WebGL backend remain unchanged.
export function createCachedCpuBackend(options){
 const cache=createRayCache(options);
 return {render:(frame,rect,shape,options)=>render(frame,rect,shape,options,cache),getStats:cache.stats,dispose:cache.dispose};
}
