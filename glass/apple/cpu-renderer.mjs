import {boundary} from './geometry.mjs';
import {getMaterial,validateOpticalStrength} from './presets.mjs';
import {luminance,touchColor,resolveAppearance,APPEARANCE_POLICY} from './appearance.mjs';
import {sampleOpticalRay,rimLighting} from './optical-profile.mjs';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
function read(frame,x,y){
 const {width:w,height:h,data}=frame;x=clamp(x,0,w-1);y=clamp(y,0,h-1);
 const X=Math.floor(x),Y=Math.floor(y),X1=Math.min(X+1,w-1),Y1=Math.min(Y+1,h-1),fx=x-X,fy=y-Y;
 return [0,1,2].map(c=>mix(mix(data[(Y*w+X)*4+c],data[(Y*w+X1)*4+c],fx),mix(data[(Y1*w+X)*4+c],data[(Y1*w+X1)*4+c],fx),fy));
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

// Synchronous owned-scene backend; no DOM reads, writes or retained resources.
export const cpuSceneBackend=Object.freeze({render:renderLens});
