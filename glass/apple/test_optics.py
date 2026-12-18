from pathlib import Path
import os
import json
import platform
from playwright.sync_api import sync_playwright
root=Path(__file__).parent
html=(root/'optics.html').read_text().replace('<link rel="stylesheet" href="geometry.css">','<style>'+(root/'geometry.css').read_text()+'</style>')
html=html.replace("import {mountGlassGeometry} from './geometry.mjs';",(root/'presets.mjs').read_text().replace('export ','')+(root/'geometry.mjs').read_text().replace("import {getMaterial} from './presets.mjs';",'').replace('export ',''))
html=html.replace("import {mountGlassOptics} from './optics.mjs';",(root/'optics.mjs').read_text().replace("import {boundary} from './geometry.mjs';",'').replace("import {getMaterial,relativeLuminance,validateOpticalStrength,validateProfile,MATERIAL_LIMITS} from './presets.mjs';",'').replace('export ',''))
out=Path(os.environ.get('GLASS_OPTICS_OUT',str(root/'results')));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--no-sandbox'],**({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}))
    page=browser.new_page(viewport={'width':860,'height':750},device_scale_factor=1)
    captures=[]
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('**/*',lambda route:route.abort())
    page.set_content(html);page.wait_for_function('window.optics')
    for width in (860,620,390):
        page.set_viewport_size({'width':width,'height':900 if width==390 else 750});page.evaluate('optics.render()')
        if width == 620:
            assert page.evaluate('''() => {
  const canvas=document.querySelector('.scene'), box=canvas.getBoundingClientRect();
  const [light,dark]=[...document.querySelectorAll('.sample')].map(e=>{
    const r=e.getBoundingClientRect();
    const x=Math.floor((r.left+r.width/2-box.left)*canvas.width/box.width);
    const y=Math.floor((r.top+r.height/2-box.top)*canvas.height/box.height);
    return canvas.getContext('2d').getImageData(x,y,1,1).data.slice(0,3).reduce((a,b)=>a+b)/3;
  });
  return light-dark>50;
}'''), 'Side-by-side samples must sit over different backdrops'
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        assert page.locator('[data-lens][data-appearance="light"]').count()==2
        assert page.locator('[data-lens][data-appearance="dark"]').count()==2
        assert page.evaluate('''() => [...document.querySelectorAll('[data-lens]')].every(e=>+e.dataset.contrast>=4.5)''')
        page.screenshot(path=str(out/f'optics-{width}.png'),full_page=True)
        captures.append({'file':f'optics-{width}.png','viewport':page.viewport_size,'dpr':page.evaluate('devicePixelRatio')})
        before=page.locator('.ag-optical-layer').first.evaluate('c=>c.toDataURL()')
        page.locator('#off').click()
        after=page.locator('.ag-optical-layer').first.evaluate('c=>c.toDataURL()')
        assert before!=after,'Refraction must change actual sampled pixels'
        page.locator('#on').click()
    assert not errors,errors
    (out/'optics-manifest.json').write_text(json.dumps({
        'browser': 'chromium', 'version': browser.version, 'platform':platform.platform(),
        'commit':os.environ.get('GITHUB_SHA'), 'captures':captures
    },indent=2)+'\n')
    browser.close()
print('Optics browser tests passed: actual displacement, adaptive light/dark, interior contrast and responsive geometry')
