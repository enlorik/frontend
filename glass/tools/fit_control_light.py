"""Analytic inverse control lighting. Reference and baseline are offline-only inputs.

For fixed geometry, RGB = B + sum_i phi_i * c_i * (L_i - B).
The exact Jacobian is phi_i * (L_i - B). We solve a regularized nonnegative
least-squares problem, with robust reweighting, before browser validation.
"""
import argparse,json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.optimize import nnls

# x,y,w,h,r, material, warm, ellipse, training (PR33 geometry)
RECTS=[(80,145,255,64,32,'shell',False,False,True),(83,149,144,56,28,'raised',False,False,True),(83.5,393,243.5,16.5,8.25,'track',False,False,True),(247,382,35.5,33.5,0,'raised',False,True,False),(83,521,249,55,16,'shell',False,False,True),(426,505,262,68,34,'shell',True,False,False),(59,720,155,76,38,'shell',False,False,True),(154,726,53,64,0,'raised',False,True,True),(499,731.5,189,71.5,35.75,'shell',True,False,False),(608.5,740.5,68.5,54.5,0,'raised',True,True,False)]
CENTERS=np.arange(-6,7,2)
SIGMA=1.1
PAD=8

def basis(x,y,w,h,r,ellipse):
    u=x-w/2;v=y-h/2
    if ellipse:
        a=w/2;b=h/2;k0=np.hypot(u/a,v/b);k1=np.hypot(u/a**2,v/b**2)
        d=k0*(k0-1)/np.maximum(k1,1e-8)
        nx=u/a**2/np.maximum(k1,1e-8);ny=v/b**2/np.maximum(k1,1e-8)
        d=np.where(k1<1e-8,-min(a,b),d)
    else:
        qx=np.abs(u)-(w/2-r);qy=np.abs(v)-(h/2-r);a=np.maximum(qx,0);b=np.maximum(qy,0);den=np.hypot(a,b)
        d=den+np.minimum(np.maximum(qx,qy),0)-r
        nx=np.sign(u)*np.where(den>0,a/np.maximum(den,1e-8),qx>=qy)
        ny=np.sign(v)*np.where(den>0,b/np.maximum(den,1e-8),qy>qx)
    directions=np.stack([np.maximum(-nx,0)**2,np.maximum(nx,0)**2,np.maximum(-ny,0)**2,np.maximum(ny,0)**2],-1)
    phi=(directions[...,None]*np.exp(-.5*((d[...,None]-CENTERS)/SIGMA)**2)).reshape(*d.shape,28)
    phi*= (abs(d)<=7)[...,None]
    return phi,d

def palette(warm):
    return np.array([[255,255,255],[100,90,82] if warm else [75,110,105],[250,195,181] if warm else [155,220,218]],float)

def data(rect):
    x,y,w,h,r,kind,warm,ell,train=rect
    X=int(np.floor(x))-PAD;Y=int(np.floor(y))-PAD
    W=int(np.ceil(x+w))-X+PAD;H=int(np.ceil(y+h))-Y+PAD
    yy,xx=np.mgrid[Y:Y+H,X:X+W]
    phi,d=basis(xx+.5-x,yy+.5-y,w,h,r,ell)
    return phi,d,np.s_[Y:Y+H,X:X+W]

def jacobian(phi,bg,pal):
    return (phi[:,:,None,None]*(pal[None,None,:,:]-bg[:,None,None,:])).transpose(0,3,1,2).reshape(-1,84)

def fit(base,ref,rects,kind,reg=40):
    A=[];B=[]
    for rect in rects:
        if rect[5]!=kind or not rect[-1]:continue
        phi,d,s=data(rect);m=abs(d)<=7;bg=base[s][m];tar=ref[s][m]
        A.append(jacobian(phi[m],bg,palette(rect[6])))
        B.append((tar-bg).reshape(-1))
    if not A:raise ValueError('No training shapes for '+kind)
    A=np.concatenate(A);B=np.concatenate(B);weights=np.ones(len(B));eye=np.eye(A.shape[1])
    for _ in range(5):
        H=A.T@(A*weights[:,None])+reg*eye;g=A.T@(weights*B)
        L=np.linalg.cholesky(H)
        c=nnls(L.T,np.linalg.solve(L,g),maxiter=500)[0]
        weights=1/np.maximum(abs(A@c-B),3)
    return c.reshape(28,3)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--base',type=Path,required=True,help='Independent browser render before control optics')
    p.add_argument('--reference',type=Path,required=True)
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--rects',type=Path,help='Optional replacement geometry JSON')
    p.add_argument('--ridge',type=float,default=40)
    a=p.parse_args()
    base=np.asarray(Image.open(a.base).convert('RGB'),float)
    ref=np.asarray(Image.open(a.reference).convert('RGB'),float)
    if base.shape!=ref.shape or a.ridge<=0:raise ValueError('Invalid image dimensions or ridge')
    rects=json.loads(a.rects.read_text()) if a.rects else RECTS
    co={kind:fit(base,ref,rects,kind,a.ridge).round(6).tolist() for kind in ('shell','raised','track')}
    a.out.parent.mkdir(parents=True,exist_ok=True)
    a.out.write_text(json.dumps(co,indent=2)+'\n')
    print('Fitted 252 nonnegative shared light weights; browser verification required before applying.')

if __name__=='__main__':main()
