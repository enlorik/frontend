"""Offline low-dimensional paper and shared shadow fit; never used by renderer."""
import json, re
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.optimize import least_squares
from evaluate import ROOT

# Measured panel bounds, in CSS pixels. Rounded rectangle signed distance.
PANELS = [(49,104,313,351,33),(397,103,323,319,32),
          (49,492,313,117,31),(397,469,321,138,32),
          (49,661,174,184,20),(249,644,194,276,35),(471,638,247,282,41)]

def sdf(x,y,p):
    l,t,w,h,r=p
    qx=np.abs(x-l-w/2)-(w/2-r)
    qy=np.abs(y-t-h/2)-(h/2-r)
    return np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-r

def main():
    ref=np.asarray(Image.open(ROOT/'reference/original.jpeg').convert('RGB'),dtype=float)
    y,x=np.mgrid[:1024,:768]
    distances=np.stack([sdf(x+.5,y+.5,p) for p in PANELS])
    # Exterior only; exclude antialiasing and immediate rim. Spatial holdout
    # uses alternating 64px blocks, not randomly adjacent pixels.
    exterior=distances.min(axis=0)>6
    train=exterior & (((x//64+y//64)%2)==0)
    test=exterior & ~train
    # Fit on quarter-resolution grid for tractability; report full-grid holdout.
    xx=x/767; yy=y/1023
    basis=np.stack([np.ones_like(xx),xx,yy,xx*yy],axis=-1)
    # Two shared shadow lobes, one for each of the existing CSS shadow layers.
    # Blur a union of rounded-rectangle masks at fixed candidate scales.
    masks=[]
    for dx,dy,sigma in [(4,13,11.5),(10,19,15.5)]:
        shifted=np.stack([sdf(x+.5-dx,y+.5-dy,p) for p in PANELS])
        mask=np.clip(.5-shifted,0,1)
        masks.append(sum(gaussian_filter(m,sigma,mode='constant') for m in mask))
    design=np.concatenate([basis,np.stack(masks,axis=-1)],axis=-1)
    sample=train & (x%4==0) & (y%4==0)
    a=design[sample]; b=ref[sample]
    # Per-channel affine illumination + shared spatial shadow profiles.
    lo=np.array([220,-40,-40,-25,-90,-90])
    hi=np.array([255,40,40,25,0,0])
    coefficients=np.stack([least_squares(lambda v:a@v-b[:,c],
        [248,0,-8,0,-15,-15],bounds=(lo,hi),loss='soft_l1',f_scale=3).x
        for c in range(3)],axis=1)
    prediction=np.clip(design@coefficients,0,255)
    baseline=np.asarray(Image.open(ROOT/'results/render.png').convert('RGB'),dtype=float)
    def score(p,m): return float(np.abs(p[m]-ref[m]).mean())
    result={'model':'bilinear paper + two shared Gaussian-convolved SDF masks',
      'coefficients_rgb':coefficients.tolist(),'train_pixels':int(sample.sum()),
      'holdout_pixels':int(test.sum()),'holdout_model_MAE':score(prediction,test),
      'holdout_browser_MAE':score(baseline,test),'train_model_MAE':score(prediction,train)}
    (ROOT/'results/paper-fit.json').write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps(result,indent=2))
if __name__=='__main__': main()
