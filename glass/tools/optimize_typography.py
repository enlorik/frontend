"""Offline native-text inverse rendering; emit CSS only, never modify the live renderer."""
import argparse
import io
import itertools
import json
import os
import re
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
from skimage.metrics import structural_similarity

ROOT = Path(__file__).resolve().parents[1]
REGIONS = [
    ('.seg1', (98,162,210,191)), ('.seg2', (241,161,320,191)),
    ('.title', (427,149,581,187)),
    ('.copy span:nth-child(1)', (429,205,705,226)),
    ('.copy span:nth-child(2)', (429,226,705,248)),
    ('.copy span:nth-child(3)', (429,248,707,269)),
    ('.tab1', (100,536,160,563)), ('.tab2', (180,536,241,563)),
    ('.tab3', (262,536,322,563)), ('.opt1', (443,525,542,557)),
    ('.opt2', (580,525,678,557)), ('.sw1', (82,743,151,773)),
    ('.sw2', (516,751,595,780)),
]
FONTS = ['Arial','Inter','Inter Display','FreeSans','Liberation Sans','Lato','Noto Sans','DejaVu Sans','Carlito','Nimbus Sans']
FORBIDDEN = re.compile(r'data:image|<\s*(img|canvas|svg)\b|\burl\s*\(', re.I)


def rules(params):
    return '\n'.join(f'{sel}{{font-family:{json.dumps(f)},Arial,sans-serif;font-size:{sz:g}px;font-weight:{w};letter-spacing:{ls:g}px;transform:translate({dx:g}px,{dy:g}px) scale({sx:g},{sy:g})}}' for (sel,_),(f,sz,w,ls,sx,sy,dx,dy) in zip(REGIONS,params))


def metrics(ref, actual):
    d = np.abs(actual.astype(np.int16)-ref.astype(np.int16))
    return {'MAE': float(d.mean()), 'SSIM': float(structural_similarity(ref,actual,channel_axis=2,data_range=255)), 'within_5_percent': float(100*(d.max(2)<=5).mean()), 'exact_pixels_percent': float(100*(d.max(2)==0).mean())}


def acceptable(before, after):
    return (after['MAE'] < before['MAE'] and after['SSIM'] > before['SSIM'] and
            after['within_5_percent'] >= before['within_5_percent'] and
            after['exact_pixels_percent'] >= before['exact_pixels_percent'])


def optimize(html, reference, trials=120, seed=42, quick=False):
    if FORBIDDEN.search(html):
        raise ValueError('Renderer must not contain embedded images, static canvas/SVG or URL assets')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--no-sandbox'], **({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}))
        page = browser.new_page(viewport={'width':768,'height':1024},device_scale_factor=1)
        page.route('**/*', lambda route: route.abort())
        page.set_content(html.replace('new URLSearchParams(location.search)', "new URLSearchParams('capture=1&mode=css')"))
        page.evaluate('document.body.classList.add("capture")')
        page.evaluate('document.fonts.ready')
        page.evaluate("document.head.append(Object.assign(document.createElement('style'),{id:'inverse-fit'}))")
        def snapshot(css=''):
            page.evaluate('(s)=>document.getElementById("inverse-fit").textContent=s',css)
            page.evaluate('document.fonts.ready')
            return np.array(Image.open(io.BytesIO(page.screenshot(animations='disabled'))).convert('RGB'))
        baseline = snapshot()
        # Never pass reference pixels into the browser.
        ref = np.array(Image.open(reference).convert('RGB'))
        if ref.shape != baseline.shape:
            raise ValueError('Reference must match the benchmark viewport')
        original = [tuple(page.locator(sel).evaluate('''e => {
            const s=getComputedStyle(e),m=new DOMMatrix(s.transform==='none'?undefined:s.transform);
            return [s.fontFamily.split(',')[0].replace(/["']/g,'').trim(),parseFloat(s.fontSize),parseInt(s.fontWeight),parseFloat(s.letterSpacing)||0,m.a,m.d,m.e,m.f];
        }''')) for sel,_ in REGIONS]
        slices = [np.s_[y:Y,x:X] for _,(x,y,X,Y) in REGIONS]
        def losses(image):
            diff=np.abs(image.astype(np.int16)-ref.astype(np.int16))
            return np.array([diff[s].mean() for s in slices])
        start = losses(baseline)
        # Confirm CSS round-trips the actual computed state before fitting.
        if not np.array_equal(snapshot(rules(original)),baseline):
            raise ValueError('Computed style round-trip changed baseline pixels; inspect transforms/font fallbacks')
        best=list(original); bestloss=start.copy(); count=0
        def run(params):
            nonlocal count
            loss=losses(snapshot(rules(params))); count+=1
            for i,l in enumerate(loss):
                if l<bestloss[i]-1e-6:
                    bestloss[i]=l;best[i]=params[i]
        def grid(choices):
            old=list(best)
            for choice in choices: run([choice(v) for v in old])
        grid([lambda v,f=f,w=w:(f,v[1],w,*v[3:]) for f,w in itertools.product(FONTS if not quick else FONTS[:4],[300,400])])
        grid([lambda v,ds=ds,dsx=dsx:(v[0],v[1]+ds,v[2],v[3],v[4]+dsx,*v[5:]) for ds,dsx in itertools.product([-.75,-.375,0,.375,.75] if not quick else [-.75,0,.75],[-.04,0,.04])])
        grid([lambda v,dx=dx,dy=dy:(*v[:6],v[6]+dx,v[7]+dy) for dx,dy in itertools.product([-1,-.5,0,.5,1] if not quick else [-1,0,1],repeat=2)])
        if not quick:
            grid([lambda v,ls=ls,sy=sy:(*v[:3],v[3]+ls,v[4],v[5]+sy,*v[6:]) for ls,sy in itertools.product([-.2,-.1,0,.1,.2],[-.05,0,.05])])
            grid([lambda v,dx=dx,dy=dy:(*v[:6],v[6]+dx,v[7]+dy) for dx,dy in itertools.product([-.25,0,.25],repeat=2)])
        rng=np.random.default_rng(seed)
        for n in range(trials):
            candidate=[]
            for i,v in enumerate(best):
                f,sz,w,ls,sx,sy,dx,dy=v
                if n<trials*.58 and rng.random()<.30:
                    f=str(rng.choice(FONTS));w=int(rng.choice([300,400]));sz=original[i][1]+rng.choice([-.75,-.375,0,.375,.75]);sx=original[i][4]+rng.choice([-.04,0,.04]);sy=1
                else:
                    sz+=rng.choice([-.25,0,.25]);sx+=rng.choice([-.015,0,.015]);sy+=rng.choice([-.025,0,.025])
                ls+=rng.choice([-.1,0,.1]);dx+=rng.choice([-.5,-.25,0,.25,.5]);dy+=rng.choice([-.5,-.25,0,.25,.5])
                # Explicit bounds keep fitted glyphs near their initial native layout.
                o=original[i];sz=np.clip(sz,o[1]-2,o[1]+2);ls=np.clip(ls,-.5,.75);sx=np.clip(sx,.85,1.18);sy=np.clip(sy,.85,1.15);dx=np.clip(dx,o[6]-2,o[6]+2);dy=np.clip(dy,o[7]-2,o[7]+2)
                candidate.append((f,round(float(sz),4),w,round(float(ls),4),round(float(sx),4),round(float(sy),4),round(float(dx),4),round(float(dy),4)))
            run(candidate)
        css=rules(best);after=snapshot(css);before_m,after_m=metrics(ref,baseline),metrics(ref,after)
        report={'browser_candidates':count,'seed':seed,'before':before_m,'after':after_m,'accepted':acceptable(before_m,after_m),'regions':{sel:{'before':float(a),'after':float(b)} for (sel,_),a,b in zip(REGIONS,start,losses(after))}}
        browser.close()
        return css,report,after


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--html',type=Path,default=ROOT/'benchmark/index.html')
    p.add_argument('--reference',type=Path,default=ROOT/'reference/original.jpeg')
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--trials',type=int,default=120)
    p.add_argument('--seed',type=int,default=42)
    p.add_argument('--quick',action='store_true')
    a=p.parse_args()
    if a.trials<0:p.error('--trials must be nonnegative')
    css,report,image=optimize(a.html.read_text(),a.reference,a.trials,a.seed,a.quick)
    a.out.mkdir(parents=True,exist_ok=True)
    (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
    Image.fromarray(image).save(a.out/'candidate.png')
    output=a.out/'candidate.css'
    if report['accepted']:output.write_text(css+'\n')
    elif output.exists():output.unlink()
    print(json.dumps(report,indent=2))
    return 0 if report['accepted'] else 2


if __name__=='__main__':raise SystemExit(main())
