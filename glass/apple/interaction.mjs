// Feedback is a single clipped pool of light, never another rim.
export function mountGlassInteraction(stage,optics){
 const motion=matchMedia('(prefers-reduced-motion: reduce)'),transparency=matchMedia('(prefers-reduced-transparency: reduce)'),contrast=matchMedia('(prefers-contrast: more)'),forced=matchMedia('(forced-colors: active)');
 const controller=new AbortController(),options={signal:controller.signal};
 const active=new Set();
 const clear=()=>{for(const el of active){el.removeAttribute('data-energized');el.removeAttribute('data-pressed');el.style.removeProperty('--touch-energy');}active.clear();};
 function energize(event){
  const el=event.target.closest?.('[data-lens][data-glass]');if(!el||!stage.contains(el))return;
  clear();active.add(el);el.dataset.pressed='true';const r=el.getBoundingClientRect();
  const keyboard=event.type==='keydown';
  el.style.setProperty('--touch-x',(keyboard?r.width/2:event.clientX-r.left)+'px');
  el.style.setProperty('--touch-y',(keyboard?r.height/2:event.clientY-r.top)+'px');
  if(!transparency.matches&&!contrast.matches&&!forced.matches&&el.dataset.opaque!=='true'){el.dataset.energized='true';el.style.setProperty('--touch-energy','.55');
   const x=keyboard?r.left+r.width/2:event.clientX,y=keyboard?r.top+r.height/2:event.clientY;
   for(const nearby of stage.querySelectorAll('[data-lens][data-glass]')){if(nearby===el||nearby.dataset.opaque==='true')continue;const b=nearby.getBoundingClientRect();const distance=Math.hypot(Math.max(b.left-x,0,x-b.right),Math.max(b.top-y,0,y-b.bottom));
    if(distance<120){active.add(nearby);nearby.style.setProperty('--touch-x',(x-b.left)+'px');nearby.style.setProperty('--touch-y',(y-b.top)+'px');nearby.style.setProperty('--touch-energy',String(.18*(1-distance/120)));nearby.dataset.energized='nearby';}
   }
  }
 }
 stage.addEventListener('pointerdown',energize,options);
 stage.addEventListener('keydown',e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat)energize(e)},options);
 for(const name of ['pointerup','pointercancel','keyup','blur'])window.addEventListener(name,clear,options);
 function preferences(){stage.dataset.reducedMotion=String(motion.matches);stage.dataset.reducedTransparency=String(transparency.matches);clear();optics.invalidate();}
 motion.addEventListener('change',preferences,options);transparency.addEventListener('change',preferences,options);contrast.addEventListener('change',preferences,options);forced.addEventListener('change',preferences,options);preferences();
 return {dispose(){clear();controller.abort();delete stage.dataset.reducedMotion;delete stage.dataset.reducedTransparency;}};
}
