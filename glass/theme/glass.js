/** Normalized elliptical Gaussian pigment: sigma is a fraction of the surface size. */
export function pigment({x=.65,y=.65,sx=.35,sy=.35,rgb=[170,207,197],alpha=.7}={}) {
  if(!(sx>0 && sy>0 && alpha>=0 && alpha<=1) || rgb.length!==3 || ![x,y,sx,sy,alpha,...rgb].every(Number.isFinite) || rgb.some(v=>v<0||v>255)) throw new RangeError('Invalid pigment');
  const stops=Array.from({length:11},(_,i)=>'rgba('+rgb.join(',')+','+(i===10?0:(alpha*Math.exp(-.5*(3.5*i/10)**2)).toFixed(5))+') '+(i*10)+'%');
  return 'radial-gradient(ellipse '+(350*sx)+'% '+(350*sy)+'% at '+(100*x)+'% '+(100*y)+'%, '+stops.join(', ')+')';
}
export function paint(element,{lobes=[{}],base='linear-gradient(145deg,#fcfaf5,#eaece5)'}={}) {
  element.style.setProperty('--glass-paint',[...lobes.map(pigment),base].join(','));
}
