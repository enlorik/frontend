import {getMaterial} from './presets.mjs';
import {luminance,contrastRatio,touchColor} from './appearance.mjs';

// CSS cannot read a local DOM backdrop's luminance. Explicitly choose a
// palette, then bound its tint against the entire sRGB cube instead.
export function resolveBackdropAppearance(material='regular',mode){
 const recipe=getMaterial(material);
 mode=mode??(recipe.appearancePolicy==='media'?'dark':'light');
 if(!['light','dark'].includes(mode))throw new RangeError('Expected light or dark DOM appearance');
 const tint=mode==='light'?recipe.tintLight:recipe.tintDark,ink=mode==='light'?recipe.inkLight:recipe.inkDark;
 const lightens=luminance(tint)>luminance(ink),worst=lightens?0:255;
 const target=Math.min(5.2,contrastRatio(tint,ink));
 const safe=a=>{
  const l=luminance(tint.map(v=>v*a+worst*(1-a))),i=luminance(ink);
  return (lightens?(l+.05)/(i+.05):(i+.05)/(l+.05))>=target-1e-10;
 };
 const floor=recipe.variant==='clear'?.56:.66;
 let lo=floor,hi=1;
 if(safe(lo))hi=lo;
 else for(let i=0;i<16;i++){const m=(lo+hi)/2;if(safe(m))hi=m;else lo=m;}
 return {mode,tint,ink,alpha:recipe.variant==='opaque'?1:Math.min(1,Math.ceil(hi*1000)/1000),touch:touchColor(tint,ink),blur:4+8*recipe.scatter,elevation:recipe.elevation};
}

export function supportsBackdropBlur(){
 return !!globalThis.CSS?.supports&&(
  CSS.supports('backdrop-filter','blur(1px)')||CSS.supports('-webkit-backdrop-filter','blur(1px)'));
}

// Native compositing over actual DOM, no canvas or source coordinate claims.
// Geometry remains an independently owned mount; dispose it after this mount.
export function mountGlassBackdrop(root,geometry,{opaquePreference=false,allowBackdrop=true}={}){
 if(typeof opaquePreference!=='boolean'||typeof allowBackdrop!=='boolean')throw new TypeError('Expected boolean backdrop preferences');
 const supports=allowBackdrop&&supportsBackdropBlur();
 const queries=['(prefers-reduced-transparency: reduce)','(prefers-contrast: more)','(forced-colors: active)'].map(q=>matchMedia(q));
 const selector='[data-dom-glass][data-glass][data-lens]';
 const keys=['--ag-dom-tint','--ag-dom-ink','--ag-dom-alpha','--ag-dom-blur','--ag-dom-elevation','--ag-touch-rgb'];
 const attrs=['data-dom-mode','data-opaque'];
 const entries=new Map();let manual=opaquePreference,disposed=false;
 function release(el){
  const e=entries.get(el);if(!e)return;
  for(const [k,v,p] of e.styles){if(v)el.style.setProperty(k,v,p);else el.style.removeProperty(k);}
  for(const [k,v] of e.attrs){if(v===null)el.removeAttribute(k);else el.setAttribute(k,v);}
  resize.unobserve(el);entries.delete(el);
 }
 function invalidate(){
  if(disposed)return;
  geometry.update();
  const current=new Set(root.querySelectorAll(selector));
  for(const el of entries.keys())if(!current.has(el))release(el);
  const preference=manual||queries.some(q=>q.matches);
  for(const el of current){
   if(!entries.has(el)){entries.set(el,{styles:keys.map(k=>[k,el.style.getPropertyValue(k),el.style.getPropertyPriority(k)]),attrs:attrs.map(k=>[k,el.getAttribute(k)])});resize.observe(el);}
   const material=geometry.materialOf(el)??getMaterial(el.dataset.lens||'regular');
   const p=resolveBackdropAppearance(material,el.dataset.domAppearance);
   const opaque=!supports||preference||material.variant==='opaque';
   const values=[p.tint.join(','),p.ink.join(','),p.alpha,p.blur+'px',p.elevation,p.touch.join(',')];
   keys.forEach((key,i)=>{const v=String(values[i]);if(el.style.getPropertyValue(key)!==v)el.style.setProperty(key,v);});
   el.dataset.domMode=opaque?'solid':'blur';el.dataset.opaque=String(opaque);
  }
 }
 const resize=new ResizeObserver(invalidate);
 const observer=new MutationObserver(records=>{
  if(records.some(r=>r.type==='attributes'||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches('[data-glass]')||n.querySelector('[data-glass]')))))invalidate();
 });
 observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-dom-glass','data-glass','data-lens','data-dom-appearance','data-radius','data-rim','data-gap']});
 for(const q of queries)q.addEventListener('change',invalidate);
 invalidate();
 return {supportsBlur:supports,invalidate,getOpaquePreference:()=>manual,setOpaquePreference(v){
  if(typeof v!=='boolean')throw new TypeError('Expected boolean opaque preference');
  if(disposed||v===manual)return;manual=v;invalidate();
 },dispose(){
  if(disposed)return;disposed=true;observer.disconnect();resize.disconnect();for(const q of queries)q.removeEventListener('change',invalidate);
  for(const el of entries.keys())release(el);
 }};
}
