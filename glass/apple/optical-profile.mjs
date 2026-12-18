import {boundary} from './geometry.mjs';
import {validateOpticalStrength,validateProfile,MATERIAL_LIMITS} from './presets.mjs';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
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
export function sampleOpticalRay(shape,x,y,{bevel,ior,strength,profile}){
 const {distance:d,normal:[nx,ny]}=boundary(shape,x,y);
 const t=clamp(1+d/bevel),sinI=incidenceSine(t,profile),cosI=Math.sqrt(1-sinI*sinI),sinT=sinI/ior,cosT=Math.sqrt(1-sinT*sinT);
 const shift=bevel*Math.tan(Math.asin(sinI)-Math.asin(sinT))*strength*1.6;
 const rs=(cosI-ior*cosT)/(cosI+ior*cosT),rp=(ior*cosI-cosT)/(ior*cosI+cosT);
 return {d,nx,ny,dx:-nx*shift,dy:-ny*shift,fresnel:(rs*rs+rp*rp)/2};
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
