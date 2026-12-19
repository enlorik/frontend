import {getMaterial,validateOpticalStrength} from './presets.mjs';
import {lensSample} from './optical-profile.mjs';
import {glassGeometry} from './geometry.mjs';

// An SVG-only C1 guard returns to a neutral coordinate at the silhouette:
 // browser filter rasterization otherwise samples a partially covered source
 // pixel at the exact rounded clip. The ray is unchanged inside the guard.
export function sampleSvgRay(shape,x,y,ray){
 const q=lensSample(shape,x,y,ray),guard=Math.min(3,ray.bevel/3);
 const t=Math.max(0,Math.min(1,-q.d/guard)),weight=t*t*(3-2*t);
 return {...q,dx:q.dx*weight,dy:q.dy*weight};
}
// The same smooth ray field as the CPU reference. Only the displacement is
// encoded here: tint, scattering and directional reflection remain separate.
export function buildDisplacementMap(shape,{material='regular',strength=1,pixelRatio=1}={}){
 const recipe=getMaterial(material);validateOpticalStrength(strength);
 if(!shape||!Number.isFinite(pixelRatio)||pixelRatio<1||pixelRatio>3)throw new RangeError('Expected shape and map DPR 1..3');
 const {width:w,height:h,radius}=shape;
 const verified=glassGeometry(w,h,{radius});
 if(verified.outer.radius!==radius)throw new RangeError('Invalid shape radius');
 const width=Math.ceil(w*pixelRatio),height=Math.ceil(h*pixelRatio);
 if(width*height>4e6)throw new RangeError('Displacement map exceeds prototype memory budget');
 const size=Math.max(.45,Math.min(1.8,Math.sqrt(w*h)/240));
 // Do not drive a curved corner past its own centre; the square case
 // keeps the shared straight-edge field, with a nondifferentiable corner.
 const bevel=Math.min((8+size*5)*recipe.depth*1.5,Math.min(w,h)*.18,Math.min(w,h)/2,radius||Infinity);
 const unit={bevel,ior:recipe.ior,strength:1,profile:recipe.profile};
 // A strong inward shift can reverse the source coordinate at the bevel.
 // Bound the *sampled* normal Jacobian, with headroom for raster error.
 // This is a conservative prototype policy, not a change to the CPU model.
 const steps=512,step=bevel/steps;
 let maxSlope=0,previous=lensSample(shape,w/2-bevel,0,unit).dx;
 for(let i=1;i<=steps;i++){
  const next=lensSample(shape,w/2-bevel+i*step,0,unit).dx;
  maxSlope=Math.max(maxSlope,(previous-next)/step);previous=next;
 }
 const safeStrength=maxSlope>0?.45/maxSlope:strength;
 const ray={bevel,ior:recipe.ior,strength:recipe.variant==='opaque'?0:Math.min(strength,safeStrength),profile:recipe.profile};
 const edge=lensSample(shape,w/2,0,ray);
 // Headroom keeps the signed offset away from channel clipping. PNG uses
 // 128 as neutral; the filter explicitly subtracts half a quantization step.
 const scale=Math.max(1,Math.hypot(edge.dx,edge.dy)*2.1);
 const data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const q=sampleSvgRay(shape,(x+.5)*w/width-w/2,(y+.5)*h/height-h/2,ray);
  const k=(y*width+x)*4;
  // The C1 guard is neutral on both sides of the actual silhouette.
  // The caller's rounded clip, not the displacement image, masks exterior.
  data[k]=128+Math.round(q.dx*255/scale);
  data[k+1]=128+Math.round(q.dy*255/scale);
  data[k+2]=128;data[k+3]=255;
 }
 return {width,height,data,scale,ray,requestedStrength:strength,normalSlope:maxSlope*ray.strength,cssWidth:w,cssHeight:h};
}
const NS='http://www.w3.org/2000/svg';
let serial=0;
function element(name,attributes={}){
 const e=document.createElementNS(NS,name);for(const [k,v] of Object.entries(attributes))e.setAttribute(k,String(v));return e;
}
// The caller supplies one original controlled SVG source layer in user-space
// coordinates [0,shape.width]×[0,shape.height]. Keep labels outside that group.
// The mount creates one filter only. Caller owns the surface clip and artwork.
export function mountSvgDisplacement(svg,source,shape,options={}){
 if(!svg.contains(source))throw new TypeError('Source must belong to SVG');
 const old=source.getAttribute('filter'),id='ag-displacement-'+(++serial);
 const defs=element('defs'),filter=element('filter',{id,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse',x:0,y:0,width:shape.width,height:shape.height,'color-interpolation-filters':'sRGB'});
 const image=element('feImage',{x:0,y:0,width:shape.width,height:shape.height,preserveAspectRatio:'none',result:'encoded'});
 const neutral=element('feComponentTransfer',{in:'encoded',result:'offset'});
 for(const channel of ['R','G'])neutral.append(element('feFunc'+channel,{type:'linear',slope:1,intercept:-.5/255}));
 const displacement=element('feDisplacementMap',{in:'SourceGraphic',in2:'offset',xChannelSelector:'R',yChannelSelector:'G'});
 filter.append(image,neutral,displacement);defs.append(filter);
 let disposed=false,enabled=options.enabled??false,strength=options.strength??1,map;
 if(typeof enabled!=='boolean')throw new TypeError('Expected boolean enabled option');
 function update(){
  map=buildDisplacementMap(shape,{...options,strength});
  const canvas=document.createElement('canvas');canvas.width=map.width;canvas.height=map.height;
  canvas.getContext('2d').putImageData(new ImageData(map.data,map.width,map.height),0,0);
  image.setAttribute('href',canvas.toDataURL());displacement.setAttribute('scale',String(map.scale));
 }
 function apply(){if(enabled)source.setAttribute('filter','url(#'+id+')');else if(old===null)source.removeAttribute('filter');else source.setAttribute('filter',old);}
 update();svg.prepend(defs);apply();
 return {getMap:()=>map,setEnabled(value){if(typeof value!=='boolean')throw new TypeError('Expected boolean');if(!disposed){enabled=value;apply();}},
 setStrength(value){validateOpticalStrength(value);if(!disposed){strength=value;update();}},
 dispose(){if(disposed)return;disposed=true;enabled=false;apply();defs.remove();map=null;}};
}
