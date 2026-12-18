from pathlib import Path
import os
import json
import platform
from playwright.sync_api import sync_playwright
root=Path(__file__).parent
html=(root/'demo.html').read_text().replace('<link rel="stylesheet" href="geometry.css">','<style>'+(root/'geometry.css').read_text()+'</style>').replace("import {mountGlassGeometry} from './geometry.mjs';",(root/'presets.mjs').read_text().replace('export ','')+(root/'geometry.mjs').read_text().replace("import {getMaterial} from './presets.mjs';",'').replace('export ',''))
out=Path(os.environ.get('GLASS_GEOMETRY_OUT',str(root/'results')));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--no-sandbox'],**({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}))
    page=browser.new_page(viewport={'width':860,'height':750},device_scale_factor=1)
    captures=[]
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('**/*',lambda route:route.abort())
    page.set_content(html);page.wait_for_function('window.geometryDemo')
    for width in (860,390,600):
        page.set_viewport_size({'width':width,'height':900 if width==390 else 750})
        page.evaluate('geometryDemo.update()')
        page.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        assert page.evaluate('''() => [...document.querySelectorAll('[data-glass]')].every(e=>{const g=geometryDemo.geometryOf(e),s=getComputedStyle(e),b=e.getBoundingClientRect();return g&&Math.abs(g.outer.width-b.width)<.1&&Math.abs(g.outer.radius-parseFloat(s.borderTopLeftRadius))<.1&&Math.abs(g.thickness-parseFloat(s.borderTopWidth))<.1&&s.boxShadow.split('inset').length===1&&getComputedStyle(e,'::before').content==='none'&&getComputedStyle(e,'::after').content==='none'})''')
        assert page.evaluate('''() => {const e=document.querySelector('[data-radius="nested"]'),p=e.parentElement,a=e.getBoundingClientRect(),b=p.getBoundingClientRect(),r=geometryDemo.geometryOf(e).outer.radius,R=geometryDemo.geometryOf(p).outer.radius;return Math.abs(R-r-(a.left-b.left))<.1&&Math.abs(a.left-b.left-(a.top-b.top))<.1&&Math.abs(b.right-a.right-(a.left-b.left))<.1&&Math.abs(b.bottom-a.bottom-(a.top-b.top))<.1}''')
        page.screenshot(path=str(out/f'geometry-{width}.png'),full_page=True)
        captures.append({'file':f'geometry-{width}.png','viewport':page.viewport_size,'dpr':page.evaluate('devicePixelRatio')})
    assert not errors,errors
    (out/'geometry-manifest.json').write_text(json.dumps({
        'browser': 'chromium', 'version': browser.version, 'platform':platform.platform(),
        'commit':os.environ.get('GITHUB_SHA'), 'captures':captures
    },indent=2)+'\n')
    browser.close()
print('Responsive browser geometry: passed at 860, 390 and 600 CSS px')
