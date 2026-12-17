/** Normalized elliptical Gaussian pigment: sigma is a fraction of the surface size. */
export function pigment({x=.65,y=.65,sx=.35,sy=.35,rgb=[170,207,197],alpha=.7}={}) {
  if(!(sx>0 && sy>0 && alpha>=0 && alpha<=1) || rgb.length!==3 || ![x,y,sx,sy,alpha,...rgb].every(Number.isFinite) || rgb.some(v=>v<0||v>255)) throw new RangeError('Invalid pigment');
  const stops=Array.from({length:11},(_,i)=>'rgba('+rgb.join(',')+','+(i===10?0:(alpha*Math.exp(-.5*(3.5*i/10)**2)).toFixed(5))+') '+(i*10)+'%');
  return 'radial-gradient(ellipse '+(350*sx)+'% '+(350*sy)+'% at '+(100*x)+'% '+(100*y)+'%, '+stops.join(', ')+')';
}
export function paint(element,{lobes=[{}],base='linear-gradient(145deg,#fcfaf5,#eaece5)'}={}) {
  element.style.setProperty('--glass-paint',[...lobes.map(pigment),base].join(','));
}

/** Procedural bevel profile. Inputs are rounded-rectangle geometry only. */
export function mountOpticalProfile(element) {
  const coefficients = [
    [1.02869,-.86778,-.83587,-6.2224,5.03537,.75335,2.13587,1.88668],
    [-2.50047,.98533,-1.09528,1.66359,2.42605,3.08966,2.31163,1.17427],
    [.7136,-.32592,-.71455,1.94117,-2.23556,3.14724,.4987,2.10527],
    [-1.73022,.66186,-4.55278,1.19593,.21146,1.56299,.39799,-.32428]
  ];
  // Shared RGB residual profile, with conservative luminance and chroma gains.
  const colorCoefficients = [
    [0.21431,0.26454,-0.01427],
    [-0.12763,0.00985,-0.02636],
    [0.11239,-0.11766,-0.30595],
    [-0.43932,-0.47459,-0.30405],
    [0.25075,0.8746,0.71942],
    [0.40484,0.24768,0.2625],
    [0.35629,0.36712,0.36385],
    [0.49289,0.35408,0.34524],
    [-0.0427,-0.37634,-0.07199],
    [-0.29528,0.18292,0.25253],
    [-0.07629,0.03011,-0.15007],
    [0.02075,0.15469,0.29749],
    [-0.07578,0.28419,0.39803],
    [0.10388,0.22194,0.25658],
    [0.26009,0.0743,0.18657],
    [0.08612,0.30081,0.16899],
    [0.1387,0.11639,0.14638],
    [0.1241,0.08456,-0.38138],
    [0.05006,-0.08377,-0.12788],
    [0.27791,0.18863,-0.00687],
    [-0.52199,-0.0101,-0.05552],
    [0.34682,0.5406,0.57155],
    [0.22767,0.19697,0.14951],
    [0.43924,0.4157,0.29414],
    [-0.07454,-0.22856,-0.06054],
    [0.02554,0.24759,-0.32068],
    [-0.73542,-0.02449,-0.1888],
    [-0.28258,0.29257,0.08043],
    [-0.18258,0.23184,0.31502],
    [0.0211,0.23664,0.09975],
    [0.12837,0.21525,0.04697],
    [-0.09255,0.09935,-0.11966]
  ];
  const anchor = [240,242,237];
  const centers = [-7,-5,-3,-1,1,3,5,7], sigma = 1.2, strength = .65, pad = 8;
  const canvas = document.createElement('canvas');
  canvas.className = 'glass-profile';
  canvas.setAttribute('aria-hidden','true');
  element.append(canvas);
  function draw() {
    const w=element.offsetWidth,h=element.offsetHeight;
    if (!w || !h) return;
    const r=Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius)||0,w/2,h/2);
    canvas.width=w+2*pad; canvas.height=h+2*pad;
    const ctx=canvas.getContext('2d');
    if (!ctx) return;
    const im=ctx.createImageData(canvas.width,canvas.height);
    const correction=ctx.createImageData(canvas.width,canvas.height);
    for(let y=0;canvas.height > y;y++) for(let x=0;canvas.width > x;x++) {
      const u=x+.5-pad-w/2,v=y+.5-pad-h/2;
      const qx=Math.abs(u)-(w/2-r),qy=Math.abs(v)-(h/2-r);
      const a=Math.max(qx,0),b=Math.max(qy,0),den=Math.hypot(a,b);
      const d=den+Math.min(Math.max(qx,qy),0)-r;
      if(Math.abs(d)>8) continue;
      const nx=Math.sign(u)*(den?a/den:qx>=qy?1:0),ny=Math.sign(v)*(den?b/den:qy>qx?1:0);
      const weights=[Math.max(-nx,0)**2,Math.max(nx,0)**2,Math.max(-ny,0)**2,Math.max(ny,0)**2];
      let delta=0;
      const colorDelta=[0,0,0];
      for(let j=0;j<4;j++) for(let k=0;k<centers.length;k++) {
        const basis=weights[j]*Math.exp(-.5*((d-centers[k])/sigma)**2);
        delta+=basis*coefficients[j][k];
        for(let c=0;c<3;c++) colorDelta[c]+=basis*colorCoefficients[j*8+k][c];
      }
      delta*=strength;
      const rgb=delta>0?[255,255,255]:[100,130,135];
      const alpha=Math.min(.65,Math.abs(delta)/(delta>0?30:120)),p=(y*canvas.width+x)*4;
      im.data[p]=rgb[0];im.data[p+1]=rgb[1];im.data[p+2]=rgb[2];im.data[p+3]=255*alpha;
      // Convert the signed RGB correction into a bounded source-over layer.
      const ca=Math.min(.65,Math.max(...colorDelta.map((v,c)=>v>=0?v/(255-anchor[c]):-v/anchor[c])));
      if(ca>0) {
        for(let c=0;c<3;c++) correction.data[p+c]=anchor[c]+colorDelta[c]/ca;
        correction.data[p+3]=255*ca;
      }
    }
    ctx.putImageData(im,0,0);
    // Composite on a detached, geometry-generated canvas; no second DOM layer.
    const overlay=document.createElement('canvas');
    overlay.width=canvas.width;overlay.height=canvas.height;
    overlay.getContext('2d').putImageData(correction,0,0);
    ctx.drawImage(overlay,0,0);
  }
  draw();
  const observer=new ResizeObserver(draw);
  observer.observe(element);
  return ()=>{observer.disconnect();canvas.remove()};
}

/** Geometry-only nonnegative light mixture; coefficients fitted offline, no image input. */
export const CONTROL_LIGHT_PROFILES = {"shell":[[0,0.001818,0],[0.109735,0,0],[0,0.079673,0],[0.04284,0.034373,0],[0.52779,0,0],[0.363106,0,0],[0.307737,0,0],[0.053928,0,0],[0.732446,0.200219,0],[0.884755,0.117864,0],[0.544469,0.204582,0],[0.148807,0.062162,0.040637],[0.161251,0.041388,0.060784],[0.019335,0.046521,0.107313],[0.005168,0,0],[0,0.002939,0],[0,0.047329,0],[0.30855,0,0],[0.240229,0,0],[0.124145,0,0],[0.128762,0.011314,0],[0.132246,0,0],[0,0.058618,0],[0.104347,0.038762,0.060354],[0.053352,0.002096,0.024954],[0.101592,0,0],[0.017732,0,0.003426],[0.045895,0,0.009392]],"raised":[[0.060752,0.076044,0],[0.063057,0.073507,0],[0.08076,0.038135,0],[0.112187,0,0],[0.411835,0.069826,0],[0.489949,0.072241,0],[0.442613,0.020731,0],[0.1963,0.048981,0],[0.137968,0.030447,0],[0.014821,0,0],[0.476327,0.21835,0.009241],[0.079843,0,0],[0.121752,0,0],[0.769714,0.22908,0.042941],[0.078096,0.074544,0],[0,0.06435,0],[0,0.067041,0],[0,0.022733,0.022898],[0,0.047079,0.19873],[0.316151,0.025612,0.000174],[0.532366,0,0],[0,0.004265,0],[0.005078,0,0],[0.131905,0,0],[0,0.389354,0.29878],[0.169726,0,0.301024],[0,0.060278,0],[0,0,0]],"track":[[0.097296,0.063024,0],[0.12186,0.17404,0],[0,0.086414,0],[0.557484,0.051923,0],[0.444564,0,0],[0.051723,0,0],[0.115893,0,0],[0.268944,0.100509,0],[0,0.048655,0],[0.163075,0,0],[0.915661,0.19435,0],[0,0.038499,0.010193],[0,0.023097,0.029994],[0,0.034658,0.031613],[0,0.018326,0],[0.0015,0.013396,0],[0.074956,0,0],[0.039836,0.003147,0],[0.187297,0.028598,0],[0.032199,0.000027,0],[0,0.005034,0],[0,0.020866,0],[0.472604,0.015645,0],[0,0,0],[0.181994,0.087499,0],[0.018994,0.013775,0],[0,0.001925,0],[0.071928,0.021922,0]]};
export function mountControlOptics(element, coefficients, gain=1, warm=false) {
  const canvas=document.createElement('canvas');canvas.className='glass-control-profile';canvas.setAttribute('aria-hidden','true');
  Object.assign(canvas.style,{position:'absolute',pointerEvents:'none',zIndex:'2'});element.append(canvas);
  const pad=8, centers=[-6,-4,-2,0,2,4,6], sigma=1.1;
  const palette=warm?[[255,255,255],[100,90,82],[250,195,181]]:[[255,255,255],[75,110,105],[155,220,218]];
  function draw(){
    const s=getComputedStyle(element),box=element.getBoundingClientRect(),w=parseFloat(s.width),h=parseFloat(s.height);
    if(!w||!h||!box.width)return;
    const scale=box.width/w, x=box.x/scale,y=box.y/scale,fx=x-Math.floor(x+1e-6),fy=y-Math.floor(y+1e-6);
    const ellipse=s.borderTopLeftRadius.includes('%'),r=Math.min(parseFloat(s.borderTopLeftRadius)||0,w/2,h/2);
    const W=Math.ceil(w+fx)+2*pad,H=Math.ceil(h+fy)+2*pad;
    canvas.width=W;canvas.height=H;
    Object.assign(canvas.style,{left:(-pad-fx-parseFloat(s.borderLeftWidth))+'px',top:(-pad-fy-parseFloat(s.borderTopWidth))+'px',width:W+'px',height:H+'px'});
    const ctx=canvas.getContext('2d');if(!ctx)return;const im=ctx.createImageData(W,H);
    for(let j=0;H>j;j++)for(let i=0;W>i;i++){
      const u=i+.5-pad-fx-w/2,v=j+.5-pad-fy-h/2;
      let d,nx,ny;
      if(ellipse){const a=w/2,b=h/2,k0=Math.hypot(u/a,v/b),k1=Math.hypot(u/(a*a),v/(b*b));d=k1<1e-8?-Math.min(a,b):k0*(k0-1)/k1;nx=k1?u/(a*a*k1):0;ny=k1?v/(b*b*k1):0}
      else{const qx=Math.abs(u)-(w/2-r),qy=Math.abs(v)-(h/2-r),a=Math.max(qx,0),b=Math.max(qy,0),den=Math.hypot(a,b);d=den+Math.min(Math.max(qx,qy),0)-r;nx=Math.sign(u)*(den?a/den:qx>=qy?1:0);ny=Math.sign(v)*(den?b/den:qy>qx?1:0)}
      if(Math.abs(d)>7)continue;
      const dirs=[Math.max(-nx,0)**2,Math.max(nx,0)**2,Math.max(-ny,0)**2,Math.max(ny,0)**2],weights=[0,0,0];
      for(let k=0;4>k;k++)for(let l=0;7>l;l++){const z=dirs[k]*Math.exp(-.5*((d-centers[l])/sigma)**2)*gain;for(let c=0;3>c;c++)weights[c]+=z*coefficients[k*7+l][c]}
      const total=weights.reduce((a,b)=>a+b,0);if(total<=0)continue;const p=(j*W+i)*4;
      for(let c=0;3>c;c++)im.data[p+c]=weights.reduce((sum,z,k)=>sum+z*palette[k][c],0)/total;
      im.data[p+3]=255*Math.min(.65,total);
    }
    ctx.putImageData(im,0,0);
  }
  draw();const observer=new ResizeObserver(draw);observer.observe(element);return ()=>{observer.disconnect();canvas.remove()};
}

/** Optional shared control material. Host must be positioned and use border-box sizing. */
export function paintControlOptics(element,{kind='shell',warm=false}={}) {
  const gain={shell:.8,raised:.5,track:1}[kind];
  if(gain===undefined)throw new RangeError('Unknown control material');
  return mountControlOptics(element,CONTROL_LIGHT_PROFILES[kind],gain,warm);
}

/** Mount a surface's decorative stack once, with caller-owned layout and content. */
const surfaceMounts = new WeakMap();
export function mountGlassSurface(element) {
  const existing = surfaceMounts.get(element);
  if (existing) return existing;
  const names = ['glass-caustic','glass-occlusion','glass-rim-depth','glass-rim-channel','glass-glint'];
  const found = names.map(name => element.querySelector(':scope > .' + name));
  if (found.some(Boolean) && !found.every(Boolean)) throw new Error('Incomplete glass decoration stack');
  const added = [];
  if (!found.some(Boolean)) {
    const fragment = document.createDocumentFragment();
    for (const name of names) {
      const node = document.createElement('span');
      node.className = name; node.setAttribute('aria-hidden','true');
      fragment.append(node); added.push(node);
    }
    element.prepend(fragment);
  }
  const disposeProfile = mountOpticalProfile(element);
  const dispose = () => {
    if (surfaceMounts.get(element) !== dispose) return;
    disposeProfile(); added.forEach(node => node.remove()); surfaceMounts.delete(element);
  };
  surfaceMounts.set(element,dispose);
  return dispose;
}


/** Geometry-based directional reflection, calibrated with a signed Gaussian basis.
 * 12 direction/position terms x 13 normal distances x 3 channels.
 * Material parameters are not a raster; caller supplies a measured profile.
 */
export function mountRimReflection(element, {anchor,coefficients}, gain=1, {depth=10,zIndex=1,exclude=null}={}) {
  if(anchor.length!==3||coefficients.length!==468||![...anchor,...coefficients,gain].every(Number.isFinite))throw new RangeError('Invalid rim material');
  const layer=document.createElement('canvas');
  layer.className='glass-rim-reflection';layer.setAttribute('aria-hidden','true');
  Object.assign(layer.style,{position:'absolute',pointerEvents:'none',zIndex:String(zIndex)});
  element.append(layer);
  const distance = (u,v,w,h,r,ellipse) => {
    if(ellipse){
      const a=w/2,b=h/2,k0=Math.hypot(u/a,v/b),k1=Math.hypot(u/(a*a),v/(b*b));
      return k1>1e-8?[k0*(k0-1)/k1,u/(a*a*k1),v/(b*b*k1)]:[-Math.min(a,b),0,0];
    }
    const qx=Math.abs(u)-(w/2-r),qy=Math.abs(v)-(h/2-r),a=Math.max(qx,0),b=Math.max(qy,0),den=Math.hypot(a,b);
    return [den+Math.min(Math.max(qx,qy),0)-r,Math.sign(u)*(den?a/den:qx>=qy?1:0),Math.sign(v)*(den?b/den:qy>qx?1:0)];
  };
  const pad=11, centers=Array.from({length:13},(_,i)=>-9+i*1.5);
  function draw(){
    const s=getComputedStyle(element),box=element.getBoundingClientRect(),w=parseFloat(s.width),h=parseFloat(s.height);
    if(!w||!h||!box.width)return;
    const scale=box.width/w,x=box.x/scale,y=box.y/scale,fx=x-Math.floor(x+1e-6),fy=y-Math.floor(y+1e-6);
    const r=Math.min(parseFloat(s.borderTopLeftRadius)||0,w/2,h/2),W=Math.ceil(w+fx)+2*pad,H=Math.ceil(h+fy)+2*pad;
    const ellipse=s.borderTopLeftRadius.includes('%');
    let child=null;
    if(exclude){
      const cs=getComputedStyle(exclude),cb=exclude.getBoundingClientRect(),cw=parseFloat(cs.width),ch=parseFloat(cs.height);
      if(cw&&ch)child={x:(cb.x-box.x)/scale+cw/2,y:(cb.y-box.y)/scale+ch/2,w:cw,h:ch,r:Math.min(parseFloat(cs.borderTopLeftRadius)||0,cw/2,ch/2),ellipse:cs.borderTopLeftRadius.includes('%')};
    }
    layer.width=W;layer.height=H;
    Object.assign(layer.style,{left:(-pad-fx-parseFloat(s.borderLeftWidth))+'px',top:(-pad-fy-parseFloat(s.borderTopWidth))+'px',width:W+'px',height:H+'px'});
    const ctx=layer.getContext('2d'),im=ctx.createImageData(W,H);
    for(let j=0;H>j;j++)for(let i=0;W>i;i++){
      const u=i+.5-pad-fx-w/2,v=j+.5-pad-fy-h/2;
      const [d,nx,ny]=distance(u,v,w,h,r,ellipse);
      if(Math.abs(d)>=depth)continue;
      let visibility=1;
      if(child){
        const [cd]=distance(u+w/2-child.x,v+h/2-child.y,child.w,child.h,child.r,child.ellipse);
        visibility=Math.max(0,Math.min(1,cd+1));
        if(!visibility)continue;
      }
      const L=Math.max(-nx,0),R=Math.max(nx,0),T=Math.max(-ny,0),B=Math.max(ny,0);
      const U=Math.max(-1,Math.min(1,2*u/w)),V=Math.max(-1,Math.min(1,2*v/h));
      const dirs=[L**3,R**3,T**3,B**3,2*L*T,2*R*T,2*L*B,2*R*B,L**3*V,R**3*V,T**3*U,B**3*U];
      // Smooth compact support: avoid a visible second silhouette at the cutoff.
      const t=Math.max(0,Math.min(1,(depth-Math.abs(d))/3));
      const falloff=t*t*(3-2*t);
      const bands=centers.map(c=>Math.exp(-.5*((d-c)/.85)**2)),delta=[0,0,0];
      for(let k=0;12>k;k++){if(!dirs[k])continue;for(let l=0;13>l;l++){
        const f=dirs[k]*bands[l]*gain,o=(k*13+l)*3;
        for(let c=0;3>c;c++)delta[c]+=f*coefficients[o+c];
      }}
      const alpha=Math.min(.8,Math.max(...delta.map((z,c)=>z>=0?z/Math.max(1,255-anchor[c]):-z/Math.max(1,anchor[c]))));
      if(alpha<=0)continue;const p=(j*W+i)*4;
      for(let c=0;3>c;c++)im.data[p+c]=anchor[c]+delta[c]/alpha;
      im.data[p+3]=255*alpha*visibility*(.5+.5*falloff);
    }
    ctx.putImageData(im,0,0);
  }
  draw();const observer=new ResizeObserver(draw);observer.observe(element);if(exclude)observer.observe(exclude);
  window.addEventListener('resize',draw);
  const changes=new MutationObserver(draw);
  if(zIndex!==1){
    changes.observe(element,{attributes:true,attributeFilter:['class','style']});
    if(exclude)changes.observe(exclude,{attributes:true,attributeFilter:['class','style']});
    element.addEventListener('transitionend',draw);
  }
  return ()=>{observer.disconnect();changes.disconnect();element.removeEventListener('transitionend',draw);window.removeEventListener('resize',draw);layer.remove()};
}


/** A measured normal-direction light profile for a long horizontal glass joint. */
export function mountJointReflection(element,{offset,stops}){
  if(!Number.isFinite(offset)||!stops.length||stops.some(c=>c.length!==4||!c.every(Number.isFinite)))throw new RangeError('Invalid joint profile');
  const layer=document.createElement('span');layer.className='glass-joint-reflection';layer.setAttribute('aria-hidden','true');
  if(getComputedStyle(element).position==='static')element.style.position='relative';
  const colors=stops.map((c,i)=>'rgba('+c.join(',')+') '+(i+.5)+'px');
  Object.assign(layer.style,{position:'absolute',pointerEvents:'none',left:'0',right:'0',top:offset+'px',height:stops.length+'px',background:'linear-gradient(to bottom,'+colors.join(',')+')',maskImage:'linear-gradient(to right,transparent,black 12px,black calc(100% - 12px),transparent)'});
  element.append(layer);return ()=>layer.remove();
}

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
export function mountDielectricEdge(element,material){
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
