"""Offline full-frame inverse rendering; export only a verified CSS proposal."""
import argparse, io, json, os, re
from pathlib import Path
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
from skimage.metrics import structural_similarity
ROOT=Path(__file__).resolve().parents[1]
FORBIDDEN=re.compile(r'data:image|<\s*(img|canvas|svg)\b|\burl\s*\(',re.I)
RECTS=[(49,104,313,351,33),(397,103,323,319,32),(49,492,313,117,31),(397,469,321,138,32),(49,661,174,184,20),(249,644,194,276,35),(471,638,247,282,41)]

def group(name,base,steps,limits,template):
    return dict(name=name,base=list(base),steps=list(steps),limits=[list(x) for x in limits],template=template)

def default_groups():
    groups=[]
    for i,base in enumerate(RECTS,1):
        groups.append(group(f'panel-{i}',base,[.5,.5,.5,.5,1],[(v-3,v+3) for v in base],f'.p{i}'+'{{left:{0:g}px;top:{1:g}px;width:{2:g}px;height:{3:g}px;--r:{4:g}px}}'))
    groups += [
        group('shadow-field',[12,20,8,.06,23,29,22,.12],[2,2,2,.015,2,2,3,.015],[(0,24),(0,40),(1,24),(.01,.18),(4,40),(8,48),(4,48),(.03,.25)],'.panel,.panel.p7{{box-shadow:0 -1px 2px rgba(255,255,255,0),inset 0 0 0 1px rgba(255,255,255,.02),{0:g}px {1:g}px {2:g}px 0 rgba(var(--shade-rgb),{3:g}),{4:g}px {5:g}px {6:g}px 0 rgba(var(--shade-rgb),{7:g})}}'),
        group('shadow-pigment',[92,120,110,115,55,38,134,75,65],[8]*9,[(0,255)]*9,'.panel{{--shade-rgb:{0:g},{1:g},{2:g}}}.panel.p4{{--shade-rgb:{3:g},{4:g},{5:g}}}.panel.p7{{--shade-rgb:{6:g},{7:g},{8:g}}}'),
        group('outer-bevel',[.02,.07,.22,.18],[.035,.035,.035,.035],[(0,.6)]*4,'.panel,.panel.p7{{border-left-color:rgba(var(--edge-rgb),{0:g});border-top-color:rgba(var(--edge-rgb),{1:g});border-right-color:rgba(var(--edge-rgb),{2:g});border-bottom-color:rgba(var(--edge-rgb),{3:g})}}'),
        group('optical-stack',[1.2,.3,1,1,2,1,2,1,1,3],[.3,.15,.5,.5,.5,.5,.5,.5,.5,.5],[(0,3),(0,2)]+[(0,5)]*8,'.glass-glint{{filter:blur({0:g}px)}}.glass-occlusion{{filter:blur({1:g}px)}}.glass-rim-depth{{padding:{2:g}px {3:g}px {4:g}px {5:g}px}}.glass-rim-channel{{padding:{6:g}px {7:g}px {8:g}px {9:g}px}}'),
        group('control-shadows',[7,15,25.5,.4,6,15,15,.4],[1.5,2,3,.035,1.5,2,3,.035],[(0,20),(0,30),(1,45),(.05,.7)]*2,'.seg .selected{{--glass-mint-shadow:inset 0 2px 3px #d5f1ea9c,inset 0 -1px 2px #fff8,{0:g}px {1:g}px {2:g}px rgba(88,141,130,{3:g}),2px 0 4px #37665e44}}.thumb{{box-shadow:inset 0 0 0 1px #fff6,{4:g}px {5:g}px {6:g}px rgba(97,126,115,{7:g}),0 2px 3px #5a766b35}}'),
        group('joint',[247,3,.12,.2,3,6,.2],[.5,.5,.04,.04,1,1,.04],[(245,250),(1,5),(0,.5),(0,.5),(0,6),(0,12),(0,.5)],'.d1{{top:{0:g}px;height:{1:g}px;background:linear-gradient(180deg,rgba(255,255,255,{2:g}) 0%,rgba(255,255,255,{2:g}) 50%,rgba(99,142,131,{3:g}) 100%);box-shadow:0 {4:g}px {5:g}px 1px rgba(89,139,125,{6:g}),0 -1px 2px rgba(255,255,255,.18)}}'),
    ]
    return groups

def css_for(groups,values):
    return '\n'.join(g['template'].format(*v) for g,v in zip(groups,values) if not np.array_equal(v,g['base']))

def metrics(ref,actual):
    d=np.abs(ref.astype(np.int16)-actual.astype(np.int16));mx=d.max(2)
    return dict(MAE=float(d.mean()),SSIM=float(structural_similarity(ref,actual,channel_axis=2,data_range=255)),within_5_percent=float(100*(mx<=5).mean()),exact_pixels_percent=float(100*(mx==0).mean()))

def acceptable(before,after):
    return after['MAE']<before['MAE'] and after['SSIM']>before['SSIM'] and after['within_5_percent']>=before['within_5_percent'] and after['exact_pixels_percent']>=before['exact_pixels_percent']

def validate_groups(groups):
    if not groups or len({g['name'] for g in groups})!=len(groups):raise ValueError('Group names must be unique')
    for g in groups:
        v=np.asarray(g['base'],float);s=np.asarray(g['steps'],float);b=np.asarray(g['limits'],float)
        if v.ndim!=1 or not v.size or s.shape!=v.shape or b.shape!=(v.size,2) or not np.isfinite(np.r_[v,s,b.ravel()]).all() or np.any(s<=0) or np.any(v<b[:,0]) or np.any(v>b[:,1]):raise ValueError('Invalid parameter bounds: '+g['name'])
        css=g['template'].format(*v)
        if FORBIDDEN.search(css) or '<' in css:raise ValueError('Forbidden CSS template')

def optimize(html,reference,groups,trials=120,seed=42,progress=False):
    validate_groups(groups)
    if FORBIDDEN.search(html) or '</head>' not in html:raise ValueError('Expected independent HTML renderer with head')
    rng=np.random.default_rng(seed);base=[np.array(g['base'],float) for g in groups];best=[v.copy() for v in base];steps=[np.array(g['steps'],float) for g in groups];bounds=[np.array(g['limits'],float) for g in groups]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(args=['--no-sandbox'],**({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}))
        page=browser.new_page(viewport={'width':768,'height':1024},device_scale_factor=1)
        source=html.replace('new URLSearchParams(location.search)',"new URLSearchParams('capture=1&mode=css')")
        page.route('**/*',lambda r:r.abort())
        def snapshot(css):
            page.goto('about:blank')
            page.set_content(source.replace('</head>','<style id="inverse-frame">'+css+'</style></head>',1),wait_until='load')
            page.evaluate('document.body.classList.add("capture")');page.evaluate('document.fonts.ready')
            page.evaluate('() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
            return np.array(Image.open(io.BytesIO(page.screenshot(animations='disabled'))).convert('RGB'))
        baseline=snapshot('');ref=np.array(Image.open(reference).convert('RGB'))
        if baseline.shape!=ref.shape:raise ValueError('Reference size mismatch')
        before=metrics(ref,baseline);ref16=ref.astype(np.int16);gray=ref.mean(2).astype(np.float32)
        def objective(a):
            diff=np.abs(a.astype(np.int16)-ref16).mean();g=a.mean(2).astype(np.float32)
            edge=(np.abs(np.diff(g,axis=0)-np.diff(gray,axis=0)).mean()+np.abs(np.diff(g,axis=1)-np.diff(gray,axis=1)).mean())/2
            return float(diff+.35*edge)
        bestscore=objective(baseline);ranked=[];seen={''};count=0
        def run(v):
            nonlocal best,bestscore,count
            css=css_for(groups,v)
            if css in seen:return
            seen.add(css);im=snapshot(css);score=objective(im);count+=1
            ranked.append((score,css,[x.copy() for x in v]));ranked.sort(key=lambda t:t[0]);del ranked[12:]
            if score<bestscore:
                bestscore=score;best=[x.copy() for x in v]
            if progress and count%10==0:print(f'{count} browser trials, proxy {bestscore:.6f}',flush=True)
        for n in range(trials):
            v=[x.copy() for x in best];scale=1 if n<trials*.6 else .5
            if n<2*len(groups):
                k=n//2;v[k]+=steps[k]*(1 if n%2 else -1)
            else:
                kset=rng.choice(len(groups),size=min(len(groups),int(rng.choice([1,1,2,3,5]))),replace=False)
                for k in kset:
                    sign=rng.choice([-1,0,1],size=len(v[k]),p=[.3,.4,.3]);v[k]+=steps[k]*scale*sign
            v=[np.round(np.clip(x,b[:,0],b[:,1]),5) for x,b in zip(v,bounds)];run(v)
        winners=[];finalists=[]
        for score,css,v in ranked:
            im=snapshot(css);m=metrics(ref,im);finalists.append(dict(proxy=score,metrics=m,accepted=acceptable(before,m)))
            if acceptable(before,m):winners.append((m['SSIM'],-m['MAE'],css,v,m,im))
        if winners:
            _,_,css,v,after,im=max(winners,key=lambda w:(w[0],w[1]));accepted=True
        else:css='';v=base;after=before;im=baseline;accepted=False
        report=dict(seed=seed,browser_trials=count,finalists=len(finalists),before=before,after=after,accepted=accepted,parameters={g['name']:x.tolist() for g,x in zip(groups,v)},finalist_metrics=finalists)
        browser.close();return css,report,im,baseline

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--html',type=Path,default=ROOT/'benchmark/index.html');p.add_argument('--reference',type=Path,default=ROOT/'reference/original.jpeg');p.add_argument('--groups',type=Path);p.add_argument('--out',type=Path,required=True);p.add_argument('--trials',type=int,default=120);p.add_argument('--seed',type=int,default=42);a=p.parse_args()
    if a.trials<1:p.error('--trials must be positive')
    groups=json.loads(a.groups.read_text()) if a.groups else default_groups();css,report,im,base=optimize(a.html.read_text(),a.reference,groups,a.trials,a.seed,True);a.out.mkdir(parents=True,exist_ok=True)
    (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n');Image.fromarray(base).save(a.out/'baseline.png');Image.fromarray(im).save(a.out/'candidate.png');out=a.out/'candidate.css'
    if report['accepted']:out.write_text(css+'\n')
    elif out.exists():out.unlink()
    print(json.dumps(report,indent=2));return 0 if report['accepted'] else 2

if __name__=='__main__':raise SystemExit(main())
