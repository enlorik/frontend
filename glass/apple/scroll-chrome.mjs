const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
// Only the edges of a real scrollport are shaded; never mask the content.
export function scrollEdgeState(scrollTop,scrollHeight,clientHeight,fadeDepth=24){
 if(![scrollTop,scrollHeight,clientHeight,fadeDepth].every(Number.isFinite)||scrollHeight<0||clientHeight<0||fadeDepth<=0)throw new RangeError('Invalid scroll geometry');
 const max=Math.max(0,scrollHeight-clientHeight),position=clamp(scrollTop,0,max);
 return {start:max<=1?0:clamp(position/fadeDepth,0,1),end:max<=1?0:clamp((max-position)/fadeDepth,0,1)};
}
// Explicit shell, scrollport, content and optional sticky header ownership.
// One scroll listener and an at-most-once-per-frame update per scrollport.
export function mountScrollChrome(shell,viewport,{header=null,content,pinned=!!header,enabled=true,fadeDepth=24,opaquePreference=false}={}){
 if(!shell.contains(viewport)||!content||!viewport.contains(content)||header&&!viewport.contains(header))throw new TypeError('Expected owned scroll shell, viewport and content');
 if(![pinned,enabled,opaquePreference].every(v=>typeof v==='boolean')||pinned&&!header||!Number.isFinite(fadeDepth)||fadeDepth<=0||fadeDepth>64)throw new RangeError('Invalid scroll chrome options');
 const attrs=['data-scroll-chrome','data-scroll-pinned','data-scroll-solid'],keys=['--ag-scroll-start','--ag-scroll-end','--ag-scroll-header','--ag-scroll-fade','--ag-scroll-gutter'];
 const oldAttrs=attrs.map(k=>[k,shell.getAttribute(k)]),oldStyles=keys.map(k=>[k,shell.style.getPropertyValue(k),shell.style.getPropertyPriority(k)]);
 let active=enabled,solid=opaquePreference,disposed=false,raf=0,state={start:0,end:0};
 const queries=['(prefers-reduced-transparency: reduce)','(prefers-contrast: more)','(forced-colors: active)'].map(q=>matchMedia(q));
 function style(k,value){if(shell.style.getPropertyValue(k)!==value)shell.style.setProperty(k,value);}
 function isSolid(){return solid||queries.some(q=>q.matches);}
 function update(){
  raf=0;if(disposed)return;
  state=scrollEdgeState(viewport.scrollTop,viewport.scrollHeight,viewport.clientHeight,fadeDepth);
  const hh=active&&pinned?header.getBoundingClientRect().height:0;
  style('--ag-scroll-header',hh+'px');style('--ag-scroll-fade',fadeDepth+'px');
  const gutter=Math.max(1,viewport.offsetWidth-viewport.clientWidth+1);style('--ag-scroll-gutter',gutter+'px');
  style('--ag-scroll-start',String(state.start));style('--ag-scroll-end',String(state.end));
  shell.dataset.scrollChrome=String(active);shell.dataset.scrollPinned=String(active&&pinned);shell.dataset.scrollSolid=String(isSolid());
 }
 function schedule(){if(!disposed&&!raf)raf=requestAnimationFrame(update);}
 function reveal(event){
  const el=event.target;
  if(!active||!content.contains(el)||typeof el.getBoundingClientRect!=='function')return;
  const r=el.getBoundingClientRect(),v=viewport.getBoundingClientRect(),pad=isSolid()?8:fadeDepth+8,top=v.top+(pinned?header.getBoundingClientRect().height:0)+pad,bottom=v.bottom-pad;
  if(r.top<top)viewport.scrollTop+=r.top-top;
  else if(r.bottom>bottom&&r.height<bottom-top)viewport.scrollTop+=r.bottom-bottom;
 }
 viewport.addEventListener('scroll',schedule,{passive:true});viewport.addEventListener('focusin',reveal);
 const resize=new ResizeObserver(schedule);for(const el of [viewport,content,header].filter(Boolean))resize.observe(el);
 for(const q of queries)q.addEventListener('change',schedule);
 update();
 return {getState:()=>({...state,enabled:active,pinned:active&&pinned,solid:isSolid()}),setEnabled(value){
  if(typeof value!=='boolean')throw new TypeError('Expected boolean enabled option');
  if(!disposed){active=value;schedule();}
 },setOpaquePreference(value){
  if(typeof value!=='boolean')throw new TypeError('Expected boolean opaque preference');
  // Preference feedback must agree with the reported state immediately;
  // ordinary scroll/resize work remains batched per animation frame.
  if(!disposed){solid=value;if(raf)cancelAnimationFrame(raf);update();}
 },dispose(){
  if(disposed)return;disposed=true;if(raf)cancelAnimationFrame(raf);resize.disconnect();
  viewport.removeEventListener('scroll',schedule);viewport.removeEventListener('focusin',reveal);
  for(const q of queries)q.removeEventListener('change',schedule);
  for(const [k,v] of oldAttrs)if(v===null)shell.removeAttribute(k);else shell.setAttribute(k,v);
  for(const [k,v,p] of oldStyles)if(v)shell.style.setProperty(k,v,p);else shell.style.removeProperty(k);
 }};
}
