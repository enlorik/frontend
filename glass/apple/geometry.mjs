import {getMaterial} from './presets.mjs';
// Canonical concentric rounded-rectangle geometry, in CSS pixels.
export function glassGeometry(width,height,{radius=24,thickness=1.5}={}) {
  if (![width,height,radius,thickness].every(Number.isFinite)||width<=0||height<=0||radius<0||thickness<=0) throw new RangeError('Invalid glass geometry');
  const half=Math.min(width,height)/2;
  const r=Math.min(radius,half);
  // Preserve a nonempty interior and concentric curved corners.
  const t=Math.min(thickness,half/2,r>0?r:Infinity);
  const outer=Object.freeze({width,height,radius:r});
  const inner=Object.freeze({width:width-2*t,height:height-2*t,radius:Math.max(0,r-t)});
  return Object.freeze({outer,inner,thickness:t});
}
// x,y are relative to the shape centre. True Euclidean signed distance.
export function boundary(shape,x,y) {
  const {width:w,height:h,radius:r}=shape;
  const qx=Math.abs(x)-(w/2-r),qy=Math.abs(y)-(h/2-r);
  const ax=Math.max(qx,0),ay=Math.max(qy,0),length=Math.hypot(ax,ay);
  const d=length+Math.min(Math.max(qx,qy),0)-r;
  const sx=x<0?-1:1,sy=y<0?-1:1;
  const normal=length>0?[sx*ax/length,sy*ay/length]:qx>=qy?[sx,0]:[0,sy];
  return {distance:d,normal};
}
export function sampleRim(geometry,x,y) {
  const outer=boundary(geometry.outer,x,y),inner=boundary(geometry.inner,x,y);
  return {outerDistance:outer.distance,innerDistance:inner.distance,normal:outer.normal,inRim:outer.distance<=0&&inner.distance>=0};
}
export function insetRadius(radius,inset) {return Math.max(0,radius-inset);}
// All CSS geometry is written by the same model. Nested shapes must be direct
// children of a padded shell with data-radius="nested" and equal edge insets.
export function mountGlassGeometry(root,{materialFor=element=>element.dataset.lens||'regular'}={}) {
  const elements=Array.from(root.querySelectorAll('[data-glass]'));
  const values=new Map();
  function update(){
    for(const element of elements){
      const box=element.getBoundingClientRect();
      if(!box.width||!box.height)continue;
      const material=getMaterial(materialFor(element));
      const mode=element.dataset.radius??String(material.radius),parent=values.get(element.parentElement);
      if(mode==='nested'&&!parent)throw new Error('Nested glass requires a direct glass parent');
      const radius=mode==='capsule'?Math.min(box.width,box.height)/2:mode==='nested'?insetRadius(parent.geometry.outer.radius,parent.geometry.thickness+parent.gap):Number(mode);
      const gap=Number(element.dataset.gap??12);
      if(!Number.isFinite(gap)||gap<0)throw new RangeError('Invalid glass gap');
      const requested=glassGeometry(box.width,box.height,{radius,thickness:Number(element.dataset.rim??material.rimThickness)});
      const rim=requested.thickness+'px';
      if(element.style.getPropertyValue('--ag-rim')!==rim)element.style.setProperty('--ag-rim',rim);
      const actual=Number.parseFloat(getComputedStyle(element).borderTopWidth);
      const geometry=glassGeometry(box.width,box.height,{radius,thickness:actual||requested.thickness});
      const style=element.style;
      for(const [key,value] of Object.entries({'--ag-radius':geometry.outer.radius,'--ag-inner-radius':geometry.inner.radius,'--ag-gap':gap})){
        const px=value+'px';if(style.getPropertyValue(key)!==px)style.setProperty(key,px);
      }
      values.set(element,{geometry,gap,material});
    }
  }
  update();const observer=new ResizeObserver(update);elements.forEach(e=>observer.observe(e));
  return {update,geometryOf:element=>values.get(element)?.geometry,materialOf:element=>values.get(element)?.material,dispose:()=>observer.disconnect()};
}
