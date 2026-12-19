import {getMaterial} from './presets.mjs';
import {cpuSceneBackend} from './cpu-renderer.mjs';
export {renderLens,cpuSceneBackend,createCachedCpuBackend} from './cpu-renderer.mjs';
export {lensSample,rimLighting} from './optical-profile.mjs';
export {luminance,contrastRatio,touchColor,resolveAppearance,APPEARANCE_POLICY} from './appearance.mjs';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
// Explicit application-owned scene canvas; does not capture arbitrary DOM.
export function mountGlassOptics(stage,scene,geometry,{paintScene,opaquePreference=false,backend=cpuSceneBackend,cacheScene=false}={}){
 if(typeof backend?.render!=='function')throw new TypeError('Expected owned-scene render backend');
 if(typeof opaquePreference!=='boolean'||typeof cacheScene!=='boolean')throw new TypeError('Expected boolean opaque preference');
 const layers=new Map();
 const preferences=[matchMedia('(prefers-reduced-transparency: reduce)'),matchMedia('(prefers-contrast: more)'),matchMedia('(forced-colors: active)')];
 let manualOpaque=opaquePreference,strength=1,scheduled=0,appearanceTimer=0,disposed=false;
 let frame=null,sceneKey='',sceneDirty=true,revision=0;
 const stats={sceneReads:0,lensRenders:0,lensReuses:0,passes:0};
 function release(el){
  const entry=layers.get(el);if(!entry)return;
  observer.unobserve(el);entry.canvas.remove();
  for(const [key,value,priority] of entry.styles){if(value)el.style.setProperty(key,value,priority);else el.style.removeProperty(key);}
  for(const [key,value] of entry.attrs){if(value===null)el.removeAttribute(key);else el.setAttribute(key,value);}
  layers.delete(el);
 }
 function syncLayers(){
  const current=new Set(stage.querySelectorAll('[data-lens][data-glass]'));
  for(const el of layers.keys())if(!current.has(el))release(el);
  for(const el of current)if(!layers.has(el)){
   const canvas=document.createElement('canvas');canvas.className='ag-optical-layer';canvas.setAttribute('aria-hidden','true');el.prepend(canvas);
   layers.set(el,{canvas,styles:['color','box-shadow','--ag-touch-rgb','--ag-opaque-fill'].map(key=>[key,el.style.getPropertyValue(key),el.style.getPropertyPriority(key)]),attrs:['data-appearance','data-contrast','data-appearance-policy','data-opaque'].map(key=>[key,el.getAttribute(key)])});
   observer.observe(el);
  }
 }
 function performRender(){
  if(scheduled)cancelAnimationFrame(scheduled);scheduled=0;if(disposed)return;clearTimeout(appearanceTimer);appearanceTimer=0;geometry.update();syncLayers();
  // The actual painted canvas box defines the source origin, not the stage's
  // border box. This includes fractional offsets, padding and scroll position.
  const b=scene.getBoundingClientRect(),ratio=window.devicePixelRatio||1;
  if(!b.width||!b.height)return;
  const w=Math.ceil(b.width*ratio),h=Math.ceil(b.height*ratio),key=JSON.stringify([b.width,b.height,ratio]);
  const scaleX=w/b.width,scaleY=h/b.height;
  if(!cacheScene||sceneDirty||sceneKey!==key||!frame||scene.width!==w||scene.height!==h){
   scene.width=w;scene.height=h;
   const ctx=scene.getContext('2d',{willReadFrequently:true});ctx.setTransform(scaleX,0,0,scaleY,0,0);paintScene(ctx,b.width,b.height);
   frame=ctx.getImageData(0,0,w,h);sceneKey=key;sceneDirty=false;revision++;stats.sceneReads++;
  }
  const now=performance.now();let nextCheck=Infinity;stats.passes++;
  const reduced=manualOpaque||preferences.some(query=>query.matches);
  for(const [el,entry] of layers){const {canvas}=entry;const g=geometry.geometryOf(el),r=el.getBoundingClientRect();if(!g||!r.width||!r.height){canvas.hidden=true;continue;}canvas.hidden=false;
   const material=geometry.materialOf?.(el)??(el.dataset.lens||'regular');
   if(entry.material!==material){entry.material=material;entry.appearance=undefined;entry.key=null;}
   const rect={x:r.x-b.x,y:r.y-b.y,width:r.width,height:r.height};
   const lensKey=JSON.stringify([revision,rect.x,rect.y,r.width,r.height,g.outer.radius,g.thickness,strength,reduced,ratio]);
   const due=entry.appearance?.nextCheckAt;
   if(cacheScene&&entry.key===lensKey&&(due==null||due>now)){
    stats.lensReuses++;if(due!=null)nextCheck=Math.min(nextCheck,due);continue;
   }
   const result=backend.render(frame,rect,g.outer,{strength,reduced,material,rimThickness:g.thickness,pixelRatio:ratio,sceneScaleX:scaleX,sceneScaleY:scaleY,appearanceState:entry.appearance,now});
   entry.key=lensKey;stats.lensRenders++;entry.appearance=result.appearanceState;if(entry.appearance.nextCheckAt!==null)nextCheck=Math.min(nextCheck,entry.appearance.nextCheckAt);
   canvas.width=result.width;canvas.height=result.height;canvas.style.inset=-g.thickness+'px';canvas.style.width=r.width+'px';canvas.style.height=r.height+'px';
   canvas.getContext('2d').putImageData(new ImageData(result.pixels,result.width,result.height),0,0);
   el.style.color='rgb('+result.ink.join(',')+')';el.style.setProperty('--ag-touch-rgb',result.touchColor.join(','));el.style.setProperty('--ag-opaque-fill',result.tint.join(','));el.dataset.opaque=String(reduced||getMaterial(material).variant==='opaque');el.style.boxShadow='0 '+result.shadowDepth+'px '+result.shadowSpread+'px rgba('+result.ambient.map(v=>Math.round(v*.35)).join(',')+','+result.shadowAlpha+')';
   el.dataset.appearance=result.mode;el.dataset.appearancePolicy=result.appearanceState.policy;el.dataset.contrast=result.minimumContrast.toFixed(3);
  }
  if(!cacheScene)frame=null;
  if(Number.isFinite(nextCheck))appearanceTimer=setTimeout(invalidateGeometry,Math.max(0,nextCheck-performance.now()));
 }
 function invalidateGeometry(){if(!scheduled&&!disposed)scheduled=requestAnimationFrame(performRender)}
 function invalidate(){sceneDirty=true;invalidateGeometry();}
 function render(){sceneDirty=true;performRender();}
 const observer=new ResizeObserver(entries=>{if(entries.some(e=>e.target===stage||e.target===scene))sceneDirty=true;invalidateGeometry();});
 observer.observe(stage);observer.observe(scene);for(const query of preferences)query.addEventListener('change',invalidateGeometry);
 let resolution;
 function watchResolution(){resolution?.removeEventListener('change',onResolution);resolution=matchMedia('(resolution: '+window.devicePixelRatio+'dppx)');resolution.addEventListener('change',onResolution);}
 function onResolution(){watchResolution();invalidate();}
 watchResolution();window.addEventListener('resize',invalidate);
 const mutations=new MutationObserver(records=>{
  if(records.some(r=>r.type==='attributes'||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches('[data-glass],[data-lens]')||n.querySelector('[data-glass],[data-lens]')))))invalidateGeometry();
 });
 mutations.observe(stage,{childList:true,subtree:true,attributes:true,attributeFilter:['data-glass','data-lens','data-radius','data-rim','data-gap']});
 // Ancestor scrolling changes sticky/fixed lens positions without resizing.
 document.addEventListener('scroll',invalidateGeometry,true);
 render();return {render,invalidate,invalidateScene:invalidate,invalidateGeometry,getCacheStats:()=>({...stats,frameBytes:frame?.data.byteLength??0,disposed}),getOpaquePreference:()=>manualOpaque,setOpaquePreference(value){if(typeof value!=='boolean')throw new TypeError('Expected boolean opaque preference');if(disposed||manualOpaque===value)return;manualOpaque=value;performRender();},resetAppearance(el){if(disposed)return;for(const [surface,entry] of layers)if(!el||el===surface){entry.appearance=undefined;entry.key=null;}invalidateGeometry();},setStrength:v=>{if(!Number.isFinite(v))throw new RangeError('Invalid strength');strength=clamp(v,0,2);performRender()},dispose(){if(disposed)return;disposed=true;frame=null;sceneKey='';cancelAnimationFrame(scheduled);clearTimeout(appearanceTimer);mutations.disconnect();observer.disconnect();document.removeEventListener('scroll',invalidateGeometry,true);window.removeEventListener('resize',invalidate);resolution?.removeEventListener('change',onResolution);for(const query of preferences)query.removeEventListener('change',invalidateGeometry);for(const el of layers.keys())release(el);}};
}
