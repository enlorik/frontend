import {boundary} from './geometry.mjs';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
export const luminance=rgb=>rgb.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
export function lensSample(shape,x,y,{bevel=10,ior=1.45,strength=1}={}){
 const {distance:d,normal:[nx,ny]}=boundary(shape,x,y);
 const t=clamp(1+d/bevel),sinI=t*.94,cosI=Math.sqrt(1-sinI*sinI),sinT=sinI/ior,cosT=Math.sqrt(1-sinT*sinT);
 const shift=bevel*Math.tan(Math.asin(sinI)-Math.asin(sinT))*strength*1.6;
 const rs=(cosI-ior*cosT)/(cosI+ior*cosT),rp=(ior*cosI-cosT)/(ior*cosI+cosT);
 return {d,nx,ny,dx:-nx*shift,dy:-ny*shift,fresnel:(rs*rs+rp*rp)/2};
}
function read(frame,x,y){
 const {width:w,height:h,data}=frame;x=clamp(x,0,w-1);y=clamp(y,0,h-1);
 const X=Math.floor(x),Y=Math.floor(y),X1=Math.min(X+1,w-1),Y1=Math.min(Y+1,h-1),fx=x-X,fy=y-Y;
 return [0,1,2].map(c=>mix(mix(data[(Y*w+X)*4+c],data[(Y*w+X1)*4+c],fx),mix(data[(Y1*w+X)*4+c],data[(Y1*w+X1)*4+c],fx),fy));
}
export function renderLens(frame,rect,shape,{strength=1,reduced=false,clear=false}={}){
 const w=Math.ceil(rect.width),h=Math.ceil(rect.height),pixels=new Uint8ClampedArray(w*h*4);
 const size=clamp(Math.sqrt(w*h)/240,.45,1.8);
 const bevel=Math.min(8+size*5,Math.min(w,h)*.18),blur=clear?0:1+size*.7;
 let sum=[0,0,0],lum=0,lum2=0,n=0;
 for(let y=1;y<h;y+=5)for(let x=1;x<w;x+=5){
  if(boundary(shape,x+.5-w/2,y+.5-h/2).distance>-bevel)continue;
  const rgb=read(frame,rect.x+x,rect.y+y),L=luminance(rgb);n++;lum+=L;lum2+=L*L;sum=sum.map((v,i)=>v+rgb[i]);
 }
 n=Math.max(n,1);const ambient=sum.map(v=>v/n),mean=lum/n,variance=Math.max(0,lum2/n-mean*mean),dark=mean<.28;
 const tint=dark?[18,27,42]:[248,250,253],ink=dark?[255,255,255]:[19,34,48];
 const baseTint=reduced?1:clamp((clear?.10:.23)+variance*1.1,.10,.65);
 const contrast=rgb=>{const a=luminance(rgb),b=luminance(ink);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
 let minimum=21;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const q=lensSample(shape,x+.5-w/2,y+.5-h/2,{bevel,strength:reduced?0:strength});
  if(q.d>=.5)continue;
  const sx=rect.x+x+q.dx,sy=rect.y+y+q.dy;
  let rgb=read(frame,sx,sy);
  if(blur&&!reduced){const taps=[[blur,0],[-blur,0],[0,blur],[0,-blur]];for(const [a,b] of taps){const s=read(frame,sx+a,sy+b);rgb=rgb.map((v,i)=>v+s[i]);}rgb=rgb.map(v=>v/5);}
  rgb=rgb.map((v,i)=>mix(v,tint[i],baseTint));
  if(!reduced){
   const lit=clamp(-.55*q.nx-.83*q.ny+.15),opposite=clamp(.55*q.nx+.83*q.ny);
   const rim=Math.exp(-.5*((q.d+.65)/.55)**2),inner=Math.exp(-.5*((q.d+2.2)/.72)**2);
   const spec=clamp((.15+.72*lit)*rim*(.7+q.fresnel));
   rgb=rgb.map((v,i)=>mix(mix(v,dark?ambient[i]*.32:ambient[i]*.62,inner*opposite*.30),255,spec));
  }
  if(q.d < -bevel){let lo=0,hi=1;if(contrast(rgb)<4.6){for(let i=0;i<9;i++){const m=(lo+hi)/2;if(contrast(rgb.map((v,j)=>mix(v,tint[j],m)))>=4.6)hi=m;else lo=m;}rgb=rgb.map((v,j)=>mix(v,tint[j],hi));}minimum=Math.min(minimum,contrast(rgb.map(Math.round)));}
  const k=(y*w+x)*4;pixels.set([...rgb,255*smooth(.5-q.d)],k);
 }
 return {pixels,width:w,height:h,mode:dark?'dark':'light',ink,ambient,shadowAlpha:clamp(.08+size*.04+variance*2,.10,.34),shadowDepth:5+size*5,shadowSpread:14+size*10,minimumContrast:minimum};
}
// Explicit application-owned scene canvas; does not capture arbitrary DOM.
export function mountGlassOptics(stage,scene,geometry,{paintScene}={}){
 const elements=[...stage.querySelectorAll('[data-lens]')],layers=new Map();
 const preference=matchMedia('(prefers-reduced-transparency: reduce)');let strength=1,scheduled=0,disposed=false;
 for(const el of elements){const canvas=document.createElement('canvas');canvas.className='ag-optical-layer';canvas.setAttribute('aria-hidden','true');el.prepend(canvas);layers.set(el,canvas);}
 function render(){
  scheduled=0;if(disposed)return;geometry.update();
  const b=stage.getBoundingClientRect(),w=Math.ceil(b.width),h=Math.ceil(b.height);if(!w||!h)return;
  scene.width=w;scene.height=h;const ctx=scene.getContext('2d',{willReadFrequently:true});paintScene(ctx,w,h);
  const frame=ctx.getImageData(0,0,w,h);
  for(const [el,canvas] of layers){const g=geometry.geometryOf(el),r=el.getBoundingClientRect();if(!g)continue;
   const result=renderLens(frame,{x:r.x-b.x,y:r.y-b.y,width:r.width,height:r.height},g.outer,{strength,reduced:preference.matches,clear:el.dataset.lens==='clear'});
   canvas.width=result.width;canvas.height=result.height;canvas.style.inset=-g.thickness+'px';canvas.style.width=r.width+'px';canvas.style.height=r.height+'px';
   canvas.getContext('2d').putImageData(new ImageData(result.pixels,result.width,result.height),0,0);
   el.style.color='rgb('+result.ink.join(',')+')';el.style.boxShadow='0 '+result.shadowDepth+'px '+result.shadowSpread+'px rgba('+result.ambient.map(v=>Math.round(v*.35)).join(',')+','+result.shadowAlpha+')';
   el.dataset.appearance=result.mode;el.dataset.contrast=result.minimumContrast.toFixed(3);
  }
 }
 function invalidate(){if(!scheduled&&!disposed)scheduled=requestAnimationFrame(render)}
 const observer=new ResizeObserver(invalidate);observer.observe(stage);elements.forEach(e=>observer.observe(e));preference.addEventListener('change',invalidate);
 stage.addEventListener('scroll',invalidate,true);
 render();return {render,invalidate,setStrength:v=>{strength=clamp(v,0,2);render()},dispose(){disposed=true;cancelAnimationFrame(scheduled);observer.disconnect();stage.removeEventListener('scroll',invalidate,true);preference.removeEventListener('change',invalidate);for(const [el,c] of layers){c.remove();el.style.removeProperty('color');el.style.removeProperty('box-shadow');delete el.dataset.appearance;delete el.dataset.contrast;}}};
}
