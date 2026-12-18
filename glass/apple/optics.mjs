import {boundary} from './geometry.mjs';
import {getMaterial,relativeLuminance,validateOpticalStrength,validateProfile,MATERIAL_LIMITS} from './presets.mjs';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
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

const RIM_SINE=.94,RIM_SLOPE=RIM_SINE/Math.sqrt(1-RIM_SINE*RIM_SINE);
// The candidate is a bounded height field in the signed-distance direction.
// Let t=clamp(1+d/bevel,0,1). Its slope is m*(3t²-2t³)^3, hence
// h(t)=bevel*m*(27t⁷/7 - 54t⁸/8 + 4t⁹ - 4t¹⁰/5).
// Both slope derivatives vanish at t=0 and t=1. The surface normal's
// incidence sine is slope/sqrt(1+slope²), with the legacy peak at the rim.
function incidenceSine(t,profile){
 if(profile==='legacy')return t*RIM_SINE;
 const v=t*t*(3-2*t),slope=RIM_SLOPE*v*v*v;
 return slope/Math.sqrt(1+slope*slope);
}
export function lensSample(shape,x,y,{bevel=10,ior=1.45,strength=1,profile='smooth'}={}){
 if(!Number.isFinite(bevel)||bevel<=0||!Number.isFinite(ior)||ior<MATERIAL_LIMITS.ior[0]||ior>MATERIAL_LIMITS.ior[1])throw new RangeError('Invalid lens geometry/IOR');
 validateOpticalStrength(strength);validateProfile(profile);
 if(!shape||!Number.isFinite(shape.width)||!Number.isFinite(shape.height)||!Number.isFinite(shape.radius)||shape.width<=0||shape.height<=0||shape.radius<0||shape.radius>Math.min(shape.width,shape.height)/2||!Number.isFinite(x)||!Number.isFinite(y))throw new RangeError('Invalid lens shape/sample');
 bevel=Math.min(bevel,Math.min(shape.width,shape.height)/2,Number.MAX_VALUE/16);
 if(!(bevel>0))throw new RangeError('Degenerate bevel');
 return sampleOpticalRay(shape,x,y,{bevel,ior,strength,profile});
}
function sampleOpticalRay(shape,x,y,{bevel,ior,strength,profile}){
 const {distance:d,normal:[nx,ny]}=boundary(shape,x,y);
 const t=clamp(1+d/bevel),sinI=incidenceSine(t,profile),cosI=Math.sqrt(1-sinI*sinI),sinT=sinI/ior,cosT=Math.sqrt(1-sinT*sinT);
 const shift=bevel*Math.tan(Math.asin(sinI)-Math.asin(sinT))*strength*1.6;
 const rs=(cosI-ior*cosT)/(cosI+ior*cosT),rp=(ior*cosI-cosT)/(ior*cosI+cosT);
 return {d,nx,ny,dx:-nx*shift,dy:-ny*shift,fresnel:(rs*rs+rp*rp)/2};
}
function read(frame,x,y){
 const {width:w,height:h,data}=frame;x=clamp(x,0,w-1);y=clamp(y,0,h-1);
 const X=Math.floor(x),Y=Math.floor(y),X1=Math.min(X+1,w-1),Y1=Math.min(Y+1,h-1),fx=x-X,fy=y-Y;
 return [0,1,2].map(c=>mix(mix(data[(Y*w+X)*4+c],data[(Y*w+X1)*4+c],fx),mix(data[(Y1*w+X)*4+c],data[(Y1*w+X1)*4+c],fx),fy));
}
// Single signed-distance envelope: share one band for positive and negative
// directional light; tint/shadow/refraction remain independent of rim width.
export function rimLighting(d,nx,ny,thickness,lightX,lightY,fresnel,reflection){
 const t=(-d+.5*thickness)/(2*thickness);
 if(!(t>0&&t<1)||!reflection)return {spec:0,shade:0,envelope:0};
 // Compact C1 quartic, peak at d=-0.5*thickness. No separate inner outline.
 const envelope=16*t*t*(1-t)*(1-t);
 const dot=clamp(lightX*nx+lightY*ny,-1,1);
 const spec=clamp(envelope*(.14+.61*smooth(Math.max(0,dot)))*(.70+fresnel)*reflection,0,.78);
 const shade=clamp(envelope*.13*smooth(Math.max(0,-dot))*reflection,0,.20);
 return {spec,shade,envelope};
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
export function renderLens(frame,rect,shape,{strength=1,reduced=false,clear=false,material=clear?'clear':'regular',rimThickness,pixelRatio=1,sceneScaleX=pixelRatio,sceneScaleY=pixelRatio,registration='pixel-centers',appearanceState,now=0}={}){
 const recipe=getMaterial(material),opaque=reduced||recipe.variant==='opaque';
 const requestedThickness=rimThickness??recipe.rimThickness;
 if(!Number.isFinite(requestedThickness)||requestedThickness<=0)throw new RangeError('Invalid rim thickness');
 validateOpticalStrength(strength);
 if(!Number.isFinite(rect.width)||!Number.isFinite(rect.height)||rect.width<=0||rect.height<=0)throw new RangeError('Invalid lens dimensions');
 if(![rect.x,rect.y,pixelRatio,sceneScaleX,sceneScaleY].every(Number.isFinite)||Math.min(pixelRatio,sceneScaleX,sceneScaleY)<=0)throw new RangeError('Invalid scene registration');
 if(!['pixel-centers','legacy'].includes(registration)||registration==='legacy'&&(pixelRatio!==1||sceneScaleX!==1||sceneScaleY!==1))throw new RangeError('Invalid registration mode');
 const w=Math.ceil(rect.width*pixelRatio),h=Math.ceil(rect.height*pixelRatio),pixels=new Uint8ClampedArray(w*h*4);
 const legacyRaster=registration==='legacy',cssWidth=legacyRaster?w:rect.width,cssHeight=legacyRaster?h:rect.height;
 // Geometry and optical lengths remain CSS pixels; only the raster gets denser.
 // Ceil-rounded bitmap dimensions must map back onto the exact CSS box.
 const outputScaleX=w/cssWidth,outputScaleY=h/cssHeight,coverageScale=Math.min(outputScaleX,outputScaleY);
 // Preserve arithmetic as well as coordinates for frozen integer DPR-1 cases.
 const integerRaster=legacyRaster||pixelRatio===1&&sceneScaleX===1&&sceneScaleY===1&&Number.isInteger(rect.width)&&Number.isInteger(rect.height);
 const sample=integerRaster?(x,y)=>read(frame,x,y):(x,y)=>read(frame,x*sceneScaleX-.5,y*sceneScaleY-.5);
 const size=clamp(Math.sqrt(cssWidth*cssHeight)/240,.45,1.8);
 const bevel=Math.min((8+size*5)*recipe.depth,Math.min(cssWidth,cssHeight)*.18,recipe.profile==='smooth'?Math.min(shape.width,shape.height)/2:Infinity),blur=(1+size*.7)*recipe.scatter;
 // Keep the entire single rim inside the optical bevel (and leave a neutral core).
 const thickness=Math.min(requestedThickness,bevel/1.5);
 const ray={bevel,ior:recipe.ior,strength:opaque?0:strength,profile:recipe.profile};
 let sum=[0,0,0],lum=0,lum2=0,n=0,minRGB=[255,255,255],maxRGB=[0,0,0];
 for(let y=1;y<cssHeight;y+=5)for(let x=1;x<cssWidth;x+=5){
  if(boundary(shape,x+.5-cssWidth/2,y+.5-cssHeight/2).distance>-bevel)continue;
  const rgb=sample(rect.x+x+(integerRaster?0:.5),rect.y+y+(integerRaster?0:.5)),L=luminance(rgb);n++;lum+=L;lum2+=L*L;sum=sum.map((v,i)=>v+rgb[i]);
  for(let i=0;i<3;i++){minRGB[i]=Math.min(minRGB[i],rgb[i]);maxRGB[i]=Math.max(maxRGB[i],rgb[i]);}
 }
 // A very small surface can have no interior grid sample. Use its local
 // center instead of silently treating the scene as black (legacy unchanged).
 if(n===0&&!legacyRaster){const rgb=sample(rect.x+cssWidth/2-(integerRaster ? .5 : 0),rect.y+cssHeight/2-(integerRaster ? .5 : 0)),L=luminance(rgb);sum=rgb;lum=L;lum2=L*L;n=1;minRGB=rgb;maxRGB=rgb;}
 n=Math.max(n,1);const ambient=sum.map(v=>v/n),mean=lum/n,variance=Math.max(0,lum2/n-mean*mean);
 const appearance=resolveAppearance(clamp(mean),cssWidth,cssHeight,legacyRaster?'legacy':recipe.appearancePolicy==='media'?'media':recipe.variant,appearanceState,now),dark=appearance.mode==='dark';
 // Copy frozen palette arrays once so the pixel hot loop uses ordinary packed arrays.
 const tint=[...(dark?recipe.tintDark:recipe.tintLight)],ink=[...(dark?recipe.inkDark:recipe.inkLight)];
 const [lightX,lightY]=recipe.light,reflection=recipe.reflection;
 const baseTint=opaque?1:clamp(recipe.tintOpacity+variance*1.1,.10,.65);
 const contrast=rgb=>{const a=luminance(rgb),b=luminance(ink);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
 // A held palette requires a coherent contrast tint, not an inset patch
 // starting exactly at the bevel's inner edge. Derive one conservative layer
 // strength from local RGB extrema so dark/light detail keeps its ordering.
 // Apply any residual correction *before* the directional rim to all pixels.
 // Use the same rule throughout the adaptive regular palette rather than
 // gating on the instantaneous threshold (which could reintroduce flicker).
 // Clear/opaque and legacy rendering keep their established appearance.
 const coherent=!opaque&&appearance.policy!=='stateless';
 const held=coherent&&dark!==(mean<APPEARANCE_POLICY.initial);
 const inkL=luminance(ink),tintL=luminance(tint),lightens=tintL>inkL;
 const onPaletteSide=rgb=>{const L=luminance(rgb);return lightens?(L+.05)/(inkL+.05):(inkL+.05)/(L+.05);};
 function neededTint(rgb,minimumTint){
  const meets=t=>onPaletteSide(rgb.map((v,i)=>mix(v,tint[i],t)))>=4.6;
  if(meets(minimumTint))return minimumTint;
  let lo=minimumTint,hi=1;
  for(let i=0;i<9;i++){const m=(lo+hi)/2;if(meets(m))hi=m;else lo=m;}
  return hi;
 }
 const surfaceTint=coherent?neededTint(lightens?minRGB:maxRGB,baseTint):baseTint;
 let minimum=21;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const localX=(x+.5)/outputScaleX,localY=(y+.5)/outputScaleY;
  const q=sampleOpticalRay(shape,localX-cssWidth/2,localY-cssHeight/2,ray);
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
 return {pixels,width:w,height:h,mode:appearance.mode,appearanceState:appearance,meanLuminance:mean,variance,baseTint,surfaceTint,heldAppearance:held,ink,tint,touchColor:touchColor(tint,ink),ambient,shadowAlpha:clamp(clamp(.08+size*.04+variance*2,.10,.34)*recipe.elevation),shadowDepth:(5+size*5)*recipe.elevation,shadowSpread:(14+size*10)*recipe.elevation,minimumContrast:minimum};
}
// Explicit application-owned scene canvas; does not capture arbitrary DOM.
export function mountGlassOptics(stage,scene,geometry,{paintScene,opaquePreference=false}={}){
 if(typeof opaquePreference!=='boolean')throw new TypeError('Expected boolean opaque preference');
 const layers=new Map();
 const preferences=[matchMedia('(prefers-reduced-transparency: reduce)'),matchMedia('(prefers-contrast: more)'),matchMedia('(forced-colors: active)')];
 let manualOpaque=opaquePreference,strength=1,scheduled=0,appearanceTimer=0,disposed=false;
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
 function render(){
  scheduled=0;if(disposed)return;clearTimeout(appearanceTimer);appearanceTimer=0;geometry.update();syncLayers();
  // The actual painted canvas box defines the source origin, not the stage's
  // border box. This includes fractional offsets, padding and scroll position.
  const b=scene.getBoundingClientRect(),ratio=window.devicePixelRatio||1;
  if(!b.width||!b.height)return;
  scene.width=Math.ceil(b.width*ratio);scene.height=Math.ceil(b.height*ratio);
  const scaleX=scene.width/b.width,scaleY=scene.height/b.height;
  const ctx=scene.getContext('2d',{willReadFrequently:true});ctx.setTransform(scaleX,0,0,scaleY,0,0);paintScene(ctx,b.width,b.height);
  const frame=ctx.getImageData(0,0,scene.width,scene.height),now=performance.now();let nextCheck=Infinity;
  const reduced=manualOpaque||preferences.some(query=>query.matches);
  for(const [el,entry] of layers){const {canvas}=entry;const g=geometry.geometryOf(el),r=el.getBoundingClientRect();if(!g||!r.width||!r.height){canvas.hidden=true;continue;}canvas.hidden=false;
   const material=geometry.materialOf?.(el)??(el.dataset.lens||'regular');
   if(entry.material!==material){entry.material=material;entry.appearance=undefined;}
   const result=renderLens(frame,{x:r.x-b.x,y:r.y-b.y,width:r.width,height:r.height},g.outer,{strength,reduced,material,rimThickness:g.thickness,pixelRatio:ratio,sceneScaleX:scaleX,sceneScaleY:scaleY,appearanceState:entry.appearance,now});
   entry.appearance=result.appearanceState;if(entry.appearance.nextCheckAt!==null)nextCheck=Math.min(nextCheck,entry.appearance.nextCheckAt);
   canvas.width=result.width;canvas.height=result.height;canvas.style.inset=-g.thickness+'px';canvas.style.width=r.width+'px';canvas.style.height=r.height+'px';
   canvas.getContext('2d').putImageData(new ImageData(result.pixels,result.width,result.height),0,0);
   el.style.color='rgb('+result.ink.join(',')+')';el.style.setProperty('--ag-touch-rgb',result.touchColor.join(','));el.style.setProperty('--ag-opaque-fill',result.tint.join(','));el.dataset.opaque=String(reduced||getMaterial(material).variant==='opaque');el.style.boxShadow='0 '+result.shadowDepth+'px '+result.shadowSpread+'px rgba('+result.ambient.map(v=>Math.round(v*.35)).join(',')+','+result.shadowAlpha+')';
   el.dataset.appearance=result.mode;el.dataset.appearancePolicy=result.appearanceState.policy;el.dataset.contrast=result.minimumContrast.toFixed(3);
  }
  if(Number.isFinite(nextCheck))appearanceTimer=setTimeout(invalidate,Math.max(0,nextCheck-performance.now()));
 }
 function invalidate(){if(!scheduled&&!disposed)scheduled=requestAnimationFrame(render)}
 const observer=new ResizeObserver(invalidate);observer.observe(stage);observer.observe(scene);for(const query of preferences)query.addEventListener('change',invalidate);
 let resolution;
 function watchResolution(){resolution?.removeEventListener('change',onResolution);resolution=matchMedia('(resolution: '+window.devicePixelRatio+'dppx)');resolution.addEventListener('change',onResolution);}
 function onResolution(){watchResolution();invalidate();}
 watchResolution();window.addEventListener('resize',invalidate);
 const mutations=new MutationObserver(records=>{
  if(records.some(r=>r.type==='attributes'||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches('[data-glass],[data-lens]')||n.querySelector('[data-glass],[data-lens]')))))invalidate();
 });
 mutations.observe(stage,{childList:true,subtree:true,attributes:true,attributeFilter:['data-glass','data-lens','data-radius','data-rim','data-gap']});
 // Ancestor scrolling changes sticky/fixed lens positions without resizing.
 document.addEventListener('scroll',invalidate,true);
 render();return {render,invalidate,getOpaquePreference:()=>manualOpaque,setOpaquePreference(value){if(typeof value!=='boolean')throw new TypeError('Expected boolean opaque preference');if(disposed||manualOpaque===value)return;manualOpaque=value;render();},resetAppearance(el){if(disposed)return;for(const [surface,entry] of layers)if(!el||el===surface)entry.appearance=undefined;invalidate();},setStrength:v=>{if(!Number.isFinite(v))throw new RangeError('Invalid strength');strength=clamp(v,0,2);render()},dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(scheduled);clearTimeout(appearanceTimer);mutations.disconnect();observer.disconnect();document.removeEventListener('scroll',invalidate,true);window.removeEventListener('resize',invalidate);resolution?.removeEventListener('change',onResolution);for(const query of preferences)query.removeEventListener('change',invalidate);for(const el of layers.keys())release(el);}};
}
