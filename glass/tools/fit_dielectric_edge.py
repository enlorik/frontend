"""Fit a thin dielectric shell against the immutable reference, then render it in Chromium.
The old benchmark remains untouched. All fitting uses a bare-panel browser capture;
the exported candidate has only geometry and optical coefficients, never pixels.
"""
import io, json, os, re, itertools
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.optimize import nnls
from playwright.sync_api import sync_playwright
from evaluate import ROOT, metrics, regional_metrics

OUT=ROOT/'results'/'dielectric'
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
def samples(rect,base):
    x,y,w,h,r=rect;Y,X=np.indices(ref.shape[:2]);u=X+.5-x-w/2;v=Y+.5-y-h/2
    qx=np.abs(u)-(w/2-r);qy=np.abs(v)-(h/2-r)
    d=np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-r
    mask=(np.abs(d)<=13)
    # Reserve alternating perimeter segments rather than random neighboring pixels.
    hold=((X//7+Y//7)%5==0)[mask]
    return (u[mask],v[mask],w,h,r,base[mask].astype(float),ref[mask].astype(float),hold)
def palette_for(i):
    return np.array([[255,255,255],[250,248,241],[167,195,187],[94,132,126],[211,178,168],[133,102,93]] if i in (3,6) else [[255,255,255],[250,248,241],[183,212,204],[104,151,143],[121,133,126],[35,78,73]],float)
def solve_sample(sample,shape,palette):
    u,v,w,h,r,B,R,hold=sample
    phi=basis(u,v,w,h,r,shape)
    # A nonnegative mixture is exactly source-over while total coverage <= 1.
    A=(phi[:,:,None,None]*(palette[None,None,:,:]-B[:,None,None,:])).transpose(0,3,1,2).reshape(-1,12*len(palette))
    y=(R-B).reshape(-1);train=np.repeat(~hold,3)
    # Train every second sample for speed, with modest ridge regularization.
    train&=np.repeat(np.arange(len(B))%2==0,3)
    a=A[train];z=y[train];reg=8.
    # Solve small Gram system through NNLS on its Cholesky factor.
    gram=a.T@a+np.eye(a.shape[1])*reg;rhs=a.T@z
    L=np.linalg.cholesky(gram)
    weights=nnls(L.T,np.linalg.solve(L,rhs),maxiter=1000)[0]
    # Enforce physical coverage for every sampled surface normal.
    alpha=phi@weights.reshape(12,-1).sum(axis=1)
    weights/=max(1.,alpha.max())
    pred=B+(A@weights).reshape(-1,3)
    error=np.abs(pred-R).mean(axis=1)
    return float(error[hold].mean()),weights
def run():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(args=['--no-sandbox'],**({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}))
        page=browser.new_page(viewport={'width':768,'height':1024},device_scale_factor=1)
        page.route('**/*',lambda route:route.abort())
        set_html(page,html);base=capture(page)
        set_html(page,bare);clean=capture(page)
        rects=page.locator('.panel').evaluate_all("""els=>els.map(e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e);return [b.x,b.y,b.width,b.height,parseFloat(s.borderTopLeftRadius)]})""")
        sampleset=[samples(r,clean) for r in rects]
        palettes=[palette_for(i) for i in range(len(rects))]
        # Shared geometry and index; independently calibrated lighting/pigment per surface.
        candidates=list(itertools.product([2.,2.15,2.3],[2.,3.5,5.,7.],[-.75,0.,.75],[1.45],[.12,.24]))
        # Search using two disjoint panel geometries, validate all seven on the finalists.
        shortlist=[]
        for shape in candidates:
            losses=[solve_sample(sampleset[i],shape,palettes[i])[0] for i in (0,5)]
            shortlist.append((float(np.mean(losses)),shape))
        finalists=[]
        for _,shape in sorted(shortlist)[:6]:
            results=[solve_sample(s,shape,p) for s,p in zip(sampleset,palettes)]
            materials=[dict(shape=shape,weights=w.tolist(),palette=p.tolist()) for (_,w),p in zip(results,palettes)]
            code=shader+'\nconst dielectricMaterials = '+json.dumps(materials)+';\ndocument.querySelectorAll(".panel").forEach((e,i)=>mountDielectricEdge(e,dielectricMaterials[i]));'
            candidate=bare.replace('</script></body></html>',code+'\n</script></body></html>')
            assert candidate!=bare
            assert not re.search(r'data:image|<\s*(img|canvas|svg)\b|\burl\s*\(',candidate,re.I)
            set_html(page,candidate)
            assert page.locator('canvas.glass-dielectric-edge').count()==7
            assert page.locator('canvas.glass-profile').count()==0
            assert page.locator('canvas.glass-rim-reflection').count()==10
            actual=capture(page);m=metrics(ref,actual);regional=regional_metrics(ref,actual)
            holdout=float(np.mean([v for v,_ in results]))
            # Corners and straight borders have explicit independent weight.
            objective=np.mean([regional[k] for k in ('all_panel_rims_MAE','lower_right_corner_MAE','top_right_corner_MAE','right_rim_MAE')])
            finalists.append((objective,holdout,shape,m,regional,candidate,actual,materials))
            print(json.dumps(dict(shape=shape,holdout=holdout,edge_objective=objective,SSIM=m['SSIM'])),flush=True)
        objective,holdout,shape,m,regional,candidate,actual,materials=min(finalists,key=lambda x:x[0])
        bm=metrics(ref,base);br=regional_metrics(ref,base)
        report=dict(shape=shape,heldout_edge_MAE=holdout,base=bm,candidate=m,base_regional=br,candidate_regional=regional,
          edge_objective=objective,base_edge_objective=float(np.mean([br[k] for k in ('all_panel_rims_MAE','lower_right_corner_MAE','top_right_corner_MAE','right_rim_MAE')])))
        (OUT/'metrics.json').write_text(json.dumps(report,indent=2))
        (OUT/'materials.json').write_text(json.dumps(materials,indent=2))
        (OUT/'candidate.html').write_text(candidate)
        for label,im in [('baseline',base),('bare',clean),('render',actual)]:Image.fromarray(im).save(OUT/(label+'.png'))
        crop=(300,370,380,475);sheet=Image.new('RGB',(3*320,450),'white');draw=ImageDraw.Draw(sheet)
        for i,(label,im) in enumerate([('Reference',ref),('Baseline',base),('Dielectric',actual)]):
            draw.text((i*320+10,8),label,fill='black')
            sheet.paste(Image.fromarray(im).crop(crop).resize((320,420)),(i*320,30))
        sheet.save(OUT/'corner-comparison.png')
        print(json.dumps(report,indent=2),flush=True);browser.close()
if __name__=='__main__':run()
