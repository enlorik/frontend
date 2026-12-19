"""Fit a thin dielectric shell against the immutable reference, then render it in Chromium.
The old benchmark remains untouched. All fitting uses a bare-panel browser capture;
the exported candidate has only geometry and optical coefficients, never pixels.
"""
import io, json, os, re, itertools
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.linalg import solve
from playwright.sync_api import sync_playwright
from evaluate import ROOT, metrics, regional_metrics

OUT=ROOT/'results'/'dielectric-v2'
OUT.mkdir(parents=True,exist_ok=True)
ref=np.asarray(Image.open(ROOT/'reference/original.jpeg').convert('RGB'))
html=(ROOT/'benchmark/index.html').read_text()
shader=(ROOT/'theme/dielectric-edge.js').read_text()
bare=html.replace("document.querySelectorAll('.panel').forEach(mountGlassSurface);","").replace("document.querySelectorAll('.panel').forEach((e,i)=>mountRimReflection(e,rimMaterials[i]));","")
assert bare!=html and "forEach((e,i)=>mountRimReflection(e,rimMaterials[i]))" not in bare
bare=bare.replace('</style>', '.panel{border-color:transparent!important}.panel:before,.panel:after{content:none!important}</style>',1)
def capture(page):
    return np.asarray(Image.open(io.BytesIO(page.screenshot(animations='disabled'))).convert('RGB'))
def set_html(page,source):
    # set_content rewrites the document but can retain global lexical bindings.
    # Navigate to a fresh realm before running the standalone benchmark script.
    page.goto('about:blank')
    errors=[]
    listener=lambda error: errors.append(str(error))
    page.on('pageerror',listener)
    page.set_content(source.replace('new URLSearchParams(location.search)',"new URLSearchParams('capture=1&mode=css')"))
    page.evaluate('document.fonts.ready')
    page.evaluate('document.body.classList.add("capture")')
    page.remove_listener('pageerror',listener)
    if errors: raise RuntimeError('Browser script failed: '+ '; '.join(errors))
def basis(u,v,w,h,r,shape):
    p,width,offset,ior,rough=shape
    qx=np.abs(u)-(w/2-r);qy=np.abs(v)-(h/2-r)
    a=np.maximum(qx,0);b=np.maximum(qy,0);l=np.maximum((a**p+b**p)**(1/p),1e-9)
    gx=(a/l)**(p-1);gy=(b/l)**(p-1);g=np.maximum(np.hypot(gx,gy),1e-9)
    arc=(qx>0)&(qy>0);horizontal=qx>qy
    d=np.where(arc,(l-r)/g,np.maximum(qx,qy)-r)-offset
    nx=np.sign(u)*np.where(arc,gx/g,horizontal);ny=np.sign(v)*np.where(arc,gy/g,~horizontal)
    def smooth(x):
        x=np.clip(x,0,1);return x*x*(3-2*x)
    t=np.clip(1+d/width,0,1);coverage=smooth((.8-d)/1.6)
    c=np.sqrt(np.maximum(0,1-t*t));ct=np.sqrt(np.maximum(0,1-(1-c*c)/(ior*ior)))
    F=(((c-ior*ct)/(c+ior*ct))**2+((ior*c-ct)/(ior*c+ct))**2)/2
    F0=((ior-1)/(ior+1))**2
    reflect=np.maximum(0,(F-F0)/(1-F0))*coverage
    transmit=(1-F)*t*t*coverage
    bend=t*np.maximum(0,1-c/(ior*ct))
    caustic=np.exp(-.5*((bend-.34)/rough)**2)*smooth(t*4)*coverage
    dirs=np.stack([1-nx,1+nx,1-ny,1+ny],axis=-1)/4
    return (np.stack([reflect,transmit,caustic],axis=-1)[:,:,None]*dirs[:,None,:]).reshape(-1,12)
def interface_basis(u,v,w,h,r,shape):
    p=shape[0];qx=np.abs(u)-(w/2-r);qy=np.abs(v)-(h/2-r)
    a=np.maximum(qx,0);b=np.maximum(qy,0);l=np.maximum((a**p+b**p)**(1/p),1e-9)
    gx=(a/l)**(p-1);gy=(b/l)**(p-1);g=np.maximum(np.hypot(gx,gy),1e-9)
    arc=(qx>0)&(qy>0);horizontal=qx>qy
    d=np.where(arc,(l-r)/g,np.maximum(qx,qy)-r)
    nx=np.sign(u)*np.where(arc,gx/g,horizontal);ny=np.sign(v)*np.where(arc,gy/g,~horizontal)
    L=np.maximum(-nx,0);R=np.maximum(nx,0);T=np.maximum(-ny,0);B=np.maximum(ny,0)
    U=np.clip(2*u/w,-1,1);V=np.clip(2*v/h,-1,1)
    dirs=np.stack([L**3,R**3,T**3,B**3,2*L*T,2*R*T,2*L*B,2*R*B,L**3*V,R**3*V,T**3*U,B**3*U],axis=1)
    bands=np.exp(-.5*((d[:,None]-np.arange(-12,13))/.8)**2)
    t=np.clip((14-np.abs(d))/2,0,1);taper=t*t*(3-2*t)
    return np.concatenate([basis(u,v,w,h,r,shape),(dirs[:,:,None]*bands[:,None,:]*taper[:,None,None]).reshape(-1,300)],axis=1)
def samples(rect,base):
    x,y,w,h,r=rect;Y,X=np.indices(ref.shape[:2]);u=X+.5-x-w/2;v=Y+.5-y-h/2
    qx=np.abs(u)-(w/2-r);qy=np.abs(v)-(h/2-r)
    d=np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-r
    mask=(np.abs(d)<=15)
    hold=((X//7+Y//7)%5==0)[mask]
    return (u[mask],v[mask],w,h,r,base[mask].astype(float),ref[mask].astype(float),hold)
def solve_sample(sample,shape,reg):
    u,v,w,h,r,B,R,hold=sample;phi=interface_basis(u,v,w,h,r,shape)
    train=(~hold)&(np.arange(len(B))%2==0);A=phi[train];z=(R-B)[train]
    penalty=np.eye(phi.shape[1])*reg;penalty[:12,:12]*=.2
    c=solve(A.T@A+penalty,A.T@z,assume_a='pos')
    for _ in range(3):
        weight=1/np.maximum(1,np.linalg.norm(A@c-z,axis=1)/8)
        c=solve(A.T@(weight[:,None]*A)+penalty,A.T@(weight[:,None]*z),assume_a='pos')
    anchor=np.median(B,axis=0);delta=phi@c
    alpha=np.clip(np.max(np.where(delta>=0,delta/np.maximum(1,255-anchor),-delta/np.maximum(1,anchor)),axis=1),0,.85)
    color=np.clip(anchor+delta/np.maximum(alpha[:,None],1e-8),0,255)
    pred=B+alpha[:,None]*(color-B)
    return float(np.abs(pred-R)[hold].mean()),dict(shape=shape,anchor=anchor.tolist(),coefficients=c.ravel().tolist())
def passes(m,b):
    return m['SSIM']>b['SSIM'] and m['MAE']<=b['MAE']+.02 and m['within_5_percent']>=b['within_5_percent']-.2 and m['exact_pixels_percent']>=b['exact_pixels_percent']-.2
def edge_score(r):
    return float(np.mean([r[k] for k in ('all_panel_rims_MAE','lower_right_corner_MAE','top_right_corner_MAE','right_rim_MAE')]))
def run():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(args=['--no-sandbox'],**({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}))
        page=browser.new_page(viewport={'width':768,'height':1024},device_scale_factor=1)
        page.route('**/*',lambda route:route.abort())
        set_html(page,html);base=capture(page);bm=metrics(ref,base);br=regional_metrics(ref,base)
        rects=page.locator('.panel').evaluate_all("""els=>els.map(e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e);return [b.x,b.y,b.width,b.height,parseFloat(s.borderTopLeftRadius)]})""")
        # Isolate removal of redundant optics. Both variants replace the old
        # fitted panel rim, not the controls. The full variant removes all rim layers.
        intermediate=html.replace("document.querySelectorAll('.panel').forEach((e,i)=>mountRimReflection(e,rimMaterials[i]));","")
        variants=[('full',bare),('partial',intermediate.replace('</style>', '.panel:before,.panel:after{content:none!important}.glass-rim-depth,.glass-rim-channel,.glass-glint{opacity:0!important}</style>',1))]
        finalists=[]
        for label,source in variants:
            set_html(page,source);clean=capture(page)
            sampleset=[samples(r,clean) for r in rects]
            for p,reg in itertools.product([2.,2.15,2.3],[1.5,4.]):
                shape=[p,5.,-.25,1.45,.24]
                fits=[solve_sample(s,shape,reg) for s in sampleset]
                materials=[m for _,m in fits]
                code=shader+'\nconst dielectricMaterials = '+json.dumps(materials)+';\ndocument.querySelectorAll(".panel").forEach((e,i)=>mountDielectricEdge(e,dielectricMaterials[i]));'
                candidate=source.replace('</script></body></html>',code+'\n</script></body></html>')
                assert candidate!=source
                assert not re.search(r'data:image|<\s*(img|canvas|svg)\b|\burl\s*\(',candidate,re.I)
                set_html(page,candidate)
                assert page.locator('canvas.glass-dielectric-edge').count()==7
                assert page.locator('canvas.glass-profile').count()==(0 if label=='full' else 7)
                assert page.locator('canvas.glass-rim-reflection').count()==10
                actual=capture(page);m=metrics(ref,actual);regional=regional_metrics(ref,actual)
                objective=edge_score(regional);holdout=float(np.mean([v for v,_ in fits]))
                accepted=passes(m,bm) and objective<edge_score(br)
                finalists.append((accepted,objective,holdout,label,shape,reg,m,regional,candidate,actual,materials))
                print(json.dumps(dict(variant=label,shape=shape,reg=reg,holdout=holdout,edge_objective=objective,SSIM=m['SSIM'],accepted=accepted)),flush=True)
        accepted,objective,holdout,label,shape,reg,m,regional,candidate,actual,materials=min(finalists,key=lambda x:(not x[0],x[1]))
        report=dict(accepted=accepted,variant=label,shape=shape,regularization=reg,heldout_edge_MAE=holdout,base=bm,candidate=m,base_regional=br,candidate_regional=regional,edge_objective=objective,base_edge_objective=edge_score(br))
        (OUT/'metrics.json').write_text(json.dumps(report,indent=2))
        (OUT/'materials.json').write_text(json.dumps(materials,indent=2))
        (OUT/'candidate.html').write_text(candidate)
        for name,im in [('baseline',base),('render',actual)]:Image.fromarray(im).save(OUT/(name+'.png'))
        crop=(300,370,380,475);sheet=Image.new('RGB',(3*320,450),'white');draw=ImageDraw.Draw(sheet)
        for i,(name,im) in enumerate([('Reference',ref),('Baseline',base),('Dielectric v2',actual)]):
            draw.text((i*320+10,8),name,fill='black')
            sheet.paste(Image.fromarray(im).crop(crop).resize((320,420)),(i*320,30))
        sheet.save(OUT/'corner-comparison.png')
        print(json.dumps(report,indent=2),flush=True);browser.close()
        if not accepted: raise SystemExit('No candidate passed the unchanged global regression guard and improved the edge objective')
if __name__=='__main__':run()
