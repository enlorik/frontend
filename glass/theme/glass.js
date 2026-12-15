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
