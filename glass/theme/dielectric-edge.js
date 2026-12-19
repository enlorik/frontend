/** A single rounded dielectric cross-section, evaluated in screen space.
 * No reference pixels, no texture, no stacked bevels. Environment is a fitted
 * mixture of diffuse light and pigment; this is a thin-shell approximation,
 * not full scene ray tracing.
 */
function dielectricBasis(u,v,w,h,r,p,width,offset,ior,rough){
  const qx=Math.abs(u)-(w/2-r),qy=Math.abs(v)-(h/2-r);
  let d,nx,ny;
  if(qx>0&&qy>0){
    const l=(qx**p+qy**p)**(1/p),gx=(qx/l)**(p-1),gy=(qy/l)**(p-1),g=Math.hypot(gx,gy);
    d=(l-r)/g;nx=Math.sign(u)*gx/g;ny=Math.sign(v)*gy/g;
  }else if(qx>qy){d=qx-r;nx=Math.sign(u);ny=0;}
  else{d=qy-r;nx=0;ny=Math.sign(v);}
  d-=offset;
  // Circular cross-section with smooth coverage across the silhouette.
  const t=Math.max(0,Math.min(1,1+d/width));
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
  const coverage=smooth((.8-d)/1.6);
  const c=Math.sqrt(Math.max(0,1-t*t));
  const ct=Math.sqrt(Math.max(0,1-(1-c*c)/(ior*ior)));
  const rs=(c-ior*ct)/(c+ior*ct),rp=(ior*c-ct)/(ior*c+ct);
  const F=(rs*rs+rp*rp)/2,F0=((ior-1)/(ior+1))**2;
  const reflect=Math.max(0,(F-F0)/(1-F0))*coverage;
  // Optical path length through the curved interface and Snell bending.
  const transmit=(1-F)*t*t*coverage;
  const bend=t*Math.max(0,1-c/(ior*ct));
  const caustic=Math.exp(-.5*((bend-.34)/rough)**2)*smooth(t*4)*coverage;
  // Smooth angular partition, no separate corner masks.
  const dirs=[(1-nx)/4,(1+nx)/4,(1-ny)/4,(1+ny)/4];
  return [reflect,transmit,caustic].flatMap(a=>dirs.map(b=>a*b));
}

/** A single continuous, two-sided optical interface. The residual bands model
 * unresolved reflection/transmission and the exterior penumbra; no bitmap.
 * All angular terms depend on the same continuous surface normal.
 */
function interfaceBasis(u,v,w,h,r,shape){
  const p=shape[0],qx=Math.abs(u)-(w/2-r),qy=Math.abs(v)-(h/2-r);
  let d,nx,ny;
  if(qx>0&&qy>0){
    const l=(qx**p+qy**p)**(1/p),gx=(qx/l)**(p-1),gy=(qy/l)**(p-1),g=Math.hypot(gx,gy);
    d=(l-r)/g;nx=Math.sign(u)*gx/g;ny=Math.sign(v)*gy/g;
  }else if(qx>qy){d=qx-r;nx=Math.sign(u);ny=0;}
  else{d=qy-r;nx=0;ny=Math.sign(v);}
  const L=Math.max(-nx,0),R=Math.max(nx,0),T=Math.max(-ny,0),B=Math.max(ny,0);
  const U=Math.max(-1,Math.min(1,2*u/w)),V=Math.max(-1,Math.min(1,2*v/h));
  const dirs=[L**3,R**3,T**3,B**3,2*L*T,2*R*T,2*L*B,2*R*B,L**3*V,R**3*V,T**3*U,B**3*U];
  const bands=Array.from({length:25},(_,i)=>Math.exp(-.5*((d-(-12+i))/.8)**2));
  const t=Math.max(0,Math.min(1,(14-Math.abs(d))/2));
  const taper=t*t*(3-2*t);
  return {d,terms:dielectricBasis(u,v,w,h,r,...shape).concat(dirs.flatMap(a=>bands.map(b=>a*b*taper)))};
}
function mountDielectricEdge(element,material){
  const layer=document.createElement('canvas');
  layer.className='glass-dielectric-edge';layer.setAttribute('aria-hidden','true');
  Object.assign(layer.style,{position:'absolute',pointerEvents:'none',zIndex:'1'});
  element.append(layer);
  const {shape,coefficients,anchor}=material;
  function draw(){
    const s=getComputedStyle(element),box=element.getBoundingClientRect(),w=parseFloat(s.width),h=parseFloat(s.height);
    if(!w||!h||!box.width)return;
    const r=Math.min(parseFloat(s.borderTopLeftRadius)||0,w/2,h/2),pad=15;
    const scale=box.width/w,fx=box.x/scale-Math.floor(box.x/scale+1e-6),fy=box.y/scale-Math.floor(box.y/scale+1e-6);
    const W=Math.ceil(w+fx)+pad*2,H=Math.ceil(h+fy)+pad*2;
    layer.width=W;layer.height=H;
    Object.assign(layer.style,{left:(-pad-fx-parseFloat(s.borderLeftWidth))+'px',top:(-pad-fy-parseFloat(s.borderTopWidth))+'px',width:W+'px',height:H+'px'});
    const ctx=layer.getContext('2d'),im=ctx.createImageData(W,H);
    for(let y=0;H>y;y++)for(let x=0;W>x;x++){
      const u=x+.5-pad-fx-w/2,v=y+.5-pad-fy-h/2;
      if(Math.min(w/2-Math.abs(u),h/2-Math.abs(v))>r+15)continue;
      const {d,terms}=interfaceBasis(u,v,w,h,r,shape);
      if(Math.abs(d)>=14)continue;
      const delta=[0,0,0];
      for(let k=0;terms.length>k;k++)for(let c=0;3>c;c++)delta[c]+=terms[k]*coefficients[k*3+c];
      const alpha=Math.min(.85,Math.max(...delta.map((z,c)=>z>=0?z/Math.max(1,255-anchor[c]):-z/Math.max(1,anchor[c]))));
      if(alpha<=1e-6)continue;
      const i=(y*W+x)*4;
      for(let c=0;3>c;c++)im.data[i+c]=anchor[c]+delta[c]/alpha;
      im.data[i+3]=255*alpha;
    }
    ctx.putImageData(im,0,0);
  }
  draw();const observer=new ResizeObserver(draw);observer.observe(element);
  window.addEventListener('resize',draw);
  return ()=>{observer.disconnect();window.removeEventListener('resize',draw);layer.remove()};
}
