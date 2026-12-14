"""Fit a low-dimensional diagonal paper gradient; never store per-pixel corrections."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.optimize import least_squares
from evaluate import render, metrics, ROOT
ref=np.asarray(Image.open(ROOT/'reference/original.jpeg').convert('RGB'))
path=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'benchmark/index.html'
html=path.read_text(); base=metrics(ref,render(html))
y,x=np.mgrid[:1024:4,:768:4];mask=np.ones(x.shape,bool)
for l,t,w,h in [(49,104,313,351),(397,103,323,319),(49,492,313,117),(397,469,321,138),(49,661,174,184),(249,644,194,276),(471,638,247,282)]:
    mask &= ~((x>=l-35)&(x<=l+w+50)&(y>=t-35)&(y<=t+h+65))
X=x[mask]+.5;Y=y[mask]+.5;V=ref[y[mask],x[mask]].astype(float)
knots=np.array([0,.25,.5,.75,1.]);best=None
for angle in range(90,221,5):
    a=np.deg2rad(angle); dx=np.sin(a);dy=-np.cos(a);size=768*abs(dx)+1024*abs(dy);u=.5+((X-384)*dx+(Y-512)*dy)/size
    basis=np.stack([np.interp(u,knots,np.eye(len(knots))[i]) for i in range(len(knots))],axis=1)
    coef=np.linalg.lstsq(basis,V,rcond=None)[0].clip(0,255)
    fit=least_squares(lambda p:(basis@p.reshape(-1,3)-V).ravel(),coef.ravel(),bounds=(0,255),loss='soft_l1',f_scale=2).x.reshape(-1,3)
    loss=np.abs(basis@fit-V).mean()
    if best is None or loss<best[0]:best=(loss,angle,fit)
_,angle,colors=best
gradient=f'linear-gradient({angle}deg,'+','.join('rgb('+','.join(f'{v:.2f}' for v in c)+f') {100*k:.0f}%' for c,k in zip(colors,knots))+')'
new=html.replace('</style>',f'\n#stage{{background:{gradient}}}\n</style>',1);m=metrics(ref,render(new));print(json.dumps({'base':base,'candidate':m,'gradient':gradient},indent=2))
if m['MAE']<base['MAE'] and m['SSIM']>=base['SSIM']-.0005 and m['within_5_percent']>=base['within_5_percent']-.2 and m['exact_pixels_percent']>=base['exact_pixels_percent']-.2:
    path.write_text(new);print('Accepted')
else:print('Rejected; benchmark unchanged')
