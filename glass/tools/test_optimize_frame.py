"""Deterministic browser smoke test for the offline optimizer."""
import io, os, tempfile
from pathlib import Path
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
from optimize_frame import group, optimize, validate_groups, default_groups

HTML='<!doctype html><html><head><style>body{margin:0;background:#f8f4ee}div{position:absolute;left:100px;top:200px;width:200px;height:120px;background:#a0c9be;border-radius:20px;box-shadow:8px 10px 15px #9995}</style></head><body><div></div></body></html>'

def main():
    groups=[group('position',[100],[2],[(90,110)],'div{{left:{0:g}px}}')]
    validate_groups(default_groups())
    with tempfile.TemporaryDirectory() as td:
        ref=Path(td)/'target.png'
        with sync_playwright() as pw:
            browser=pw.chromium.launch(args=['--no-sandbox'],**({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}))
            page=browser.new_page(viewport={'width':768,'height':1024},device_scale_factor=1)
            page.set_content(HTML.replace('left:100px','left:102px'));page.screenshot(path=str(ref));browser.close()
        css,report,im,base=optimize(HTML,ref,groups,trials=2)
        assert report['accepted'] and report['after']['MAE']==0 and report['after']['SSIM']==1
        assert css=='div{left:102px}' and np.array_equal(im,np.asarray(Image.open(ref).convert('RGB')))
        css,report,im,base=optimize(HTML.replace('left:100px','left:102px'),ref,[group('position',[102],[2],[(90,110)],'div{{left:{0:g}px}}')],trials=2)
        assert not report['accepted'] and not css and np.array_equal(im,base)
        try:optimize(HTML.replace('<div></div>','<img src="reference.png">'),ref,groups,trials=1)
        except ValueError:pass
        else:raise AssertionError('embedded image guard failed')
    print('Full-frame optimizer: exact recovery, no-regression rejection and embedded-image guard passed.')

if __name__=='__main__':main()
