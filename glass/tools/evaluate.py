"""Measure the independent renderer only, with the reference loaded after rendering."""
import argparse, hashlib, io, json, os, re
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
from skimage.metrics import structural_similarity
from scipy.ndimage import binary_dilation
ROOT = Path(__file__).resolve().parents[1]
def render(html):
    if re.search(r'data:image|<\s*(img|canvas|svg)\b|\burl\s*\(', html, re.I):
        raise ValueError('Benchmark forbids embedded images, static canvas/SVG surfaces and URL assets')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--no-sandbox'], **({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}))
        page = browser.new_page(viewport={'width':768,'height':1024},device_scale_factor=1)
        page.route('**/*', lambda route: route.abort())
        page.set_content(html.replace('new URLSearchParams(location.search)', "new URLSearchParams('capture=1&mode=css')"))
        page.evaluate('document.fonts.ready')
        page.evaluate('document.body.classList.add("capture")')
        # Explicit procedural-canvas contract: geometry-only edge overlays, no image assets.
        # Old base commits legitimately contain no canvas. Network requests remain blocked.
        assert page.locator('img,svg,video').count() == 0
        canvases = page.locator('canvas.glass-profile')
        assert canvases.count() == (7 if 'function mountOpticalProfile(' in html else 0)
        for canvas in canvases.all():
            assert canvas.evaluate("""c => {
                const e=c.parentElement,s=getComputedStyle(c);
                const ctx=c.getContext('2d');
                return c.className==='glass-profile' && e.classList.contains('panel') &&
                    c.getAttribute('aria-hidden')==='true' && s.pointerEvents==='none' &&
                    c.width===e.offsetWidth+16 && c.height===e.offsetHeight+16 &&
                    ctx.getImageData(c.width>>1,c.height>>1,1,1).data[3]===0;
            }""")
        controls = page.locator('canvas.glass-control-profile')
        expected_controls = 9 if 'function mountControlOptics(' in html else 0
        assert controls.count() == expected_controls
        reflections = page.locator('canvas.glass-rim-reflection')
        expected_reflections = (7 if 'const rimMaterials =' in html else 0) + (10 if 'const controlRimMaterials =' in html else 0)
        dielectric = page.locator('canvas.glass-dielectric-edge')
        expected_dielectric = 3 if 'const selectedDielectricMaterials =' in html else 0
        assert dielectric.count() == expected_dielectric
        expected_reflections -= expected_dielectric
        assert reflections.count() == expected_reflections
        for canvas in dielectric.all():
            assert canvas.evaluate("""c => {
                const e=c.parentElement,s=getComputedStyle(c),p=getComputedStyle(e);
                return e.matches('.panel.dielectric-v2') && c.getAttribute('aria-hidden')==='true' &&
                    s.pointerEvents==='none' && Math.abs(c.width-parseFloat(p.width)-30)<=2 &&
                    Math.abs(c.height-parseFloat(p.height)-30)<=2 &&
                    c.getContext('2d').getImageData(c.width>>1,c.height>>1,1,1).data[3]===0;
            }""")
        for canvas in reflections.all():
            assert canvas.evaluate("""c => {
                const e=c.parentElement,s=getComputedStyle(c),p=getComputedStyle(e);
                return e.matches('.panel,.control,.selected,.knob,.track,.thumb') && c.getAttribute('aria-hidden')==='true' &&
                    s.pointerEvents==='none' && Math.abs(c.width-parseFloat(p.width)-22)<=2 &&
                    Math.abs(c.height-parseFloat(p.height)-22)<=2 &&
                    c.getContext('2d').getImageData(c.width>>1,c.height>>1,1,1).data[3]===0;
            }""")
        assert page.locator('canvas').count() == canvases.count() + expected_controls + expected_reflections + expected_dielectric
        for canvas in controls.all():
            assert canvas.evaluate("""c => {
                const e=c.parentElement,s=getComputedStyle(c),p=getComputedStyle(e);
                const ctx=c.getContext('2d');
                return e.matches('.control,.selected,.knob,.track') &&
                    c.getAttribute('aria-hidden')==='true' && s.pointerEvents==='none' &&
                    Math.abs(c.width-parseFloat(p.width)-16)<=2 &&
                    Math.abs(c.height-parseFloat(p.height)-16)<=2 &&
                    ctx.getImageData(c.width>>1,c.height>>1,1,1).data[3]===0;
            }""")
        screenshot = page.screenshot(animations='disabled')
        # Smoke-test native states after taking the baseline.
        page.locator('.seg2').click()
        assert page.locator('.seg2').get_attribute('aria-pressed') == 'true'
        page.locator('.sw1').click()
        assert page.locator('.sw1').get_attribute('aria-checked') == 'false'
        page.locator('.sw2').click()
        assert page.locator('.sw2').get_attribute('aria-checked') == 'false'
        page.locator('.opt2').click()
        assert page.locator('.opt2').get_attribute('aria-pressed') == 'true'
        page.locator('.tab3').click()
        assert 'tab-active' in page.locator('.tab3').get_attribute('class')
        page.locator('.slider-input').fill('25')
        assert abs(page.locator('.thumb').evaluate('(e) => parseFloat(e.style.left)') - 56) < 0.001
        for width in (375, 600, 1024):
            page.set_viewport_size({'width':width,'height':900})
            expected_width = min(width, 768)
            # set_viewport_size can return before the browser dispatches resize.
            page.wait_for_function(
                """expected => {
                    const frame = document.querySelector('#frame');
                    return frame && Math.abs(frame.getBoundingClientRect().width - expected) < 1;
                }""",
                arg=expected_width,
                timeout=3000,
            )
            box = page.locator('#frame').bounding_box()
            assert box is not None and abs(box['width'] - expected_width) < 1
            assert page.locator('.sw2').bounding_box()['x'] >= 0
        browser.close()
        return np.asarray(Image.open(io.BytesIO(screenshot)).convert('RGB'))
def metrics(ref, actual):
    if ref.shape != actual.shape: raise ValueError(f'Size mismatch: {ref.shape} vs {actual.shape}')
    d = np.abs(ref.astype(np.int16)-actual.astype(np.int16)); maximum=d.max(axis=2)
    return {'exact_pixels_percent':float(100*np.mean(maximum==0)), 'within_1_percent':float(100*np.mean(maximum<=1)), 'within_5_percent':float(100*np.mean(maximum<=5)), 'MAE':float(d.mean()), 'RMSE':float(np.sqrt(np.mean(d.astype(float)**2))), 'SSIM':float(structural_similarity(ref,actual,channel_axis=2,data_range=255)), 'pixels':int(maximum.size)}
def regional_metrics(ref, actual):
    """Fixed reference/geometry masks; report detail scores alongside global metrics."""
    yy, xx = np.mgrid[:1024, :768]
    left = np.zeros(xx.shape, dtype=bool)
    corner = left.copy()
    top = left.copy()
    bottom = left.copy()
    top_right = left.copy()
    all_rims = left.copy()
    right = left.copy()
    nearest_surface = np.full(xx.shape, np.inf)
    for x, y, w, h, r in [(49,104,313,351,33),(397,103,323,319,32),
                         (49,492,313,117,31),(397,469,321,138,32),
                         (49,661,174,184,20),(249,644,194,276,35),
                         (471,638,247,282,41)]:
        qx = np.abs(xx+.5-x-w/2)-(w/2-r)
        qy = np.abs(yy+.5-y-h/2)-(h/2-r)
        dist = np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-r
        nearest_surface = np.minimum(nearest_surface, dist)
        all_rims |= abs(dist) <= 7
        right |= (abs(dist)<=6)&(xx>x+w-9)&(yy>y+r)&(yy<y+h-r)
        left |= (abs(dist)<=6)&(xx<x+9)&(yy>y+r)&(yy<y+h-r)
        corner |= (abs(dist)<=7)&(xx>x+w-r)&(yy>y+h-r)
        top |= (abs(dist)<=6)&(yy<y+9)&(xx>x+r)&(xx<x+w-r)
        bottom |= (abs(dist)<=6)&(yy>y+h-9)&(xx>x+r)&(xx<x+w-r)
        top_right |= (abs(dist)<=7)&(xx>x+w-r)&(yy<y+r)
    text_box = (xx>=428)&(xx<710)&(yy>=150)&(yy<270)
    text_mask = binary_dilation((ref.mean(2)<180)&text_box, iterations=2)&text_box
    diff = np.abs(ref.astype(np.int16)-actual.astype(np.int16))
    chroma = np.ptp(actual.astype(np.int16), axis=2)
    ref_chroma = np.ptp(ref.astype(np.int16), axis=2)
    seam = ((yy >= 235) & (yy < 264) | (yy >= 334) & (yy < 366)) & (xx >= 51) & (xx < 360)
    # Approximate control boundaries, independent of observed residuals.
    control_regions = {
        'control_shell': [(79,145,254,64,32),(83,522,249,56,15),(425,505,263,68,34),(58,721,155,76,38),(499,733,189,71,35.5)],
        'selected_segment': [(83,149,143,56,28)],
        'control_knob': [(247,382,34,34,17),(153,727,54,64,27),(610,741,67,54,27)],
        'slider_track': [(83,393,245,15,7.5)],
    }
    control_masks = {}
    for name, rects in control_regions.items():
        mask = np.zeros(xx.shape, dtype=bool)
        for x,y,w,h,r in rects:
            r = min(r,w/2,h/2)
            qx = np.abs(xx+.5-x-w/2)-(w/2-r)
            qy = np.abs(yy+.5-y-h/2)-(h/2-r)
            dist = np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-r
            mask |= abs(dist)<=5
        control_masks[name] = mask
    control_union = np.logical_or.reduce(list(control_masks.values()))
    # Separate fixed regions for the two labels, unlettered mint, the join, and the track.
    def box(x0,y0,x1,y1):
        return (xx>=x0)&(xx<x1)&(yy>=y0)&(yy<y1)
    segment_label = box(105,163,203,188)
    inactive_label = box(242,163,312,188)
    mint = box(100,154,211,200)&~box(103,160,205,190)
    join = box(223,153,234,201)
    track_interior = box(95,393,235,408)
    button_diagnostics = {
        'segment_label_MAE': segment_label,
        'inactive_segment_label_MAE': inactive_label,
        'selected_mint_fill_MAE': mint,
        'segment_join_MAE': join,
        'slider_interior_MAE': track_interior,
        'tab_labels_MAE': box(98,534,320,568),
        'option_labels_MAE': box(443,524,677,557),
        'mint_switch_label_MAE': box(80,742,151,777),
        'rose_switch_label_MAE': box(516,750,600,786),
        'tab_shell_region_MAE': box(66,510,350,598),
        'option_shell_region_MAE': box(407,491,706,591),
        'mint_switch_region_MAE': box(51,710,222,822),
        'rose_switch_region_MAE': box(482,718,705,827),
        'card_heading_region_MAE': box(426,148,580,190),
        'card_copy_region_MAE': box(428,200,710,270),
        'card_copy_first_line_MAE': box(428,200,710,226),
        'mixed_shadow_right_MAE': box(720,498,755,590),
        'mixed_shadow_bottom_MAE': box(410,611,700,635),
        'rose_shadow_right_MAE': box(720,680,755,905),
        'rose_shadow_bottom_MAE': box(500,922,699,966),
    }
    return {
        **{name: float(diff[mask].mean()) for name,mask in button_diagnostics.items()},
        'control_rim_MAE': float(diff[control_union].mean()),
        **{name+'_rim_MAE': float(diff[mask].mean()) for name,mask in control_masks.items()},
        'interior_joint_MAE': float(diff[seam].mean()),
        'text_rgb_MAE': float(diff[text_mask].mean()),
        'text_chroma_MAE': float(np.abs(chroma-ref_chroma)[text_mask].mean()),
        'text_mean_channel_spread': float(chroma[text_mask].mean()),
        'reference_mean_channel_spread': float(ref_chroma[text_mask].mean()),
        'all_panel_rims_MAE': float(diff[all_rims].mean()),
        'left_rim_MAE': float(diff[left].mean()),
        'right_rim_MAE': float(diff[right].mean()),
        'lower_right_corner_MAE': float(diff[corner].mean()),
        'top_rim_MAE': float(diff[top].mean()),
        'bottom_rim_MAE': float(diff[bottom].mean()),
        'top_right_corner_MAE': float(diff[top_right].mean()),
        'exterior_shadow_MAE': float(diff[(nearest_surface > 2) & (nearest_surface < 65)].mean()),
    }

def save_comparison(ref, base, actual, prev, current, destination):
    """Make a full-resolution comparison without altering any scored pixels."""
    if base.shape != ref.shape or actual.shape != ref.shape:
        raise ValueError(f'Comparison image shapes differ: {ref.shape}, {base.shape}, {actual.shape}')
    height, width = ref.shape[:2]
    gap, header = 12, 72
    sheet = Image.new('RGB', (3 * width + 4 * gap, height + header + gap), '#f4f1ed')
    draw = ImageDraw.Draw(sheet)
    title = ImageFont.load_default(size=20)
    detail = ImageFont.load_default(size=15)
    unchanged = np.array_equal(base, actual)
    panels = [
        ('Original photo', 'JPEG reference', ref),
        ('Before | base branch', f"{prev['exact_pixels_percent']:.2f}% exact", base),
        ('After | this PR', f"{current['exact_pixels_percent']:.2f}% exact"
         + (' | no visual change' if unchanged else ''), actual),
    ]
    for i, (label, note, pixels) in enumerate(panels):
        x = gap + i * (width + gap)
        draw.text((x, 13), label, font=title, fill='#242b28')
        draw.text((x, 41), note, font=detail, fill='#41534c')
        sheet.paste(Image.fromarray(pixels), (x, header))
    sheet.save(destination)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--html',type=Path,default=ROOT/'benchmark/index.html')
    parser.add_argument('--out',type=Path,default=ROOT/'results')
    parser.add_argument('--compare',type=Path)
    args=parser.parse_args()
    actual=render(args.html.read_text())
    raw=(ROOT/'reference/original.jpeg').read_bytes()
    blob=hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest()
    if blob != '325760690b72e20ac0a4a2011208a2310eddc68f':
        raise ValueError(f'Immutable reference changed: {blob}')
    ref=np.asarray(Image.open(io.BytesIO(raw)).convert('RGB'))
    m=metrics(ref,actual); args.out.mkdir(parents=True,exist_ok=True)
    Image.fromarray(actual).save(args.out/'render.png')
    Image.fromarray(np.minimum(np.abs(ref.astype(np.int16)-actual.astype(np.int16))*5,255).astype(np.uint8)).save(args.out/'diff.png')
    (args.out/'metrics.json').write_text(json.dumps(m,indent=2)+'\n');print(json.dumps(m,indent=2))
    summary='## Glass: independent renderer\n\n| Metric | Value |\n|---|---:|\n'+''.join(f'| {k} | {v:.5f} |\n' for k,v in m.items())
    summary+='\nExact pixel match is the 100% target; SSIM and tolerance are diagnostic, not equivalent.\n'
    regional = regional_metrics(ref, actual)
    (args.out/'regional_metrics.json').write_text(json.dumps(regional,indent=2)+'\n')
    print('Regional metrics:', json.dumps(regional))
    summary += '\n### Regional diagnostics (fixed reference masks)\n\n'+''.join(f'- {k}: {v:.5f}\n' for k,v in regional.items())
    failed=False
    if args.compare:
        prev=json.loads(args.compare.read_text())
        with Image.open(args.compare.with_name('render.png')) as base_image:
            base = np.asarray(base_image.convert('RGB'))
        save_comparison(ref, base, actual, prev, m, args.out/'comparison.png')
        base_regional = regional_metrics(ref, base)
        print('Base regional metrics:', json.dumps(base_regional))
        summary += '\nRegional deltas (candidate minus base):\n'+''.join(f'- {k}: {v-base_regional[k]:+.5f}\n' for k,v in regional.items())
        summary+='\nVisual comparison: open the glass-accuracy artifact and view comparison.png.\n'
        summary+='\nSame-environment comparison with base branch:\n\n'+''.join(f'- {k}: {m[k]-prev[k]:+.5f}\n' for k in ('exact_pixels_percent','within_5_percent','MAE','SSIM'))
        failed=m['MAE']>prev['MAE']+0.02 or m['SSIM']<prev['SSIM']-0.0005 or m['within_5_percent']<prev['within_5_percent']-0.2 or m['exact_pixels_percent']<prev['exact_pixels_percent']-0.2
        if failed: summary+='\n**Regression guard failed.**\n'
    if os.getenv('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:f.write(summary)
    if failed: raise SystemExit(1)
if __name__=='__main__':main()
